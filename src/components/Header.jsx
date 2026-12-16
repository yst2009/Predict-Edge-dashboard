export default function Header({ t, logoUrl }) {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200/80 bg-white/80 backdrop-blur-xl transition-colors duration-300 dark:border-slate-800/80 dark:bg-[#0B1120]/85">
      <div className="mx-auto flex h-16 max-w-[1600px] items-center px-4 sm:px-6">
        {/* PredictEdge Logo (click to reload) */}
        <button
          type="button"
          onClick={() => window.location.reload()}
          title={t.reloadPage}
          aria-label={t.reloadPage}
          className="group flex cursor-pointer items-center rounded-xl px-1.5 py-1 transition-all hover:opacity-85 hover:ring-2 hover:ring-cyan-500/40 active:scale-[0.98]"
        >
          <img
            src={logoUrl || '/default-logo.png'}
            alt={t.brandName}
            className="h-8 w-auto max-w-[185px] object-contain sm:h-9"
          />
        </button>
      </div>
    </header>
  );
}
