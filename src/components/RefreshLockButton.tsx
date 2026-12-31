import { Lock, LockOpen } from 'lucide-react';

interface RefreshLockButtonProps {
  locked: boolean;
  onToggle: () => void;
  variant?: 'inline' | 'floating';
}

export function RefreshLockButton({
  locked,
  onToggle,
  variant = 'inline',
}: RefreshLockButtonProps) {
  const title = locked
    ? 'Refresh is locked (blocks pull-to-refresh, F5/Ctrl+R, and reload prompt). Click to unlock.'
    : 'Lock game to stop accidental refresh (pull-to-refresh, F5/Ctrl+R, reload prompt).';

  const baseClasses = locked
    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
    : 'border-white/15 bg-[#090f1d]/92 text-slate-300 hover:border-amber-400/50 hover:text-amber-200';

  if (variant === 'floating') {
    return (
      <button
        type="button"
        onClick={onToggle}
        title={title}
        aria-pressed={locked}
        aria-label={locked ? 'Unlock refresh' : 'Lock refresh'}
        className={`fixed bottom-4 right-4 z-40 flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold shadow-xl transition-colors ${baseClasses}`}
      >
        {locked ? (
          <Lock className="h-4 w-4 text-emerald-300" />
        ) : (
          <LockOpen className="h-4 w-4 text-slate-300" />
        )}
        <span>{locked ? 'Locked' : 'Lock'}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onToggle}
      title={title}
      aria-pressed={locked}
      aria-label={locked ? 'Unlock refresh' : 'Lock refresh'}
      className={`flex h-10 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold shadow-lg transition-colors ${baseClasses}`}
    >
      {locked ? (
        <Lock className="h-4 w-4 text-emerald-300" />
      ) : (
        <LockOpen className="h-4 w-4" />
      )}
      <span>{locked ? 'Locked' : 'Lock'}</span>
    </button>
  );
}

export function RefreshLockToast({ notice }: { notice: string | null }) {
  if (!notice) return null;
  return (
    <div className="pointer-events-none fixed left-1/2 top-4 z-50 -translate-x-1/2 rounded-xl border border-emerald-400/40 bg-[#08121f]/95 px-3.5 py-2 text-xs font-semibold text-emerald-200 shadow-2xl">
      {notice}
    </div>
  );
}
