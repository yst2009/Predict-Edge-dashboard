import 'dotenv/config';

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
  return {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
    'Content-Type': 'application/json',
    ...extra,
  };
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
      params.append('machine', `eq.${machine}`);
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

  return Array.from(byMachine.values());
}

function roundNum(val, decimals = 2) {
  return Number(Number(val || 0).toFixed(decimals));
}

function summarizeRows(rows) {
  if (!rows.length) {
    return {
      totalEvents: 0,
      safeCount: 0,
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
  let dangerCount = 0;
  let sumT = 0;
  let sumV = 0;
  let sumC = 0;
  let sumR = 0;
  let maxTemp = -Infinity;
  let maxVib = -Infinity;
  let maxCurr = -Infinity;

  for (const r of rows) {
    if (String(r.mode).toLowerCase() === 'danger') dangerCount += 1;
    else safeCount += 1;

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
  return {
    totalEvents: n,
    safeCount,
    dangerCount,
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
      dangerCount: s.dangerCount,
      eventCount: s.totalEvents,
      mode: s.dangerCount > s.safeCount ? 'Danger' : 'Safe',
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
  const hours = hoursMap[range] || 24;
  const sinceIso = new Date(now - hours * 3600 * 1000).toISOString();

  const rows = await fetchAllMachineEvents({
    machine: machineName,
    sinceIso,
  });

  const summary = summarizeRows(rows);
  let points = [];

  if (range === '24h') {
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
  } else if (range === '1m') {
    // Group by hour when <= 25 buckets, otherwise by day so monthly chart is detailed and readable
    const hourly = aggregateByBucket(rows, 'hour');
    points = hourly.length <= 36 ? hourly : aggregateByBucket(rows, 'day');
  } else {
    // 3m: daily buckets across up to 90 days
    points = aggregateByBucket(rows, 'day');
  }

  return {
    machine: machineName,
    range,
    sinceIso,
    summary,
    points,
  };
}
