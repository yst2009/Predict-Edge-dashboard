import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { translations } from './i18n/translations';
import { api, getStoredToken, setStoredToken } from './lib/api';
import AmbientBackground from './components/AmbientBackground';
import CursorGlow from './components/CursorGlow';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import AuthPage from './components/AuthPage';
import HomePage from './components/HomePage';
import DashboardPage from './components/DashboardPage';
import AccountPage from './components/AccountPage';

export default function App() {
  const [lang, setLang] = useState(() => localStorage.getItem('predictedge_lang') || 'en');
  const [isDark, setIsDark] = useState(() => {
    const saved = localStorage.getItem('predictedge_theme');
    return saved ? saved === 'dark' : true;
  });

  const [logoUrl, setLogoUrl] = useState(null);
  const [user, setUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);

  const [activePage, setActivePage] = useState('home'); // 'home' | 'dashboard' | 'account'
  const [factories, setFactories] = useState([]);
  const [factoriesLoading, setFactoriesLoading] = useState(false);
  const [selectedFactoryId, setSelectedFactoryId] = useState(null);

  const t = translations[lang] || translations.en;

  // Sync HTML dir, lang, and dark class
  useEffect(() => {
    const html = document.documentElement;
    html.lang = lang;
    html.dir = lang === 'ar' ? 'rtl' : 'ltr';
    localStorage.setItem('predictedge_lang', lang);
  }, [lang]);

  useEffect(() => {
    const html = document.documentElement;
    if (isDark) html.classList.add('dark');
    else html.classList.remove('dark');
    localStorage.setItem('predictedge_theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  // Fetch persisted brand logo + hydrate session
  useEffect(() => {
    api
      .getBrandLogo()
      .then((res) => setLogoUrl(res.logoUrl || null))
      .catch(() => {});

    const token = getStoredToken();
    if (!token) {
      setAuthChecking(false);
      return;
    }

    api
      .getMe()
      .then((res) => {
        setUser(res.user);
      })
      .catch(() => {
        setStoredToken(null);
        setUser(null);
      })
      .finally(() => setAuthChecking(false));
  }, []);

  const refreshFactories = useCallback(async () => {
    if (!user) return;
    setFactoriesLoading(true);
    try {
      const res = await api.getFactories();
      setFactories(res.factories || []);
      setSelectedFactoryId((prev) => {
        if (!prev) return null;
        const stillExists = (res.factories || []).some((f) => f.id === prev);
        return stillExists ? prev : null;
      });
    } finally {
      setFactoriesLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      refreshFactories();
    }
  }, [user, refreshFactories]);

  const handleToggleLang = () => setLang((prev) => (prev === 'en' ? 'ar' : 'en'));
  const handleToggleTheme = () => setIsDark((prev) => !prev);

  const handleUploadLogo = async (dataUrl) => {
    const res = await api.updateBrandLogo(dataUrl);
    setLogoUrl(res.logoUrl || null);
  };

  const handleResetLogo = async () => {
    await api.updateBrandLogo(null);
    setLogoUrl(null);
  };

  const handleAuthSuccess = ({ token, user: authedUser }) => {
    setStoredToken(token);
    setUser(authedUser);
    setSelectedFactoryId(null);
    setActivePage('home');
  };

  const handleSignOut = async () => {
    try {
      await api.logout();
    } catch {
      // ignore if session already cleared
    }
    setStoredToken(null);
    setUser(null);
    setFactories([]);
    setSelectedFactoryId(null);
    setActivePage('home');
  };

  const handleSelectFactoryFromHome = (factoryId) => {
    setSelectedFactoryId(factoryId);
    setActivePage('dashboard');
  };

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] text-slate-900 transition-colors duration-300 dark:bg-[#0B1120] dark:text-slate-100">
      <AmbientBackground isDark={isDark} />
      <CursorGlow intensity={user ? 'normal' : 'landing'} isDark={isDark} />

      <Header
        t={t}
        lang={lang}
        onToggleLang={handleToggleLang}
        isDark={isDark}
        onToggleTheme={handleToggleTheme}
        logoUrl={logoUrl}
        onUploadLogo={handleUploadLogo}
        onResetLogo={handleResetLogo}
      />

      {authChecking ? (
        <div className="relative z-20 flex min-h-[calc(100vh-4rem)] items-center justify-center">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-cyan-500 border-t-transparent" />
        </div>
      ) : !user ? (
        <AuthPage t={t} lang={lang} onAuthSuccess={handleAuthSuccess} />
      ) : (
        <div className="relative z-20 mx-auto flex min-h-[calc(100vh-4rem)] max-w-[1600px] flex-col lg:flex-row">
          <Sidebar
            t={t}
            activePage={activePage}
            onNavigate={setActivePage}
            onToggleLang={handleToggleLang}
            onToggleTheme={handleToggleTheme}
            onSignOut={handleSignOut}
            isDark={isDark}
            lang={lang}
            user={user}
          />

          <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
            <AnimatePresence mode="wait">
              {activePage === 'home' && (
                <motion.div
                  key="page-home"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                >
                  <HomePage
                    t={t}
                    lang={lang}
                    factories={factories}
                    loading={factoriesLoading}
                    onRefreshFactories={refreshFactories}
                    onSelectFactory={handleSelectFactoryFromHome}
                  />
                </motion.div>
              )}

              {activePage === 'dashboard' && (
                <motion.div
                  key="page-dashboard"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                >
                  <DashboardPage
                    t={t}
                    lang={lang}
                    factories={factories}
                    selectedFactoryId={selectedFactoryId}
                    onSelectFactory={setSelectedFactoryId}
                    onGoHome={() => setActivePage('home')}
                    onRefreshFactories={refreshFactories}
                  />
                </motion.div>
              )}

              {activePage === 'account' && (
                <motion.div
                  key="page-account"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                >
                  <AccountPage
                    t={t}
                    lang={lang}
                    user={user}
                    onUserUpdated={setUser}
                    onGoHome={() => setActivePage('home')}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </main>
        </div>
      )}
    </div>
  );
}
