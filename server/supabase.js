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
  const validRange = hoursMap[range] ? range : '24h';
  const hours = hoursMap[validRange];
  const sinceIso = new Date(now - hours * 3600 * 1000).toISOString();

  let rows = [];
  let source = 'supabase';
  let supabaseOk = true;
  let supabaseError = null;
  let supabaseRowCount = 0;
  let fallbackReason = null;

  try {
    rows = await fetchAllMachineEvents({
      machine: machineName,
      sinceIso,
    });
    supabaseRowCount = rows.length;
  } catch (err) {
    supabaseOk = false;
    supabaseError = err.message || 'Unknown Supabase error';
    console.error(
      `[Supabase] fetchMachineChartSeries FAILED machine=${machineName} range=${validRange}:`,
      supabaseError
    );
    rows = [];
  }

  if (!rows.length) {
    fallbackReason = supabaseError
      ? `Supabase read failed: ${supabaseError}`
      : `0 rows matched machine="${machineName}" with created_at >= ${sinceIso}`;
    rows = generateSampleMachineEvents(machineName, validRange, now);
    source = 'sample';
  }

  console.log(
    `[Supabase] chartSeries machine=${machineName} range=${validRange} source=${source} supabaseRows=${supabaseRowCount}`
  );

  const summary = summarizeRows(rows);
  let points = [];

  if (validRange === '24h') {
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
  } else if (validRange === '1m') {
    // Group by hour when <= 36 buckets, otherwise by day so monthly chart is detailed and readable
    const hourly = aggregateByBucket(rows, 'hour');
    points = hourly.length <= 36 ? hourly : aggregateByBucket(rows, 'day');
  } else {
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
      supabaseOk,
      supabaseRowCount,
      error: supabaseError,
      source,
      fallbackReason,
      pointsReturned: points.length,
      checkedAt: new Date(now).toISOString(),
    },
    summary,
    points,
  };
}

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededNoise(seed) {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

function generateSampleMachineEvents(machineName = 'Motor_01', range = '24h', nowMs = Date.now()) {
  const baseHash = hashSeed(String(machineName || 'Motor_01').toLowerCase());
  const offsetTemp = (baseHash % 7) - 3;
  const offsetVib = ((baseHash >> 3) % 5) * 0.04;
  const offsetCurr = ((baseHash >> 6) % 5) * 0.35;

  let stepMinutes;
  let totalPoints;
  if (range === '24h') {
    stepMinutes = 30;
    totalPoints = 48; // 24 hours at 30-minute intervals
  } else if (range === '1m') {
    stepMinutes = 360; // every 6 hours -> 4 readings/day across 30 days
    totalPoints = 120;
  } else {
    stepMinutes = 360; // every 6 hours -> 4 readings/day across 90 days
    totalPoints = 360;
  }

  const rows = [];
  const alignedNow = Math.floor(nowMs / (stepMinutes * 60 * 1000)) * (stepMinutes * 60 * 1000);

  for (let i = totalPoints - 1; i >= 0; i -= 1) {
    const ts = alignedNow - i * stepMinutes * 60 * 1000;
    const slot = Math.floor(ts / (stepMinutes * 60 * 1000));
    const n1 = seededNoise(baseHash + slot * 1.13);
    const n2 = seededNoise(baseHash + slot * 2.71 + 19);
    const n3 = seededNoise(baseHash + slot * 3.97 + 43);

    const wave = Math.sin((slot + (baseHash % 17)) * 0.35);
    const isSpike = n1 > 0.87;

    const temperature = roundNum(
      (isSpike ? 76.5 + n2 * 6.5 : 61.5 + wave * 4.5 + n2 * 5.2) + offsetTemp,
      2
    );
    const vibration = roundNum(
      (isSpike ? 1.54 + n3 * 0.42 : 0.88 + Math.abs(wave) * 0.24 + n3 * 0.22) + offsetVib,
      4
    );
    const current = roundNum(
      (isSpike ? 15.2 + n2 * 1.6 : 11.4 + wave * 1.1 + n1 * 1.4) + offsetCurr,
      2
    );

    const isDanger = temperature >= 75 || vibration >= 1.5 || current >= 15.0;
    const riskScore = roundNum(
      isDanger ? 0.72 + n3 * 0.23 : Math.min(0.49, 0.14 + (temperature - 55) * 0.012 + n2 * 0.12),
      3
    );

    rows.push({
      id: `sample-${range}-${slot}`,
      machine: machineName,
      device_id: '3817774180',
      temperature,
      vibration,
      current,
      risk_score: riskScore,
      mode: isDanger ? 'Danger' : 'Safe',
      created_at: new Date(ts).toISOString(),
    });
  }

  return rows;
}

export function getLatestSampleTelemetry(machineName = 'Motor_01') {
  const rows = generateSampleMachineEvents(machineName, '24h', Date.now());
  return rows[rows.length - 1] || null;
}
