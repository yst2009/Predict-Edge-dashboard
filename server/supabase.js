import 'dotenv/config';
import { THRESHOLDS } from './telemetry.js';

function getSupabaseConfig() {
  const url = process.env.SUPABASE_URL?.trim();
  const anonKey = process.env.SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    throw new Error(
      'Missing Supabase configuration: set SUPABASE_URL and SUPABASE_ANON_KEY in your environment.'
    );
  }

  return {
    restBase: `${url.replace(/\/+$/, '')}/rest/v1`,
    anonKey,
  };
}

function getHeaders(anonKey, extra = {}) {
  const headers = {
    apikey: anonKey,
    'Content-Type': 'application/json',
    ...extra,
  };
  if (anonKey.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${anonKey}`;
  }
  return headers;
}

export async function fetchAllMachineEvents({ machine = null, sinceIso = null } = {}) {
  const { restBase, anonKey } = getSupabaseConfig();
  const pageSize = 1000;
  let offset = 0;
  const allRows = [];

  while (true) {
    const params = new URLSearchParams({
      select: '*',
      order: 'created_at.asc',
      limit: String(pageSize),
      offset: String(offset),
    });

    if (machine) {
      params.append('machine', `ilike.${machine}`);
    }
    if (sinceIso) {
      params.append('created_at', `gte.${sinceIso}`);
    }

    const res = await fetch(`${restBase}/machine_events?${params.toString()}`, {
      headers: getHeaders(anonKey),
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Supabase query failed (${res.status}): ${body}`);
    }

    const batch = await res.json();
    allRows.push(...batch);
    if (batch.length < pageSize) break;
    offset += pageSize;
  }

  console.log(
    `[Supabase] fetchAllMachineEvents table=machine_events machine=${machine || '*'} since=${sinceIso || 'none'} rows=${allRows.length}`
  );
  return allRows;
}

export async function fetchLatestMachineSummaries() {
  const { restBase, anonKey } = getSupabaseConfig();
  // Fetch recent events ordered newest-first to determine every distinct machine's latest state
  const params = new URLSearchParams({
    select: '*',
    order: 'created_at.desc',
    limit: '500',
  });

  const res = await fetch(`${restBase}/machine_events?${params.toString()}`, {
    headers: getHeaders(anonKey),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Supabase latest fetch failed (${res.status}): ${body}`);
  }

  const rows = await res.json();
  const byMachine = new Map();

  for (const row of rows) {
    const key = row.machine || 'Unknown';
    if (!byMachine.has(key)) {
      byMachine.set(key, row);
    }
  }

  const summaries = Array.from(byMachine.values());
  console.log(
    `[Supabase] fetchLatestMachineSummaries table=machine_events rows=${rows.length} distinctMachines=${summaries.length}`
  );
  return summaries;
}

function roundNum(val, decimals = 2) {
  return Number(Number(val || 0).toFixed(decimals));
}

// Classify a single reading against the standard operating thresholds, mirroring
// evaluateTelemetry(): Temp 75 °C, Vibration 1.5 mm/s, Current 15 A.
function classifyRow(row) {
  const dangerParams =
    (Number(row.temperature || 0) >= THRESHOLDS.temperature ? 1 : 0) +
    (Number(row.vibration || 0) >= THRESHOLDS.vibration ? 1 : 0) +
    (Number(row.current || 0) >= THRESHOLDS.current ? 1 : 0);
  const isDangerMode = String(row.mode || '').toLowerCase() === 'danger';
  const risk = Number(row.risk_score || 0);

  if (dangerParams >= 2 || (isDangerMode && risk >= 0.9)) return 'critical';
  if (dangerParams === 1 || isDangerMode) return 'warning';
  return 'safe';
}

function summarizeRows(rows) {
  if (!rows.length) {
    return {
      totalEvents: 0,
      safeCount: 0,
      warningCount: 0,
      criticalCount: 0,
      atRiskCount: 0,
      dangerCount: 0,
      avgTemp: 0,
      maxTemp: 0,
      avgVib: 0,
      maxVib: 0,
      avgCurr: 0,
      maxCurr: 0,
      avgRisk: 0,
    };
  }

  let safeCount = 0;
  let warningCount = 0;
  let criticalCount = 0;
  let sumT = 0;
  let sumV = 0;
  let sumC = 0;
  let sumR = 0;
  let maxTemp = -Infinity;
  let maxVib = -Infinity;
  let maxCurr = -Infinity;

  for (const r of rows) {
    const cls = classifyRow(r);
    if (cls === 'safe') safeCount += 1;
    else if (cls === 'warning') warningCount += 1;
    else criticalCount += 1;

    const t = Number(r.temperature || 0);
    const v = Number(r.vibration || 0);
    const c = Number(r.current || 0);
    const rk = Number(r.risk_score || 0);

    sumT += t;
    sumV += v;
    sumC += c;
    sumR += rk;
    if (t > maxTemp) maxTemp = t;
    if (v > maxVib) maxVib = v;
    if (c > maxCurr) maxCurr = c;
  }

  const n = rows.length;
  const atRiskCount = warningCount + criticalCount;
  return {
    totalEvents: n,
    safeCount,
    warningCount,
    criticalCount,
    atRiskCount,
    dangerCount: atRiskCount,
    avgTemp: roundNum(sumT / n, 1),
    maxTemp: roundNum(maxTemp, 1),
    avgVib: roundNum(sumV / n, 3),
    maxVib: roundNum(maxVib, 3),
    avgCurr: roundNum(sumC / n, 2),
    maxCurr: roundNum(maxCurr, 2),
    avgRisk: roundNum((sumR / n) * 100, 1),
  };
}

function aggregateByBucket(rows, bucketMode) {
  const buckets = new Map();

  for (const r of rows) {
    const dt = new Date(r.created_at);
    let key;
    let label;

    if (bucketMode === 'hour') {
      const ymd = r.created_at.slice(0, 13); // YYYY-MM-DDTHH
      key = ymd;
      label = `${dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ${String(
        dt.getHours()
      ).padStart(2, '0')}:00`;
    } else {
      // 'day'
      key = r.created_at.slice(0, 10);
      label = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }

    if (!buckets.has(key)) {
      buckets.set(key, {
        key,
        label,
        timestamp: r.created_at,
        rows: [],
      });
    }
    buckets.get(key).rows.push(r);
  }

  return Array.from(buckets.values()).map((b) => {
    const s = summarizeRows(b.rows);
    return {
      key: b.key,
      label: b.label,
      timestamp: b.timestamp,
      temperature: s.avgTemp,
      maxTemperature: s.maxTemp,
      vibration: s.avgVib,
      maxVibration: s.maxVib,
      current: s.avgCurr,
      maxCurrent: s.maxCurr,
      riskScore: s.avgRisk,
      safeCount: s.safeCount,
      warningCount: s.warningCount,
      criticalCount: s.criticalCount,
      atRiskCount: s.atRiskCount,
      dangerCount: s.atRiskCount,
      eventCount: s.totalEvents,
      mode: s.atRiskCount > 0 ? 'Danger' : 'Safe',
    };
  });
}

export async function fetchMachineChartSeries(machineName, range = '24h') {
  const now = Date.now();
  const hoursMap = {
    '24h': 24,
    '1m': 30 * 24,
    '3m': 90 * 24,
  };
  const validRange = hoursMap[range] ? range : '24h';
  const hours = hoursMap[validRange];
  const sinceIso = new Date(now - hours * 3600 * 1000).toISOString();

  // Real data only — no sample/mock fallback. A Supabase read failure propagates to
  // the caller (502); an empty window returns an empty dataset (points: []).
  const rows = await fetchAllMachineEvents({ machine: machineName, sinceIso });
  const source = rows.length ? 'supabase' : 'empty';

  console.log(
    `[Supabase] chartSeries machine=${machineName} range=${validRange} source=${source} rows=${rows.length}`
  );

  const summary = summarizeRows(rows);
  let points = [];

  if (rows.length && validRange === '24h') {
    points = rows.map((r) => {
      const dt = new Date(r.created_at);
      return {
        key: String(r.id),
        label: dt.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }),
        timestamp: r.created_at,
        temperature: roundNum(r.temperature, 2),
        maxTemperature: roundNum(r.temperature, 2),
        vibration: roundNum(r.vibration, 4),
        maxVibration: roundNum(r.vibration, 4),
        current: roundNum(r.current, 2),
        maxCurrent: roundNum(r.current, 2),
        riskScore: roundNum(Number(r.risk_score || 0) * 100, 1),
        safeCount: String(r.mode).toLowerCase() === 'safe' ? 1 : 0,
        dangerCount: String(r.mode).toLowerCase() === 'danger' ? 1 : 0,
        eventCount: 1,
        mode: r.mode,
      };
    });
  } else if (rows.length && validRange === '1m') {
    // Group by hour when <= 36 buckets, otherwise by day so monthly chart is detailed and readable
    const hourly = aggregateByBucket(rows, 'hour');
    points = hourly.length <= 36 ? hourly : aggregateByBucket(rows, 'day');
  } else if (rows.length) {
    // 3m: daily buckets across up to 90 days
    points = aggregateByBucket(rows, 'day');
  }

  return {
    machine: machineName,
    range: validRange,
    sinceIso,
    source,
    diagnostics: {
      table: 'machine_events',
      machineFilter: machineName,
      sinceIso,
      supabaseRowCount: rows.length,
      source,
      pointsReturned: points.length,
      checkedAt: new Date(now).toISOString(),
    },
    summary,
    points,
  };
}


