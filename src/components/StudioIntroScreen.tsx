import { useEffect, useRef, useState } from 'react';

interface StudioIntroScreenProps {
  onComplete: () => void;
}

const INTRO_HOLD_MS = 3800;
const FADE_OUT_MS = 450;

export function StudioIntroScreen({ onComplete }: StudioIntroScreenProps) {
  const [phase, setPhase] = useState<'enter' | 'show' | 'exit'>('enter');
  const [progressStarted, setProgressStarted] = useState(false);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  const exitTimerRef = useRef<number | null>(null);
  const autoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    const enterRaf = window.requestAnimationFrame(() => {
      setPhase('show');
      setProgressStarted(true);
    });

    autoTimerRef.current = window.setTimeout(() => {
      if (completedRef.current) return;
      completedRef.current = true;
      setPhase('exit');
      exitTimerRef.current = window.setTimeout(() => {
        onCompleteRef.current();
      }, FADE_OUT_MS);
    }, INTRO_HOLD_MS);

    return () => {
      window.cancelAnimationFrame(enterRaf);
      if (autoTimerRef.current !== null) window.clearTimeout(autoTimerRef.current);
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
    };
  }, []);

  const isShown = phase === 'show';
  const isExiting = phase === 'exit';

  return (
    <div
      className={`relative flex h-full w-full select-none flex-col items-center justify-center overflow-hidden bg-[#04070F] text-white transition-opacity duration-500 ${
        isExiting ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* Ambient stadium spotlight glow */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(245,158,11,0.18)_0%,rgba(12,20,38,0.45)_42%,rgba(4,7,15,1)_76%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/50 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-amber-400/40 to-transparent" />

      {/* Center studio crest & title */}
      <div className="relative z-10 flex flex-col items-center px-6 text-center">
        {/* Minimal diamond emblem */}
        <div
          className={`mb-7 flex items-center gap-3 transition-all duration-700 ease-out ${
            isShown ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
          }`}
        >
          <span className="h-px w-10 bg-gradient-to-r from-transparent to-amber-400/80 sm:w-14" />
          <span className="flex h-10 w-10 rotate-45 items-center justify-center border border-amber-400/70 bg-amber-500/10 shadow-[0_0_24px_rgba(245,158,11,0.35)]">
            <span className="-rotate-45 font-['Barlow_Condensed'] text-sm font-bold tracking-wider text-amber-300">
              PS
            </span>
          </span>
          <span className="h-px w-10 bg-gradient-to-l from-transparent to-amber-400/80 sm:w-14" />
        </div>

        {/* Main Brand Title */}
        <div
          className={`transition-all delay-150 duration-700 ease-out ${
            isShown ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-4 scale-95 opacity-0'
          }`}
        >
          <div className="text-[11px] font-semibold uppercase tracking-[0.42em] text-amber-300/85 sm:text-xs">
            A Studio Original
          </div>
          <h1 className="mt-3 bg-gradient-to-b from-amber-100 via-amber-300 to-amber-500 bg-clip-text font-['Barlow_Condensed'] text-5xl font-bold uppercase tracking-[0.08em] text-transparent drop-shadow-[0_4px_24px_rgba(245,158,11,0.28)] sm:text-7xl">
            Prabh Sandhu Creation
          </h1>
        </div>

        {/* Expanding hairline divider */}
        <div
          className={`my-6 h-px bg-gradient-to-r from-transparent via-amber-400 to-transparent transition-all delay-300 duration-700 ease-out ${
            isShown ? 'w-56 opacity-90 sm:w-80' : 'w-0 opacity-0'
          }`}
        />

        {/* Game subtitle */}
        <p
          className={`font-['Barlow_Condensed'] text-base font-medium uppercase tracking-[0.34em] text-slate-300/90 transition-all delay-500 duration-700 ease-out sm:text-lg ${
            isShown ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'
          }`}
        >
          Auction Masters · The Cricket Boss
        </p>

        {/* Founder & Co-Founder Credits */}
        <div
          className={`mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-center transition-all delay-700 duration-700 ease-out ${
            isShown ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'
          }`}
        >
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-slate-400 sm:text-sm">
            <span>Founder</span>
            <span className="font-['Barlow_Condensed'] text-base font-bold tracking-[0.12em] text-amber-300 sm:text-lg">
              Prabh Sandhu
            </span>
          </div>
          <span className="hidden h-3.5 w-px bg-amber-400/35 sm:inline-block" />
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-slate-400 sm:text-sm">
            <span>Co-Founder</span>
            <span className="font-['Barlow_Condensed'] text-base font-bold tracking-[0.12em] text-amber-300 sm:text-lg">
              Shooter Dhillon
            </span>
          </div>
        </div>
      </div>

      {/* Bottom progress bar */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-white/10">
        <div
          className={`h-full bg-gradient-to-r from-amber-600 via-amber-400 to-amber-200 transition-all duration-[3700ms] ease-linear ${
            progressStarted ? 'w-full' : 'w-0'
          }`}
        />
      </div>
    </div>
  );
}
