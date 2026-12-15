import { useRef } from 'react';
import { Globe, Moon, Sun, Upload, RotateCcw } from 'lucide-react';
import { motion } from 'framer-motion';
import { readImageAsDataUrl } from '../lib/imageUtils';

export default function Header({
  t,
  lang,
  onToggleLang,
  isDark,
  onToggleTheme,
  logoUrl,
  onUploadLogo,
  onResetLogo,
}) {
  const fileInputRef = useRef(null);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readImageAsDataUrl(file, 520);
      await onUploadLogo(dataUrl);
    } catch {
      // ignore invalid file
    }
  };

  const isCustomLogo = Boolean(logoUrl);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200/80 bg-white/80 backdrop-blur-xl transition-colors duration-300 dark:border-slate-800/80 dark:bg-[#0B1120]/85">
      <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between px-4 sm:px-6">
        {/* Start side: Always-visible PredictEdge Logo (click to reload) + easy upload/replace */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => window.location.reload()}
            title={t.reloadPage}
            aria-label={t.reloadPage}
            className={`group flex cursor-pointer items-center rounded-xl transition-all hover:opacity-85 hover:ring-2 hover:ring-cyan-500/40 active:scale-[0.98] ${
              !isCustomLogo && !isDark
                ? 'bg-slate-900 px-3 py-1.5 shadow-sm ring-1 ring-slate-800/20'
                : 'px-1.5 py-1'
            }`}
          >
            <img
              src={logoUrl || '/default-logo.png'}
              alt={t.brandName}
              className="h-8 w-auto max-w-[185px] object-contain sm:h-9"
            />
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
            aria-label={t.uploadLogo}
          />

          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title={t.uploadLogo}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100/80 px-2.5 text-xs font-medium text-slate-600 transition-colors hover:border-cyan-500/50 hover:text-cyan-600 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-400 dark:hover:border-cyan-500/50 dark:hover:text-cyan-400"
          >
            <Upload className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{t.uploadLogo}</span>
          </motion.button>

          {isCustomLogo && (
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              type="button"
              onClick={onResetLogo}
              title={t.resetLogo}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-slate-100/80 text-slate-500 transition-colors hover:border-rose-500/40 hover:text-rose-500 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-400 dark:hover:text-rose-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </motion.button>
          )}
        </div>

        {/* End side: Quick-toggle icon buttons for Language (EN/AR) & Theme (Dark/Light) */}
        <div className="flex items-center gap-2.5">
          <motion.button
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={onToggleLang}
            title={t.languageLabel}
            aria-label={t.languageLabel}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-xs transition-all hover:border-cyan-500/50 hover:text-cyan-600 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-200 dark:hover:border-cyan-500/50 dark:hover:text-cyan-400"
          >
            <Globe className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
            <span>{lang === 'en' ? 'AR' : 'EN'}</span>
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={onToggleTheme}
            title={isDark ? t.lightMode : t.darkMode}
            aria-label={isDark ? t.lightMode : t.darkMode}
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-xs transition-all hover:border-cyan-500/50 hover:text-cyan-600 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-200 dark:hover:border-cyan-500/50 dark:hover:text-cyan-400"
          >
            {isDark ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4 text-slate-700" />
            )}
          </motion.button>
        </div>
      </div>
    </header>
  );
}
