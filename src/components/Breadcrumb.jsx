import { Fragment } from 'react';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Home } from 'lucide-react';

export default function Breadcrumb({ items, lang, onBack, backLabel }) {
  const Separator = lang === 'ar' ? ChevronLeft : ChevronRight;
  const BackArrow = lang === 'ar' ? ArrowRight : ArrowLeft;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          const isFirst = idx === 0;
          return (
            <Fragment key={`${item.label}-${idx}`}>
              {idx > 0 && (
                <Separator className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
              )}
              {item.onClick && !isLast ? (
                <button
                  type="button"
                  onClick={item.onClick}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 font-medium text-slate-600 transition-colors hover:bg-cyan-500/10 hover:text-cyan-600 dark:text-slate-300 dark:hover:text-cyan-400"
                >
                  {isFirst && <Home className="h-3.5 w-3.5 text-cyan-500" />}
                  <span className="max-w-[180px] truncate">{item.label}</span>
                </button>
              ) : (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-semibold ${
                    isLast
                      ? 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
                      : 'text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {isFirst && <Home className="h-3.5 w-3.5 text-cyan-500" />}
                  <span className="max-w-[220px] truncate">{item.label}</span>
                </span>
              )}
            </Fragment>
          );
        })}
      </nav>

      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition-all hover:border-cyan-500/50 hover:bg-cyan-500/5 hover:text-cyan-600 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-200 dark:hover:border-cyan-500/50 dark:hover:text-cyan-400"
        >
          <BackArrow className="h-3.5 w-3.5" />
          <span>{backLabel}</span>
        </button>
      )}
    </div>
  );
}
