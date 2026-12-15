import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Camera,
  CheckCircle2,
  Lock,
  Mail,
  Phone,
  Trash2,
  User,
} from 'lucide-react';
import { api } from '../lib/api';
import { readImageAsDataUrl } from '../lib/imageUtils';
import Breadcrumb from './Breadcrumb';

export default function AccountPage({ t, lang, user, onUserUpdated, onGoHome }) {
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || null);
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    setFullName(user?.fullName || '');
    setEmail(user?.email || '');
    setPhone(user?.phone || '');
    setAvatarUrl(user?.avatarUrl || null);
  }, [user]);

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readImageAsDataUrl(file, 360);
      setAvatarUrl(dataUrl);
      setSavedNotice(false);
    } catch {
      setError(t.errorGeneric);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSavedNotice(false);
    setSaving(true);
    try {
      const data = await api.updateProfile({
        fullName,
        email,
        phone,
        avatarUrl,
        newPassword: newPassword || undefined,
      });
      onUserUpdated(data.user);
      setNewPassword('');
      setSavedNotice(true);
    } catch (err) {
      if (err.code === 'EMAIL_EXISTS') setError(t.errorEmailExists);
      else if (err.code === 'PHONE_EXISTS') setError(t.errorPhoneExists);
      else if (err.code === 'WEAK_PASSWORD') setError(t.errorWeakPassword);
      else setError(err.message || t.errorGeneric);
    } finally {
      setSaving(false);
    }
  };

  const breadcrumbItems = [
    { label: t.navHome, onClick: onGoHome },
    { label: t.navAccount },
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Breadcrumb
        items={breadcrumbItems}
        lang={lang}
        onBack={onGoHome}
        backLabel={t.backLabel}
      />

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t.accountTitle}
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.accountSubtitle}</p>
      </div>

      <motion.form
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        onSubmit={handleSubmit}
        className="space-y-5 rounded-3xl border border-slate-200/90 bg-white/85 p-6 shadow-sm backdrop-blur-md sm:p-7 dark:border-slate-800 dark:bg-[#111827]/85"
      >
        {/* Profile Picture */}
        <div className="flex flex-col items-start gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center dark:border-slate-800">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-cyan-500/15 text-2xl font-bold text-cyan-600 ring-2 ring-cyan-500/30 dark:text-cyan-400">
            {avatarUrl ? (
              <img src={avatarUrl} alt={fullName} className="h-full w-full object-cover" />
            ) : (
              fullName?.charAt(0)?.toUpperCase() || <User className="h-8 w-8" />
            )}
          </div>

          <div className="space-y-2">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{fullName}</p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-cyan-500/50 hover:text-cyan-600 dark:border-slate-700 dark:bg-[#0B1120] dark:text-slate-200 dark:hover:text-cyan-400"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>{t.changeAvatar}</span>
              </button>

              {avatarUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setAvatarUrl(null);
                    setSavedNotice(false);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold text-rose-500 transition-colors hover:bg-rose-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t.removePhoto}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-600 dark:text-rose-300">
            {error}
          </div>
        )}

        {savedNotice && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{t.profileSaved}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t.fullName}
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 ps-10 pe-3.5 text-sm text-slate-900 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t.phone}
            </label>
            <div className="relative">
              <Phone className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 ps-10 pe-3.5 text-sm text-slate-900 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            {t.email}
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 ps-10 pe-3.5 text-sm text-slate-900 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            {t.newPasswordLabel}
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="password"
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder={t.newPasswordPlaceholder}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 ps-10 pe-3.5 text-sm text-slate-900 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <motion.button
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            type="submit"
            disabled={saving}
            className="cursor-pointer rounded-xl bg-gradient-to-r from-cyan-500 to-sky-600 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-cyan-500/20 transition-all hover:from-cyan-400 hover:to-sky-500 disabled:opacity-60"
          >
            {saving ? '...' : t.saveProfile}
          </motion.button>
        </div>
      </motion.form>
    </div>
  );
}
