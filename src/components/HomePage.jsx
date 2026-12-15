import { useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  ArrowLeft,
  Building2,
  Camera,
  ChevronDown,
  Cpu,
  Link2,
  MapPin,
  Pencil,
  Plus,
  QrCode,
  Sparkles,
  Trash2,
  Webhook,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { readImageAsDataUrl } from '../lib/imageUtils';
import QrScannerModal from './QrScannerModal';

export default function HomePage({
  t,
  lang,
  factories,
  loading,
  onRefreshFactories,
  onSelectFactory,
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [editingFactory, setEditingFactory] = useState(null);
  const [name, setName] = useState('');
  const [logoUrl, setLogoUrl] = useState(null);
  const [connectionCode, setConnectionCode] = useState('');
  const [webhookOpen, setWebhookOpen] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const logoInputRef = useRef(null);

  const openCreateModal = () => {
    setEditingFactory(null);
    setName('');
    setLogoUrl(null);
    setConnectionCode('');
    setWebhookUrl('');
    setWebhookOpen(false);
    setLocation('');
    setDescription('');
    setError('');
    setModalOpen(true);
  };

  const openEditModal = (e, factory) => {
    e.stopPropagation();
    setEditingFactory(factory);
    setName(factory.name);
    setLogoUrl(factory.logoUrl || null);
    setConnectionCode(factory.connectionCode || '');
    setWebhookUrl(factory.webhookUrl || '');
    setWebhookOpen(Boolean(factory.webhookUrl));
    setLocation(factory.location || '');
    setDescription(factory.description || '');
    setError('');
    setModalOpen(true);
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readImageAsDataUrl(file, 320);
      setLogoUrl(dataUrl);
    } catch {
      setError(t.errorGeneric);
    }
  };

  const handleDelete = async (e, factory) => {
    e.stopPropagation();
    if (!window.confirm(t.deleteFactoryConfirm)) return;
    await api.deleteFactory(factory.id);
    await onRefreshFactories();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !connectionCode.trim()) {
      setError(t.errorValidation);
      return;
    }
    if (webhookUrl.trim() && !/^https?:\/\//i.test(webhookUrl.trim())) {
      setError(t.errorInvalidWebhook);
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const payload = {
        name: name.trim(),
        logoUrl,
        connectionCode: connectionCode.trim(),
        webhookUrl: webhookUrl.trim(),
        location: location.trim(),
        description: description.trim(),
      };
      if (editingFactory) {
        await api.updateFactory(editingFactory.id, payload);
      } else {
        await api.createFactory(payload);
      }
      setModalOpen(false);
      await onRefreshFactories();
    } catch (err) {
      if (err.code === 'INVALID_WEBHOOK') setError(t.errorInvalidWebhook);
      else setError(err.message || t.errorGeneric);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateSample = async () => {
    setSubmitting(true);
    try {
      await api.createSampleFactory();
      await onRefreshFactories();
    } finally {
      setSubmitting(false);
    }
  };

  const DirectionArrow = lang === 'ar' ? ArrowLeft : ArrowRight;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            {t.homeTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.homeSubtitle}</p>
        </div>

        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          type="button"
          onClick={openCreateModal}
          className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-cyan-500/20 transition-all hover:from-cyan-400 hover:to-sky-500"
        >
          <Plus className="h-4 w-4" />
          <span>{t.addFactory}</span>
        </motion.button>
      </div>

      {/* Factory Cards Grid or Empty State */}
      {loading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-52 animate-pulse rounded-2xl border border-slate-200 bg-white/70 dark:border-slate-800 dark:bg-[#111827]/70"
            />
          ))}
        </div>
      ) : factories.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white/70 px-6 py-16 text-center backdrop-blur-md dark:border-slate-700/80 dark:bg-[#111827]/70"
        >
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400">
            <Building2 className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t.noFactoriesTitle}</h2>
          <p className="mt-1.5 max-w-md text-sm text-slate-500 dark:text-slate-400">
            {t.noFactoriesDesc}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-cyan-500/20 transition-all hover:from-cyan-400 hover:to-sky-500"
            >
              <Plus className="h-4 w-4" />
              <span>{t.addFactory}</span>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleCreateSample}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:border-cyan-500/40 hover:text-cyan-600 dark:border-slate-700 dark:bg-[#0B1120] dark:text-slate-200 dark:hover:text-cyan-400"
            >
              <Sparkles className="h-4 w-4 text-cyan-500" />
              <span>{t.addSampleFactory}</span>
            </button>
          </div>
        </motion.div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {factories.map((factory, idx) => (
            <motion.div
              key={factory.id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: idx * 0.04 }}
              whileHover={{ y: -4 }}
              onClick={() => onSelectFactory(factory.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectFactory(factory.id);
                }
              }}
              className="group relative flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/90 bg-white/85 p-5 shadow-sm backdrop-blur-md transition-all hover:border-cyan-500/50 hover:shadow-xl hover:shadow-cyan-500/10 dark:border-slate-800 dark:bg-[#111827]/85 dark:hover:border-cyan-500/50"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    {factory.logoUrl ? (
                      <img
                        src={factory.logoUrl}
                        alt={factory.name}
                        className="h-11 w-11 shrink-0 rounded-xl object-cover ring-1 ring-cyan-500/35"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cyan-500/12 text-cyan-600 ring-1 ring-cyan-500/25 dark:text-cyan-400">
                        <Building2 className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-bold text-slate-900 transition-colors group-hover:text-cyan-600 dark:text-white dark:group-hover:text-cyan-400">
                        {factory.name}
                      </h3>
                      {factory.location && (
                        <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500 dark:text-slate-400">
                          <MapPin className="h-3 w-3 shrink-0" />
                          <span className="truncate">{factory.location}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Rename / Delete actions */}
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => openEditModal(e, factory)}
                      title={t.renameFactory}
                      className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-cyan-600 dark:hover:bg-slate-800 dark:hover:text-cyan-400"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleDelete(e, factory)}
                      title={t.deleteFactory}
                      className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {factory.description && (
                  <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {factory.description}
                  </p>
                )}

                {factory.connectionCode && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="font-mono-num inline-flex max-w-full items-center gap-1.5 truncate rounded-lg border border-slate-200/80 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 dark:border-slate-800 dark:bg-[#0B1120]/70 dark:text-slate-300">
                      <Link2 className="h-3 w-3 shrink-0 text-cyan-500" />
                      <span className="truncate">{factory.connectionCode}</span>
                    </span>
                    {factory.webhookUrl && (
                      <span
                        title={factory.webhookUrl}
                        className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/10 px-2 py-1 text-[11px] font-medium text-cyan-700 dark:text-cyan-300"
                      >
                        <Webhook className="h-3 w-3" />
                        <span>API</span>
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800/80">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      <Cpu className="h-3.5 w-3.5 text-cyan-500" />
                      <span className="font-mono-num">{factory.machineCount}</span> {t.machinesCount}
                    </span>

                    {factory.onlineCount > 0 && (
                      <span className="rounded-lg bg-emerald-500/12 px-2 py-1 font-medium text-emerald-700 dark:text-emerald-400">
                        {factory.onlineCount} {t.healthyShort}
                      </span>
                    )}
                    {factory.warningCount > 0 && (
                      <span className="rounded-lg bg-amber-500/12 px-2 py-1 font-medium text-amber-700 dark:text-amber-400">
                        {factory.warningCount} {t.warningShort}
                      </span>
                    )}
                    {factory.criticalCount > 0 && (
                      <span className="rounded-lg bg-rose-500/12 px-2 py-1 font-medium text-rose-700 dark:text-rose-400">
                        {factory.criticalCount} {t.criticalShort}
                      </span>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-600 transition-transform group-hover:translate-x-0.5 dark:text-cyan-400">
                    <span>{t.openDashboard}</span>
                    <DirectionArrow className="h-3.5 w-3.5" />
                  </span>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Add / Edit Factory Modal */}
      <AnimatePresence>
        {modalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
            onClick={() => setModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#111827]"
            >
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {editingFactory ? t.editFactoryTitle : t.createFactoryTitle}
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="cursor-pointer rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {error && (
                <div className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Factory Name (Required) */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {t.factoryName} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t.factoryNamePlaceholder}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                  />
                </div>

                {/* Factory Logo (Optional) */}
                <div className="flex items-center gap-3.5 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-[#0B1120]/60">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-cyan-500/15 text-cyan-600 ring-1 ring-cyan-500/30 dark:text-cyan-400">
                    {logoUrl ? (
                      <img src={logoUrl} alt="Factory Logo" className="h-full w-full object-cover" />
                    ) : (
                      <Building2 className="h-6 w-6" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t.factoryLogoLabel}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleLogoUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => logoInputRef.current?.click()}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-slate-700 shadow-xs ring-1 ring-slate-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-600 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700 dark:hover:text-cyan-400"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        <span>{t.uploadFactoryLogo}</span>
                      </button>
                      {logoUrl && (
                        <button
                          type="button"
                          onClick={() => setLogoUrl(null)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-rose-500 transition-colors hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{t.removeFactoryLogo}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Device / Connection Link or Code (Required) + Scan QR Code */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {t.connectionCodeLabel} <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={connectionCode}
                      onChange={(e) => setConnectionCode(e.target.value)}
                      placeholder={t.connectionCodePlaceholder}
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

                {/* Optional Location & Description */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t.factoryLocation}
                    </label>
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder={t.factoryLocationPlaceholder}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {t.factoryDescription}
                    </label>
                    <input
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder={t.factoryDescriptionPlaceholder}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                    />
                  </div>
                </div>

                {/* Collapsible External Factory Webhook / API URL */}
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 dark:border-slate-800 dark:bg-[#0B1120]/50">
                  <button
                    type="button"
                    onClick={() => setWebhookOpen((v) => !v)}
                    className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:text-cyan-600 dark:text-slate-300 dark:hover:text-cyan-400"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Webhook className="h-3.5 w-3.5 text-cyan-500" />
                      <span>{t.advancedWebhookToggle}</span>
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${webhookOpen ? 'rotate-180' : ''}`}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {webhookOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="border-t border-slate-200/70 px-3.5 py-3 dark:border-slate-800/80">
                          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {t.webhookUrlLabel}
                          </label>
                          <input
                            type="url"
                            value={webhookUrl}
                            onChange={(e) => setWebhookUrl(e.target.value)}
                            placeholder={t.webhookUrlPlaceholder}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700 dark:bg-[#111827] dark:text-white"
                          />
                          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {t.webhookUrlHint}
                          </p>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="cursor-pointer rounded-xl bg-gradient-to-r from-cyan-500 to-sky-600 px-5 py-2 text-sm font-semibold text-white shadow-md shadow-cyan-500/20 transition-all hover:from-cyan-400 hover:to-sky-500 disabled:opacity-60"
                  >
                    {submitting ? '...' : editingFactory ? t.saveChanges : t.addFactory}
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
            mode="factory"
            onDetected={(val) => setConnectionCode(val)}
            onClose={() => setQrOpen(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
