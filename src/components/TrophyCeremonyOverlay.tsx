import { useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TEAM_MAP } from '../game/teams';
import type { TeamId } from '../game/types';
import type { CeremonyPhase } from '../scene/buildTrophyCeremony';

interface TrophyCeremonyOverlayProps {
  teamId: TeamId;
  captainName: string;
  phase: CeremonyPhase;
  muted: boolean;
  onJumpToPhase: (phase: CeremonyPhase) => void;
  onReplay: () => void;
  onToggleMute: () => void;
  onBackToLeague: () => void;
  onNewSeason: () => void;
}

const PHASE_LABELS: Record<CeremonyPhase, { title: string; desc: string }> = {
  walk: {
    title: 'Captain Walks Up',
    desc: 'Captain heads onto the center stage carpet',
  },
  handover: {
    title: 'Trophy Presentation',
    desc: 'Trophy handed to the Captain',
  },
  team: {
    title: 'Team Joins Stage',
    desc: 'Entire squad rushes to celebrate together',
  },
  celebrate: {
    title: 'Champions Celebration',
    desc: 'Trophy lifted in the middle of the stadium',
  },
};

const PHASE_STEPS: Array<{ key: CeremonyPhase; label: string }> = [
  { key: 'walk', label: '1. Walk' },
  { key: 'handover', label: '2. Trophy' },
  { key: 'team', label: '3. Team' },
  { key: 'celebrate', label: '4. Celebrate' },
];

export function TrophyCeremonyOverlay({
  teamId,
  captainName,
  phase,
  muted,
  onJumpToPhase,
  onReplay,
  onToggleMute,
  onBackToLeague,
  onNewSeason,
}: TrophyCeremonyOverlayProps) {
  const team = TEAM_MAP[teamId];
  const [dockOpen, setDockOpen] = useState(true);
  const info = PHASE_LABELS[phase];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
      {/* Top Broadcast Title Banner (No backdrop-blur over WebGL) */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="pointer-events-auto rounded-2xl border border-amber-400/45 bg-[#070d1b]/90 px-4 py-2.5 shadow-2xl">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-amber-400">
            <Trophy className="h-3.5 w-3.5" />
            <span>Champions · Trophy Ceremony</span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h1 className="font-['Barlow_Condensed'] text-2xl sm:text-3xl font-bold tracking-wide text-white leading-none">
              {team.name}
            </h1>
            <span className="text-xs font-semibold text-amber-200">
              Capt. {captainName}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-300">
            <strong className="text-white">{info.title}</strong> — {info.desc}
          </p>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onBackToLeague}
            className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#070d1b]/90 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-white/35"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>League</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-[#070d1b]/90 text-slate-200 hover:border-amber-400/50"
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4 text-amber-300" />}
          </button>
        </div>
      </div>

      {/* Unified Collapsible Bottom Dock */}
      <div className="mx-auto flex w-full max-w-[880px] flex-col items-center">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="pointer-events-auto mb-1.5 flex items-center gap-1 rounded-t-xl border border-b-0 border-white/15 bg-[#070d1b]/92 px-3 py-1 text-[11px] font-semibold text-slate-300 hover:text-white"
        >
          {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          <span>{dockOpen ? 'Hide Controls' : 'Show Controls'}</span>
        </button>

        {dockOpen && (
          <div className="pointer-events-auto flex w-full flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/35 bg-[#070d1b]/92 px-3 py-2.5 shadow-2xl">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {PHASE_STEPS.map((st) => (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => onJumpToPhase(st.key)}
                  className={`whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                    phase === st.key
                      ? 'border-amber-400 bg-amber-500 text-[#0b101b]'
                      : 'border-white/15 bg-white/5 text-slate-200 hover:border-amber-400/50'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onReplay}
                className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-amber-400/50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Replay</span>
              </button>
              <button
                type="button"
                onClick={onNewSeason}
                className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-[#0b101b] hover:bg-amber-400"
              >
                <span>New Season</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
