-- Run this in Supabase SQL Editor (Dashboard -> SQL Editor) to seed sample telemetry
-- across the last 24 hours, 30 days, and 90 days for Motor_01.

INSERT INTO public.machine_events (
  machine,
  device_id,
  temperature,
  vibration,
  current,
  risk_score,
  mode,
  created_at
)
SELECT
  'Motor_01' AS machine,
  '3817774180' AS device_id,
  round((CASE WHEN (idx % 11 = 0) THEN 77.5 + (idx % 5) ELSE 62.0 + sin(idx * 0.35) * 4.5 + (idx % 4) END)::numeric, 2) AS temperature,
  round((CASE WHEN (idx % 11 = 0) THEN 1.58 + (idx % 3) * 0.12 ELSE 0.88 + abs(sin(idx * 0.3)) * 0.28 END)::numeric, 4) AS vibration,
  round((CASE WHEN (idx % 11 = 0) THEN 15.4 + (idx % 3) * 0.4 ELSE 11.4 + sin(idx * 0.25) * 1.2 END)::numeric, 2) AS current,
  round((CASE WHEN (idx % 11 = 0) THEN 0.78 + (idx % 3) * 0.06 ELSE 0.22 + (idx % 5) * 0.04 END)::numeric, 3) AS risk_score,
  CASE WHEN (idx % 11 = 0) THEN 'Danger' ELSE 'Safe' END AS mode,
  ts AS created_at
FROM (
  SELECT
    row_number() OVER (ORDER BY ts) AS idx,
    ts
  FROM (
    -- Every 6 hours across the last 90 days (excluding the last 24h)
    SELECT generate_series(
      now() - interval '90 days',
      now() - interval '24 hours',
      interval '6 hours'
    ) AS ts
    UNION ALL
    -- Every 30 minutes across the last 24 hours
    SELECT generate_series(
      now() - interval '23 hours 30 minutes',
      now(),
      interval '30 minutes'
    ) AS ts
  ) series
) seeded;
