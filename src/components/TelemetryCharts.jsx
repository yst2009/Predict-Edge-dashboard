import { useCallback, useEffect, useId, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Database,
  Flame,
  Gauge,
  ShieldAlert,
  Zap,
} from 'lucide-react';
import { api } from '../lib/api';

function InteractiveSeriesChart({
  title,
  unit,
  icon: Icon,
  points,
  dataKey,
  peakKey,
  color,
  decimals = 1,
  avgValue,
  peakValue,
  footer = null,
  t,
}) {
  const gradId = useId();
  const [hoverIdx, setHoverIdx] = useState(null);

  useEffect(() => {
    setHoverIdx(null);
  }, [points]);

  const width = 560;
  const height = 210;
  const padL = 44;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const values = points.map((p) => Number(p[dataKey] ?? 0));
  const rawMin = values.length ? Math.min(...values) : 0;
  const rawMax = values.length ? Math.max(...values) : 10;
  const span = Math.max(rawMax - rawMin, rawMax === 0 ? 1 : rawMax * 0.2, 0.5);
  const yMin = Math.max(0, rawMin - span * 0.12);
  const yMax = rawMax + span * 0.15;
  const ySpan = Math.max(yMax - yMin, 0.1);

  const coords = points.map((p, idx) => {
    const x =
      points.length <= 1
        ? padL + plotW / 2
        : padL + (idx / (points.length - 1)) * plotW;
    const val = Number(p[dataKey] ?? 0);
    const y = padT + plotH - ((val - yMin) / ySpan) * plotH;
    return { x, y, val, point: p };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(
          1
        )} L ${coords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const yTicks = [0, 0.5, 1].map((ratio) => {
    const val = yMin + ratio * ySpan;
    const y = padT + plotH - ratio * plotH;
    return { val, y };
  });

  const xTickIndices =
    points.length <= 1
      ? [0]
      : points.length === 2
        ? [0, 1]
        : [0, Math.floor((points.length - 1) / 2), points.length - 1];

  const handlePointerMove = (e) => {
    if (!coords.length) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    let closestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < coords.length; i += 1) {
      const dist = Math.abs(coords[i].x - relX);
      if (dist < bestDist) {
        bestDist = dist;
        closestIdx = i;
      }
    }
    setHoverIdx(closestIdx);
  };

  const active = hoverIdx !== null && coords[hoverIdx] ? coords[hoverIdx] : null;

  return (
    <div className="relative rounded-2xl border border-slate-200/90 bg-white/85 p-4 shadow-sm backdrop-blur-md transition-all hover:border-cyan-500/35 dark:border-slate-800 dark:bg-[#111827]/85">
      {/* Card Header */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="flex h-8 w-8 items-center justify-center rounded-xl"
            style={{ backgroundColor: `${color}1f`, color }}
          >
            <Icon className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
            <p className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
              {t.chartAvg}: {Number(avgValue || 0).toFixed(decimals)} {unit} • {t.chartPeak}:{' '}
              {Number(peakValue || 0).toFixed(decimals)} {unit}
            </p>
          </div>
        </div>

        {active && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-end dark:border-slate-700 dark:bg-[#0B1120]">
            <div className="flex items-center justify-end gap-1.5">
              <p className="font-mono-num text-xs font-bold" style={{ color }}>
                {active.val.toFixed(decimals)} {unit}
              </p>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                  String(active.point.mode).toLowerCase() === 'danger'
                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                    : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                }`}
              >
                {String(active.point.mode).toLowerCase() === 'danger' ? t.badgeDanger : t.badgeSafe}
              </span>
            </div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">
              {active.point.label}
              {peakKey && active.point[peakKey] !== active.val
                ? ` • ${t.chartPeak}: ${Number(active.point[peakKey]).toFixed(decimals)}`
                : ''}
              {active.point.eventCount > 1
                ? ` • ${active.point.safeCount}/${active.point.dangerCount}`
                : ''}
            </p>
          </div>
        )}
      </div>

      {/* SVG Plot */}
      {points.length === 0 ? (
        <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400 dark:border-slate-800 dark:text-slate-500">
          {t.chartNoData}
        </div>
      ) : (
        <div className="relative w-full" dir="ltr">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            onMouseMove={handlePointerMove}
            onMouseLeave={() => setHoverIdx(null)}
            className="h-48 w-full cursor-crosshair select-none overflow-visible"
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity="0.32" />
                <stop offset="100%" stopColor={color} stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Horizontal Gridlines & Y labels */}
            {yTicks.map((tick, idx) => (
              <g key={idx}>
                <line
                  x1={padL}
                  y1={tick.y}
                  x2={padL + plotW}
                  y2={tick.y}
                  stroke="currentColor"
                  strokeOpacity="0.1"
                  strokeDasharray="4 4"
                  className="text-slate-400 dark:text-slate-500"
                />
                <text
                  x={padL - 8}
                  y={tick.y + 3.5}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] dark:fill-slate-500"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {tick.val.toFixed(decimals > 1 ? 1 : 0)}
                </text>
              </g>
            ))}

            {/* Area & Line */}
            <path d={areaPath} fill={`url(#${gradId})`} />
            <path
              d={linePath}
              fill="none"
              stroke={color}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Data Dots (highlight Danger points subtly) */}
            {coords.length <= 60 &&
              coords.map((c, idx) => {
                const isDanger = String(c.point.mode).toLowerCase() === 'danger';
                return (
                  <circle
                    key={c.point.key || idx}
                    cx={c.x}
                    cy={c.y}
                    r={hoverIdx === idx ? 5 : isDanger ? 3.2 : 2.2}
                    fill={isDanger ? '#F43F5E' : color}
                    stroke="#0B1120"
                    strokeWidth={hoverIdx === idx ? 1.5 : 0.6}
                    opacity={hoverIdx === idx || isDanger ? 1 : 0.75}
                  />
                );
              })}

            {/* Hover Crosshair */}
            {active && (
              <g>
                <line
                  x1={active.x}
                  y1={padT}
                  x2={active.x}
                  y2={padT + plotH}
                  stroke={color}
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                  opacity="0.7"
                />
                <circle
                  cx={active.x}
                  cy={active.y}
                  r="5.5"
                  fill={color}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
              </g>
            )}

            {/* X-axis Labels */}
            {xTickIndices.map((idx) => {
              const c = coords[idx];
              if (!c) return null;
              return (
                <text
                  key={idx}
                  x={c.x}
                  y={height - 6}
                  textAnchor={idx === 0 ? 'start' : idx === coords.length - 1 ? 'end' : 'middle'}
                  className="fill-slate-400 text-[10px] dark:fill-slate-500"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {c.point.label}
                </text>
              );
            })}
          </svg>
        </div>
      )}
      {footer}
    </div>
  );
}

export default function TelemetryCharts({ t, machines, selectedMachineName, onSelectMachineName, refreshKey }) {
  const [range, setRange] = useState('24h'); // '24h' | '1m' | '3m'
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const machineOptions = machines
    .map((m) => m.supabaseMachine || m.name)
    .filter((v, i, arr) => v && arr.indexOf(v) === i);

  const activeMachine =
    (selectedMachineName && machineOptions.includes(selectedMachineName)
      ? selectedMachineName
      : machineOptions[0]) || 'Motor_01';

  const loadHistory = useCallback(async () => {
    if (!activeMachine) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.getTelemetryHistory(activeMachine, range);
      console.info('[TelemetryCharts]', {
        machine: activeMachine,
        range,
        source: res.source,
        points: res.points?.length ?? 0,
        diagnostics: res.diagnostics,
      });
      setData(res);
    } catch (err) {
      console.error('[TelemetryCharts] failed:', err);
      setError(err.message || t.errorGeneric);
    } finally {
      setLoading(false);
    }
  }, [activeMachine, range, t.errorGeneric]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory, refreshKey]);

  const timeframes = [
    { id: '24h', label: t.range24h },
    { id: '1m', label: t.range1m },
    { id: '3m', label: t.range3m },
  ];

  const summary = data?.summary || {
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
  const points = data?.points || [];

  return (
    <section className="space-y-4 pt-2">
      {/* Header + Timeframe Tabs */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/80 p-4 backdrop-blur-md lg:flex-row lg:items-center dark:border-slate-800/80 dark:bg-[#111827]/80">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <BarChart3 className="h-5 w-5 text-cyan-500" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.chartsTitle}</h2>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-700 ring-1 ring-cyan-500/30 dark:text-cyan-300">
              <Database className="h-3 w-3" />
              <span>
                {data?.source === 'sample' ? t.sampleFallbackTag : t.supabaseLiveTag}
              </span>
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.chartsSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {machineOptions.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t.chartMachineLabel}:
              </span>
              <select
                value={activeMachine}
                onChange={(e) => onSelectMachineName?.(e.target.value)}
                className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
              >
                {machineOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* 24h / 1m / 3m Tabs */}
          <div className="flex items-center rounded-xl bg-slate-100 p-1 dark:bg-[#0B1120]">
            {timeframes.map((tf) => {
              const isActive = range === tf.id;
              return (
                <button
                  key={tf.id}
                  type="button"
                  onClick={() => setRange(tf.id)}
                  className={`relative cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    isActive
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="chart-range-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-white shadow-xs dark:bg-slate-800"
                    />
                  )}
                  <span className="relative z-10">{tf.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Diagnostic Status Strip */}
      {data?.diagnostics && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-2 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-[#0B1120]/70 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-block h-2 w-2 rounded-full ${
                data.diagnostics.supabaseOk ? 'bg-emerald-500' : 'bg-rose-500'
              }`}
            />
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {data.diagnostics.supabaseOk ? 'Supabase Read OK' : 'Supabase Read Failed'}
            </span>
            <span>•</span>
            <span className="font-mono-num">
              table={data.diagnostics.table} | machine={data.diagnostics.machineFilter} |
              supabaseRows={data.diagnostics.supabaseRowCount} | chartPoints=
              {data.diagnostics.pointsReturned}
            </span>
          </div>
          {data.diagnostics.fallbackReason && (
            <span className="text-amber-600 dark:text-amber-400">
              {data.diagnostics.fallbackReason}
            </span>
          )}
        </div>
      )}

      {/* Period Summary KPIs */}
      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-3.5 dark:border-slate-800 dark:bg-[#111827]/80">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>{t.chartTotalReadings}</span>
            <Activity className="h-4 w-4 text-cyan-500" />
          </div>
          <p className="font-mono-num mt-1.5 text-xl font-bold text-slate-900 dark:text-white">
            {summary.totalEvents}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-3.5">
          <div className="flex items-center justify-between text-xs font-medium text-emerald-700 dark:text-emerald-300">
            <span>{t.chartSafeEvents}</span>
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <p className="font-mono-num mt-1.5 text-xl font-bold text-emerald-700 dark:text-emerald-300">
            {summary.safeCount}
          </p>
        </div>

        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-3.5">
          <div className="flex items-center justify-between text-xs font-medium text-rose-700 dark:text-rose-300">
            <span>{t.chartDangerEvents}</span>
            <AlertTriangle className="h-4 w-4" />
          </div>
          <p className="font-mono-num mt-1.5 text-xl font-bold text-rose-700 dark:text-rose-300">
            {summary.dangerCount}
          </p>
        </div>

        <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-3.5">
          <div className="flex items-center justify-between text-xs font-medium text-amber-700 dark:text-amber-300">
            <span>{t.chartAvgRisk}</span>
            <ShieldAlert className="h-4 w-4" />
          </div>
          <p className="font-mono-num mt-1.5 text-xl font-bold text-amber-700 dark:text-amber-300">
            {summary.avgRisk}%
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      {loading && !data ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white/70 dark:border-slate-800 dark:bg-[#111827]/70"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <InteractiveSeriesChart
            title={t.chartTempTitle}
            unit="°C"
            icon={Flame}
            points={points}
            dataKey="temperature"
            peakKey="maxTemperature"
            color="#06B6D4"
            decimals={1}
            avgValue={summary.avgTemp}
            peakValue={summary.maxTemp}
            t={t}
          />
          <InteractiveSeriesChart
            title={t.chartVibTitle}
            unit="mm/s"
            icon={Gauge}
            points={points}
            dataKey="vibration"
            peakKey="maxVibration"
            color="#F59E0B"
            decimals={3}
            avgValue={summary.avgVib}
            peakValue={summary.maxVib}
            t={t}
          />
          <InteractiveSeriesChart
            title={t.chartCurrTitle}
            unit="A"
            icon={Zap}
            points={points}
            dataKey="current"
            peakKey="maxCurrent"
            color="#38BDF8"
            decimals={2}
            avgValue={summary.avgCurr}
            peakValue={summary.maxCurr}
            t={t}
          />
          <InteractiveSeriesChart
            title={t.chartRiskTitle}
            unit="%"
            icon={ShieldAlert}
            points={points}
            dataKey="riskScore"
            color="#F43F5E"
            decimals={1}
            avgValue={summary.avgRisk}
            peakValue={Math.max(...points.map((p) => Number(p.riskScore || 0)), 0)}
            footer={
              summary.totalEvents > 0 ? (
                <div className="mt-2.5 space-y-1 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                  <div className="flex items-center justify-between text-[11px] font-medium">
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {t.badgeSafe}: {summary.safeCount} (
                      {Math.round((summary.safeCount / summary.totalEvents) * 100)}%)
                    </span>
                    <span className="text-rose-600 dark:text-rose-400">
                      {t.badgeDanger}: {summary.dangerCount} (
                      {Math.round((summary.dangerCount / summary.totalEvents) * 100)}%)
                    </span>
                  </div>
                  <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="bg-emerald-500 transition-all"
                      style={{ width: `${(summary.safeCount / summary.totalEvents) * 100}%` }}
                    />
                    <div
                      className="bg-rose-500 transition-all"
                      style={{ width: `${(summary.dangerCount / summary.totalEvents) * 100}%` }}
                    />
                  </div>
                </div>
              ) : null
            }
            t={t}
          />
        </div>
      )}
    </section>
  );
}
