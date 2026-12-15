import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity,
  Building2,
  Camera,
  Cpu,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { api } from '../lib/api';
import { readImageAsDataUrl } from '../lib/imageUtils';

function TypewriterHero({ text }) {
  const [displayed, setDisplayed] = useState('');

  useEffect(() => {
    setDisplayed('');
    let idx = 0;
    const interval = setInterval(() => {
      idx += 1;
      setDisplayed(text.slice(0, idx));
      if (idx >= text.length) {
        clearInterval(interval);
      }
    }, 55);
    return () => clearInterval(interval);
  }, [text]);

  return (
    <h1 className="min-h-[3.2rem] text-center text-3xl font-extrabold tracking-tight sm:min-h-[4rem] sm:text-5xl lg:text-[3.25rem]">
      <span className="bg-gradient-to-r from-cyan-400 via-sky-500 to-teal-300 bg-clip-text text-transparent dark:from-cyan-300 dark:via-sky-400 dark:to-teal-200">
        {displayed}
      </span>
      <motion.span
        animate={{ opacity: [1, 0, 1] }}
        transition={{ duration: 0.9, repeat: Infinity, ease: 'linear' }}
        className="ms-1 inline-block h-[0.95em] w-[3px] translate-y-[0.12em] rounded-full bg-cyan-400"
      />
    </h1>
  );
}

export default function AuthPage({ t, lang, onAuthSuccess }) {
  const [tab, setTab] = useState('login'); // 'login' | 'signup'
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Signup fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [avatarUrl, setAvatarUrl] = useState(null);
  const avatarInputRef = useRef(null);

  const mapError = (err) => {
    if (err.code === 'EMAIL_EXISTS') return t.errorEmailExists;
    if (err.code === 'PHONE_EXISTS') return t.errorPhoneExists;
    if (err.code === 'INVALID_CREDENTIALS') return t.errorInvalidCredentials;
    if (err.code === 'WEAK_PASSWORD') return t.errorWeakPassword;
    if (err.code === 'VALIDATION_ERROR') return t.errorValidation;
    return err.message || t.errorGeneric;
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readImageAsDataUrl(file, 360);
      setAvatarUrl(dataUrl);
    } catch {
      setError(t.errorGeneric);
    }
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await api.login({ identifier, password: loginPassword });
      onAuthSuccess(data);
    } catch (err) {
      setError(mapError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSignupSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await api.signup({
        fullName,
        phone,
        email,
        password: signupPassword,
        avatarUrl,
      });
      onAuthSuccess(data);
    } catch (err) {
      setError(mapError(err));
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = () => {
    setTab('login');
    setIdentifier('demo@predictedge.io');
    setLoginPassword('Predict123!');
    setError('');
  };

  const features = [
    { icon: Cpu, title: t.feature1Title, desc: t.feature1Desc },
    { icon: Building2, title: t.feature2Title, desc: t.feature2Desc },
    { icon: ShieldCheck, title: t.feature3Title, desc: t.feature3Desc },
  ];

  return (
    <main className="relative z-20 mx-auto flex min-h-[calc(100vh-4rem)] max-w-6xl flex-col items-center justify-center px-4 py-10 sm:px-6">
      {/* Center/Top Hero Typewriter Section */}
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55 }}
        className="mb-8 flex max-w-3xl flex-col items-center text-center"
      >
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-4 py-1.5 text-xs font-semibold text-cyan-700 backdrop-blur-md dark:text-cyan-300">
          <Activity className="h-3.5 w-3.5 animate-pulse" />
          <span>{t.heroBadge}</span>
        </div>

        <TypewriterHero key={lang} text={t.heroTypewriter} />

        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
          {t.heroSubtitle}
        </p>
      </motion.div>

      {/* Authentication Tabbed Card */}
      <motion.div
        initial={{ opacity: 0, y: 22 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, delay: 0.1 }}
        className="w-full max-w-md rounded-3xl border border-slate-200/90 bg-white/85 p-6 shadow-2xl shadow-slate-900/5 backdrop-blur-2xl sm:p-7 dark:border-slate-800/90 dark:bg-[#111827]/88 dark:shadow-cyan-950/30"
      >
        {/* Tabs */}
        <div className="mb-6 grid grid-cols-2 rounded-2xl bg-slate-100 p-1 dark:bg-[#0B1120]">
          {['login', 'signup'].map((mode) => {
            const active = tab === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  setTab(mode);
                  setError('');
                }}
                className={`relative cursor-pointer rounded-xl py-2.5 text-sm font-semibold transition-colors ${
                  active
                    ? 'text-slate-900 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="auth-tab-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-white shadow-sm dark:bg-slate-800/90"
                  />
                )}
                <span className="relative z-10">
                  {mode === 'login' ? t.loginTab : t.signupTab}
                </span>
              </button>
            );
          })}
        </div>

        {error && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-600 dark:text-rose-300"
          >
            {error}
          </motion.div>
        )}

        <AnimatePresence mode="wait">
          {tab === 'login' ? (
            <motion.form
              key="login-form"
              initial={{ opacity: 0, x: lang === 'ar' ? 12 : -12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: lang === 'ar' ? -12 : 12 }}
              transition={{ duration: 0.2 }}
              onSubmit={handleLoginSubmit}
              className="space-y-4"
            >
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.identifierLabel}
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={t.identifierPlaceholder}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 ps-10 pe-3.5 text-sm text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700/80 dark:bg-[#0B1120]/80 dark:text-white dark:focus:border-cyan-400"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.password}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder={t.passwordPlaceholder}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 ps-10 pe-10 text-sm text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700/80 dark:bg-[#0B1120]/80 dark:text-white dark:focus:border-cyan-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute top-1/2 end-3 -translate-y-1/2 cursor-pointer text-slate-400 transition-colors hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <motion.button
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                type="submit"
                disabled={loading}
                className="mt-2 w-full cursor-pointer rounded-xl bg-gradient-to-r from-cyan-500 to-sky-600 py-3 text-sm font-semibold text-white shadow-lg shadow-cyan-500/25 transition-all hover:from-cyan-400 hover:to-sky-500 disabled:opacity-60"
              >
                {loading ? '...' : t.loginButton}
              </motion.button>

              <div className="flex flex-col items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={fillDemo}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-700 transition-colors hover:bg-cyan-500/20 dark:text-cyan-300"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{t.demoFillButton}</span>
                </button>
                <span className="text-[11px] text-slate-400 dark:text-slate-500">{t.demoHint}</span>
              </div>
            </motion.form>
          ) : (
            <motion.form
              key="signup-form"
              initial={{ opacity: 0, x: lang === 'ar' ? -12 : 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: lang === 'ar' ? 12 : -12 }}
              transition={{ duration: 0.2 }}
              onSubmit={handleSignupSubmit}
              className="space-y-3.5"
            >
              {/* Optional Profile Picture upload with live avatar preview */}
              <div className="flex items-center gap-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-[#0B1120]/60">
                <div className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-cyan-500/15 text-cyan-600 ring-1 ring-cyan-500/30 dark:text-cyan-400">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="Avatar Preview" className="h-full w-full object-cover" />
                  ) : (
                    <User className="h-6 w-6" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {t.profilePictureOptional}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-slate-700 shadow-xs ring-1 ring-slate-200 transition-colors hover:text-cyan-600 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700 dark:hover:text-cyan-400"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>{t.uploadPhoto}</span>
                    </button>
                    {avatarUrl && (
                      <button
                        type="button"
                        onClick={() => setAvatarUrl(null)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-rose-500 transition-colors hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t.removePhoto}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.fullName}
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={t.fullNamePlaceholder}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 ps-10 pe-3.5 text-sm text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700/80 dark:bg-[#0B1120]/80 dark:text-white dark:focus:border-cyan-400"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.phone}
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={t.phonePlaceholder}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 ps-10 pe-3.5 text-sm text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700/80 dark:bg-[#0B1120]/80 dark:text-white dark:focus:border-cyan-400"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.email}
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t.emailPlaceholder}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 ps-10 pe-3.5 text-sm text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700/80 dark:bg-[#0B1120]/80 dark:text-white dark:focus:border-cyan-400"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.password}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={signupPassword}
                    onChange={(e) => setSignupPassword(e.target.value)}
                    placeholder={t.passwordPlaceholder}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 ps-10 pe-10 text-sm text-slate-900 outline-none transition-all focus:border-cyan-500 focus:bg-white focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700/80 dark:bg-[#0B1120]/80 dark:text-white dark:focus:border-cyan-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute top-1/2 end-3 -translate-y-1/2 cursor-pointer text-slate-400 transition-colors hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <motion.button
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                type="submit"
                disabled={loading}
                className="mt-2 w-full cursor-pointer rounded-xl bg-gradient-to-r from-cyan-500 to-sky-600 py-3 text-sm font-semibold text-white shadow-lg shadow-cyan-500/25 transition-all hover:from-cyan-400 hover:to-sky-500 disabled:opacity-60"
              >
                {loading ? '...' : t.signupButton}
              </motion.button>
            </motion.form>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Feature Highlights */}
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, delay: 0.2 }}
        className="mt-8 grid w-full max-w-4xl grid-cols-1 gap-4 sm:grid-cols-3"
      >
        {features.map((f) => {
          const Icon = f.icon;
          return (
            <div
              key={f.title}
              className="rounded-2xl border border-slate-200/80 bg-white/70 p-4 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#111827]/65"
            >
              <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-400">
                <Icon className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{f.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {f.desc}
              </p>
            </div>
          );
        })}
      </motion.div>
    </main>
  );
}
