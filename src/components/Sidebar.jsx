import { Home, User, LayoutDashboard, Languages, Moon, Sun, LogOut } from 'lucide-react';
import { motion } from 'framer-motion';

export default function Sidebar({
  t,
  activePage,
  onNavigate,
  onToggleLang,
  onToggleTheme,
  onSignOut,
  isDark,
  lang,
  user,
}) {
  const navItems = [
    {
      id: 'home',
      label: t.navHome,
      icon: Home,
      active: activePage === 'home',
      onClick: () => onNavigate('home'),
    },
    {
      id: 'account',
      label: t.navAccount,
      icon: User,
      active: activePage === 'account',
      onClick: () => onNavigate('account'),
    },
    {
      id: 'dashboard',
      label: t.navDashboard,
      icon: LayoutDashboard,
      active: activePage === 'dashboard',
      onClick: () => onNavigate('dashboard'),
    },
    {
      id: 'language',
      label: `${t.navLanguage} (${lang === 'en' ? 'AR' : 'EN'})`,
      icon: Languages,
      active: false,
      onClick: onToggleLang,
    },
    {
      id: 'mode',
      label: `${t.navMode} (${isDark ? t.lightMode : t.darkMode})`,
      icon: isDark ? Sun : Moon,
      active: false,
      onClick: onToggleTheme,
    },
    {
      id: 'signout',
      label: t.navSignOut,
      icon: LogOut,
      active: false,
      danger: true,
      onClick: onSignOut,
    },
  ];

  return (
    <aside className="w-full shrink-0 border-b border-slate-200/80 bg-white/75 backdrop-blur-xl transition-colors duration-300 lg:w-64 lg:border-b-0 lg:border-e dark:border-slate-800/80 dark:bg-[#111827]/75">
      <div className="flex flex-col justify-between p-3 sm:p-4 lg:sticky lg:top-16 lg:h-[calc(100vh-4rem)]">
        <div className="space-y-4">
          {/* Operator micro-card */}
          {user && (
            <button
              type="button"
              onClick={() => onNavigate('account')}
              title={t.navAccount}
              className="hidden w-full cursor-pointer items-center gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/90 p-3 text-start transition-all hover:border-cyan-500/40 hover:bg-cyan-500/5 lg:flex dark:border-slate-800 dark:bg-[#0B1120]/70 dark:hover:border-cyan-500/40"
            >
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.fullName}
                  className="h-10 w-10 shrink-0 rounded-xl object-cover ring-2 ring-cyan-500/40"
                />
              ) : (
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 font-bold text-cyan-600 ring-1 ring-cyan-500/30 dark:text-cyan-400">
                  {user.fullName?.charAt(0)?.toUpperCase() || 'U'}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {user.fullName}
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
              </div>
            </button>
          )}

          {/* Vertical stacked icon + label buttons */}
          <nav
            aria-label="Sidebar Navigation"
            className="flex flex-row gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:gap-2 lg:overflow-visible lg:pb-0"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <motion.button
                  key={item.id}
                  whileHover={{ x: item.active ? 0 : lang === 'ar' ? -3 : 3 }}
                  whileTap={{ scale: 0.98 }}
                  type="button"
                  onClick={item.onClick}
                  className={`group flex shrink-0 cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all lg:w-full ${
                    item.active
                      ? 'bg-cyan-500/15 text-cyan-700 ring-1 ring-cyan-500/40 dark:bg-cyan-500/15 dark:text-cyan-300 dark:ring-cyan-500/40'
                      : item.danger
                        ? 'text-rose-600 hover:bg-rose-500/10 dark:text-rose-400 dark:hover:bg-rose-500/15'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white'
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                      item.active
                        ? 'bg-cyan-500 text-white shadow-sm shadow-cyan-500/30'
                        : item.danger
                          ? 'bg-rose-500/10 text-rose-500 group-hover:bg-rose-500/20'
                          : 'bg-slate-100 text-slate-500 group-hover:text-cyan-600 dark:bg-slate-800/80 dark:text-slate-400 dark:group-hover:text-cyan-400'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="truncate">{item.label}</span>
                </motion.button>
              );
            })}
          </nav>
        </div>

        <div className="hidden border-t border-slate-200/70 pt-3 text-[11px] text-slate-400 lg:block dark:border-slate-800/70 dark:text-slate-500">
          <p className="font-medium text-slate-500 dark:text-slate-400">PredictEdge v1.0</p>
          <p>{t.tagline}</p>
        </div>
      </div>
    </aside>
  );
}
