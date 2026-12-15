import { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  Building2,
  Check,
  Cpu,
  Flame,
  Gauge,
  Pause,
  Pencil,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { api } from '../lib/api';
import Breadcrumb from './Breadcrumb';
import QrScannerModal from './QrScannerModal';
import TelemetryCharts from './TelemetryCharts';

function MetricBadge({ status, t }) {
  const isSafe = status === 'Safe';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${
        isSafe
          ? 'bg-emerald-500/14 text-emerald-700 ring-1 ring-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
          : 'bg-rose-500/14 text-rose-700 ring-1 ring-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300'
      }`}
    >
      {isSafe ? t.badgeSafe : t.badgeDanger}
    </span>
  );
}

function OverallStatusBadge({ status, t }) {
  if (status === 'Critical') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-3 py-1 text-xs font-semibold text-rose-700 ring-1 ring-rose-500/35 dark:text-rose-300">
        <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
        {t.statusCritical}
      </span>
    );
  }
  if (status === 'Warning') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-500/35 dark:text-amber-300">
        <span className="h-2 w-2 rounded-full bg-amber-500" />
        {t.statusWarning}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-500/35 dark:text-emerald-300">
      <span className="h-2 w-2 rounded-full bg-emerald-500" />
      {t.statusOnline}
    </span>
  );
}

export default function DashboardPage({
  t,
  lang,
  factories,
  selectedFactoryId,
  onSelectFactory,
  onGoHome,
  onRefreshFactories,
}) {
  const [machines, setMachines] = useState([]);
  const [activeFactory, setActiveFactory] = useState(null);
  const [loading, setLoading] = useState(false);
  const [liveEnabled, setLiveEnabled] = useState(true);
  const [ticking, setTicking] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  // Add Machine Modal (Zero-Tech)
  const [addOpen, setAddOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newStickerCode, setNewStickerCode] = useState('');
  const [savingMachine, setSavingMachine] = useState(false);

  // Inline machine rename
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');

  // Selected machine for telemetry charts & manual chart refresh trigger
  const [selectedChartMachine, setSelectedChartMachine] = useState('');
  const [chartRefreshKey, setChartRefreshKey] = useState(0);

  const loadMachines = useCallback(async () => {
    if (!selectedFactoryId) {
      setMachines([]);
      setActiveFactory(null);
      return;
    }
    setLoading(true);
    try {
      const data = await api.getMachines(selectedFactoryId);
      setActiveFactory(data.factory);
      setMachines(data.machines);
      setLastUpdated(new Date());
      setChartRefreshKey((k) => k + 1);
    } finally {
      setLoading(false);
    }
  }, [selectedFactoryId]);

  useEffect(() => {
    loadMachines();
  }, [loadMachines]);

  const triggerTelemetryTick = useCallback(async (refreshCharts = false) => {
    if (!selectedFactoryId || ticking) return;
    setTicking(true);
    try {
      const data = await api.tickTelemetry(selectedFactoryId);
      setMachines(data.machines);
      setLastUpdated(new Date());
      if (refreshCharts) {
        setChartRefreshKey((k) => k + 1);
      }
      onRefreshFactories();
    } catch {
      // ignore transient tick errors
    } finally {
      setTicking(false);
    }
  }, [selectedFactoryId, ticking, onRefreshFactories]);

  useEffect(() => {
    if (!selectedFactoryId || !liveEnabled || machines.length === 0) return undefined;
    const timer = setInterval(() => {
      triggerTelemetryTick();
    }, 3500);
    return () => clearInterval(timer);
  }, [selectedFactoryId, liveEnabled, machines.length, triggerTelemetryTick]);

  const handleAddMachine = async (e) => {
    e.preventDefault();
    if (!newName.trim() || !newStickerCode.trim() || !selectedFactoryId) return;
    setSavingMachine(true);
    try {
      await api.addMachine(selectedFactoryId, {
        name: newName.trim(),
        deviceLink: newStickerCode.trim(),
      });
      setNewName('');
      setNewStickerCode('');
      setAddOpen(false);
      await loadMachines();
      await onRefreshFactories();
    } finally {
      setSavingMachine(false);
    }
  };

  const startRename = (machine) => {
    setEditingId(machine.id);
    setEditingName(machine.name);
  };

  const commitRename = async (machineId) => {
    if (!editingName.trim()) {
      setEditingId(null);
      return;
    }
    await api.updateMachine(machineId, { name: editingName.trim() });
    setEditingId(null);
    await loadMachines();
  };

  const handleDeleteMachine = async (machineId) => {
    if (!window.confirm(t.confirmRemoveMachine)) return;
    await api.deleteMachine(machineId);
    await loadMachines();
    await onRefreshFactories();
  };

  const selectedFactoryObj =
    activeFactory || factories.find((f) => f.id === selectedFactoryId) || null;

  const breadcrumbItems = [
    { label: t.navHome, onClick: onGoHome },
    ...(selectedFactoryObj ? [{ label: selectedFactoryObj.name }] : []),
    { label: t.navDashboard },
  ];

  const onlineCount = machines.filter((m) => m.overallStatus === 'Online / Running').length;
  const warningCount = machines.filter((m) => m.overallStatus === 'Warning').length;
  const criticalCount = machines.filter((m) => m.overallStatus === 'Critical').length;

  return (
    <div className="space-y-6">
      {/* Breadcrumb Trail & Back Button */}
      <Breadcrumb
        items={breadcrumbItems}
        lang={lang}
        onBack={onGoHome}
        backLabel={t.backLabel}
      />

      {/* Top Toolbar + Quick Factory Selector */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/80 p-4 backdrop-blur-md lg:flex-row lg:items-center dark:border-slate-800/80 dark:bg-[#111827]/80">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t.factorySelectorLabel}:
            </span>
            <select
              value={selectedFactoryId || ''}
              onChange={(e) => onSelectFactory(e.target.value ? Number(e.target.value) : null)}
              className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 outline-none transition-colors hover:border-cyan-500/50 focus:border-cyan-500 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
            >
              <option value="">{t.chooseFactoryPlaceholder}</option>
              {factories.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {selectedFactoryId && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setLiveEnabled((v) => !v)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                liveEnabled
                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-cyan-500/40 hover:text-cyan-600 dark:border-slate-700 dark:bg-[#0B1120] dark:text-slate-300'
              }`}
            >
              {liveEnabled ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span>{t.liveActive}</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  <span>{t.livePaused}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => triggerTelemetryTick(true)}
              disabled={ticking}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-cyan-500/40 hover:text-cyan-600 dark:border-slate-700 dark:bg-[#0B1120] dark:text-slate-200 dark:hover:text-cyan-400"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${ticking ? 'animate-spin text-cyan-500' : ''}`} />
              <span>{t.refreshNow}</span>
            </button>

            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={() => setAddOpen(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-600 px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-cyan-500/20 transition-all hover:from-cyan-400 hover:to-sky-500"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t.addMachine}</span>
            </motion.button>
          </div>
        )}
      </div>

      {/* No Factory Selected Condition */}
      {!selectedFactoryId ? (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white/75 px-6 py-16 text-center backdrop-blur-md dark:border-slate-700/80 dark:bg-[#111827]/75"
        >
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400">
            <Building2 className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {t.selectFactoryPromptTitle}
          </h2>
          <p className="mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
            {t.selectFactoryPromptDesc}
          </p>
          <button
            type="button"
            onClick={onGoHome}
            className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-cyan-500/20 transition-all hover:from-cyan-400 hover:to-sky-500"
          >
            <Building2 className="h-4 w-4" />
            <span>{t.goToHome}</span>
          </button>
        </motion.div>
      ) : (
        <>
          {/* Factory Heading + KPIs */}
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {activeFactory?.name || t.dashboardTitle}
              </h1>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {activeFactory?.location ? `${activeFactory.location} • ` : ''}
                {lastUpdated ? `${t.lastUpdated}: ${lastUpdated.toLocaleTimeString()}` : t.dashboardTitle}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-4 dark:border-slate-800 dark:bg-[#111827]/80">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>{t.totalMachines}</span>
                <Cpu className="h-4 w-4 text-cyan-500" />
              </div>
              <p className="font-mono-num mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                {machines.length}
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4">
              <div className="flex items-center justify-between text-xs font-medium text-emerald-700 dark:text-emerald-300">
                <span>{t.onlineMachines}</span>
                <Activity className="h-4 w-4" />
              </div>
              <p className="font-mono-num mt-2 text-2xl font-bold text-emerald-700 dark:text-emerald-300">
                {onlineCount}
              </p>
            </div>

            <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4">
              <div className="flex items-center justify-between text-xs font-medium text-amber-700 dark:text-amber-300">
                <span>{t.warningMachines}</span>
                <AlertTriangle className="h-4 w-4" />
              </div>
              <p className="font-mono-num mt-2 text-2xl font-bold text-amber-700 dark:text-amber-300">
                {warningCount}
              </p>
            </div>

            <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-4">
              <div className="flex items-center justify-between text-xs font-medium text-rose-700 dark:text-rose-300">
                <span>{t.criticalMachines}</span>
                <ShieldAlert className="h-4 w-4" />
              </div>
              <p className="font-mono-num mt-2 text-2xl font-bold text-rose-700 dark:text-rose-300">
                {criticalCount}
              </p>
            </div>
          </div>

          {/* Machines Monitoring Table */}
          {loading ? (
            <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white/70 dark:border-slate-800 dark:bg-[#111827]/70" />
          ) : machines.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white/75 px-6 py-14 text-center dark:border-slate-700 dark:bg-[#111827]/75">
              <Cpu className="mb-3 h-10 w-10 text-cyan-500" />
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t.noMachinesTitle}</h3>
              <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
                {t.noMachinesDesc}
              </p>
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-600 px-4 py-2.5 text-sm font-semibold text-white transition-all hover:from-cyan-400 hover:to-sky-500"
              >
                <Plus className="h-4 w-4" />
                <span>{t.addMachine}</span>
              </button>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white/85 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-[#111827]/85">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] border-collapse text-start">
                  <thead>
                    <tr className="border-b border-slate-200/90 bg-slate-50/90 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-[#0B1120]/80 dark:text-slate-400">
                      <th className="px-5 py-3.5 text-start">{t.colMachineName}</th>
                      <th className="px-5 py-3.5 text-start">{t.colOverallStatus}</th>
                      <th className="px-5 py-3.5 text-start">
                        <span className="inline-flex items-center gap-1.5">
                          <Flame className="h-3.5 w-3.5 text-cyan-500" />
                          {t.colTemperature}
                        </span>
                      </th>
                      <th className="px-5 py-3.5 text-start">
                        <span className="inline-flex items-center gap-1.5">
                          <Gauge className="h-3.5 w-3.5 text-cyan-500" />
                          {t.colVibration}
                        </span>
                      </th>
                      <th className="px-5 py-3.5 text-start">
                        <span className="inline-flex items-center gap-1.5">
                          <Zap className="h-3.5 w-3.5 text-cyan-500" />
                          {t.colCurrent}
                        </span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {machines.map((m) => {
                      const machineChartKey = m.supabaseMachine || m.name;
                      const isChartSelected =
                        (selectedChartMachine || machines[0]?.supabaseMachine || machines[0]?.name) ===
                        machineChartKey;
                      return (
                      <tr
                        key={m.id}
                        onClick={() => setSelectedChartMachine(machineChartKey)}
                        className={`group cursor-pointer transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/35 ${
                          isChartSelected ? 'bg-cyan-500/[0.04]' : ''
                        }`}
                      >
                        {/* 1. Machine Name + quick inline edit/rename */}
                        <td className="px-5 py-4">
                          {editingId === m.id ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                autoFocus
                                value={editingName}
                                onChange={(e) => setEditingName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitRename(m.id);
                                  if (e.key === 'Escape') setEditingId(null);
                                }}
                                className="w-44 rounded-lg border border-cyan-500 bg-white px-2.5 py-1 text-sm font-medium text-slate-900 outline-none dark:bg-[#0B1120] dark:text-white"
                              />
                              <button
                                type="button"
                                onClick={() => commitRename(m.id)}
                                className="cursor-pointer rounded-lg bg-emerald-500/15 p-1.5 text-emerald-600 transition-colors hover:bg-emerald-500/25 dark:text-emerald-400"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="cursor-pointer rounded-lg bg-slate-200/70 p-1.5 text-slate-600 transition-colors hover:bg-slate-300/70 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                  {m.name}
                                </p>
                                <p className="font-mono-num text-[11px] text-slate-400 dark:text-slate-500">
                                  {m.deviceId}
                                </p>
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => startRename(m)}
                                  title={t.renameMachine}
                                  className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-cyan-600 dark:hover:bg-slate-800 dark:hover:text-cyan-400"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMachine(m.id)}
                                  title={t.unlinkMachine}
                                  className="cursor-pointer rounded-lg p-1.5 text-slate-400 opacity-0 transition-all group-hover:opacity-100 hover:bg-rose-500/10 hover:text-rose-500"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          )}
                        </td>

                        {/* 2. Overall Machine Status */}
                        <td className="px-5 py-4">
                          <OverallStatusBadge status={m.overallStatus} t={t} />
                        </td>

                        {/* 3. Temperature (°C) + Safe/Danger badge */}
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono-num min-w-[4.4rem] text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {m.temperature.toFixed(1)} °C
                            </span>
                            <MetricBadge status={m.tempStatus} t={t} />
                          </div>
                        </td>

                        {/* 4. Vibration (mm/s) + Safe/Danger badge */}
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono-num min-w-[5.2rem] text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {m.vibration.toFixed(2)} mm/s
                            </span>
                            <MetricBadge status={m.vibStatus} t={t} />
                          </div>
                        </td>

                        {/* 5. Current (A) + Safe/Danger badge */}
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono-num min-w-[4.1rem] text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {m.current.toFixed(1)} A
                            </span>
                            <MetricBadge status={m.currStatus} t={t} />
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Interactive Telemetry Charts (Last Day 24h / Last Month 30d / Last 3 Months 90d) */}
          <TelemetryCharts
            t={t}
            machines={machines}
            selectedMachineName={selectedChartMachine}
            onSelectMachineName={setSelectedChartMachine}
            refreshKey={chartRefreshKey}
          />
        </>
      )}

      {/* Link Machine Modal (Zero-Tech) */}
      <AnimatePresence>
        {addOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
            onClick={() => setAddOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#111827]"
            >
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {t.addMachineTitle}
                </h2>
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="cursor-pointer rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleAddMachine} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {t.machineName} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder={t.machineNamePlaceholder}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {t.deviceStickerLabel} <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={newStickerCode}
                      onChange={(e) => setNewStickerCode(e.target.value)}
                      placeholder={t.deviceStickerPlaceholder}
                      className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setQrOpen(true)}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-700 transition-colors hover:bg-cyan-500/20 dark:text-cyan-300"
                    >
                      <QrCode className="h-4 w-4" />
                      <span>{t.scanQrCode}</span>
                    </button>
                  </div>
                </div>

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setAddOpen(false)}
                    className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={savingMachine}
                    className="cursor-pointer rounded-xl bg-gradient-to-r from-cyan-500 to-sky-600 px-5 py-2 text-sm font-semibold text-white shadow-md shadow-cyan-500/20 transition-all hover:from-cyan-400 hover:to-sky-500 disabled:opacity-60"
                  >
                    {savingMachine ? '...' : t.linkDeviceBtn}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* QR Code Scanner Modal */}
      <AnimatePresence>
        {qrOpen && (
          <QrScannerModal
            t={t}
            mode="machine"
            onDetected={(val) => setNewStickerCode(val)}
            onClose={() => setQrOpen(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
