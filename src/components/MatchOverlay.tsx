import { CloudFog, CloudRain, FastForward, Moon, Pause, Play, SlidersHorizontal, Sun, Trophy, Volume2, VolumeX } from 'lucide-react';
import { useState } from 'react';
import { QUALITY_PRESET_OPTIONS, type QualityPreset } from '../game/quality';
import { TEAM_MAP } from '../game/teams';
import type { LiveMatchPlan, MatchOverBeat, TeamId } from '../game/types';
import type { StadiumWeather } from '../scene/buildStadium';
import type { TimeOfDay } from '../scene/pbrTextures';
import { RefreshLockButton } from './RefreshLockButton';

interface MatchOverlayProps {
  plan: LiveMatchPlan;
  playerTeamId: TeamId;
  currentBeat: MatchOverBeat | null;
  elapsedSeconds: number;
  totalDurationSeconds: number;
  paused: boolean;
  muted: boolean;
  refreshLocked: boolean;
  qualityPreset: QualityPreset;
  timeOfDay: TimeOfDay;
  weather: StadiumWeather;
  finished: boolean;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onToggleRefreshLock: () => void;
  onChangeQuality: (preset: QualityPreset) => void;
  onCycleTimeOfDay: () => void;
  onCycleWeather: () => void;
  onFinishNow: () => void;
  onBackToLeague: () => void;
}

export function MatchOverlay({
  plan,
  playerTeamId,
  currentBeat,
  elapsedSeconds,
  totalDurationSeconds,
  paused,
  muted,
  refreshLocked,
  qualityPreset,
  timeOfDay,
  weather,
  finished,
  onTogglePause,
  onToggleMute,
  onToggleRefreshLock,
  onChangeQuality,
  onCycleTimeOfDay,
  onCycleWeather,
  onFinishNow,
  onBackToLeague,
}: MatchOverlayProps) {
  const [qualityOpen, setQualityOpen] = useState(false);

  const battingTeamId = currentBeat?.battingTeamId ?? plan.firstBattingTeamId;
  const battingTeam = TEAM_MAP[battingTeamId];
  const innings = currentBeat?.innings ?? 1;
  const runs = currentBeat?.totalRuns ?? 0;
  const wickets = currentBeat?.totalWickets ?? 0;
  const overs = currentBeat?.overNumber ?? 0;
  const timeLeft = Math.max(0, Math.ceil(totalDurationSeconds - elapsedSeconds));
  const userWon = plan.winnerTeamId === playerTeamId;

  const rrr =
    innings === 2 && overs < 20
      ? Math.max(0, (plan.target - runs) / Math.max(1, 20 - overs)).toFixed(2)
      : null;

  const eventBanner =
    !finished && currentBeat
      ? currentBeat.headlineEvent === '6'
        ? { text: 'SIX!', sub: 'Crowd erupts in the stands', cls: 'border-amber-400 bg-[#1a1306]/95 text-amber-300' }
        : currentBeat.headlineEvent === '4'
          ? { text: 'FOUR!', sub: 'Racing across the turf', cls: 'border-sky-400 bg-[#071526]/95 text-sky-300' }
          : currentBeat.headlineEvent === 'W'
            ? { text: 'WICKET!', sub: 'Bails fly into the night air', cls: 'border-rose-400 bg-[#1f0a10]/95 text-rose-300' }
            : null
      : null;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5 select-none">
      {/* Top Broadcast Scoreboard */}
      <div className="flex w-full flex-col gap-1.5">
        {/* Pinned Row: Scoreboard (left) & Time Left (right) */}
        <div className="flex w-full items-start justify-between gap-2">
          <div className="pointer-events-auto flex shrink-0 items-center gap-3 rounded-2xl border border-white/15 bg-[#080e1c]/92 px-3.5 py-2 sm:px-4 sm:py-2.5 shadow-2xl whitespace-nowrap">
            <div
              className="h-9 w-1.5 rounded-full shrink-0"
              style={{ backgroundColor: battingTeam.primaryColor }}
            />
            <div>
              <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-amber-300 tabular-nums">
                <span>Round {plan.round}/14</span>
                <span className="text-slate-600">·</span>
                <span>Innings {innings}/2</span>
              </div>
              <div className="flex items-baseline gap-2.5 tabular-nums">
                <span className="font-['Barlow_Condensed'] text-2xl font-bold text-white">
                  {battingTeam.shortName}
                </span>
                <span className="font-['JetBrains_Mono'] text-xl font-bold text-amber-300">
                  {runs}/{wickets}
                </span>
                <span className="font-mono text-xs text-slate-300">({overs}.0/20 ov)</span>
              </div>
              {innings === 2 && (
                <div className="text-[11px] text-slate-300 tabular-nums">
                  Target {plan.target}
                  {rrr ? ` · RRR ${rrr}` : ''}
                </div>
              )}
            </div>
          </div>

          <div className="pointer-events-auto shrink-0 whitespace-nowrap rounded-xl border border-white/12 bg-[#080e1c]/92 px-3 py-2 font-mono text-xs font-bold text-slate-200 tabular-nums">
            {timeLeft}s left
          </div>
        </div>

        {/* Swipeable Action Controls Row */}
        <div className="pointer-events-auto no-scrollbar touch-pan-x overscroll-x-contain flex w-full flex-nowrap items-center justify-start sm:justify-end gap-2 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={onTogglePause}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[#080e1c]/92 text-slate-200 hover:border-white/30"
          >
            {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[#080e1c]/92 text-slate-200 hover:border-white/30"
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <div className="shrink-0">
            <RefreshLockButton locked={refreshLocked} onToggle={onToggleRefreshLock} />
          </div>

          <button
            type="button"
            onClick={onCycleTimeOfDay}
            title="Cycle sky lighting (Night / Golden / Dusk / Sunrise)"
            className="flex h-10 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border border-white/12 bg-[#080e1c]/92 px-2.5 text-xs font-semibold capitalize text-amber-200 hover:border-amber-400/50"
          >
            {timeOfDay === 'night' ? (
              <Moon className="h-3.5 w-3.5 text-sky-300" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-amber-300" />
            )}
            <span>{timeOfDay}</span>
          </button>

          <button
            type="button"
            onClick={onCycleWeather}
            title="Cycle stadium weather (Clear / Rain / Fog)"
            className="flex h-10 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border border-white/12 bg-[#080e1c]/92 px-2.5 text-xs font-semibold capitalize text-slate-200 hover:border-sky-400/50"
          >
            {weather === 'rain' ? (
              <CloudRain className="h-3.5 w-3.5 text-sky-300" />
            ) : weather === 'fog' ? (
              <CloudFog className="h-3.5 w-3.5 text-slate-300" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-emerald-300" />
            )}
            <span>{weather}</span>
          </button>

          <button
            type="button"
            onClick={() => setQualityOpen((v) => !v)}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-[#080e1c]/92 text-slate-200 transition-colors ${
              qualityOpen ? 'border-amber-400/60 text-amber-200' : 'border-white/12 hover:border-white/30'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>

          {!finished && (
            <button
              type="button"
              onClick={onFinishNow}
              className="flex h-10 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
            >
              <FastForward className="h-3.5 w-3.5" />
              <span>Finish</span>
            </button>
          )}
        </div>
      </div>

      {/* Quality Popover (fixed outside scrollable banner so it never clips) */}
      {qualityOpen && (
        <div className="pointer-events-auto fixed right-3 top-32 z-50 w-36 rounded-xl border border-white/15 bg-[#0a1020]/98 p-1.5 shadow-2xl">
          {QUALITY_PRESET_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                onChangeQuality(opt.id);
                setQualityOpen(false);
              }}
              className={`w-full rounded-lg px-2.5 py-1.5 text-left text-xs font-medium ${
                qualityPreset === opt.id
                  ? 'bg-amber-500/20 text-amber-200'
                  : 'text-slate-300 hover:bg-white/5'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {/* Center Event Flash OR Post-Match Result Card */}
      <div className="flex flex-col items-center justify-center">
        {finished ? (
          <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-amber-400/45 bg-[#090f1d]/96 p-6 text-center shadow-2xl">
            <div className="flex justify-center">
              <Trophy className={`h-10 w-10 ${userWon ? 'text-emerald-400' : 'text-rose-400'}`} />
            </div>
            <h2 className="mt-2 font-['Barlow_Condensed'] text-4xl font-bold text-white">
              {userWon ? 'VICTORY · +2 PTS' : 'DEFEAT · 0 PTS'}
            </h2>
            <p className="mt-1 text-sm font-medium text-amber-300">{plan.marginText}</p>

            <div className="mt-4 grid grid-cols-2 gap-3 text-sm tabular-nums">
              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <div className="text-xs font-bold text-slate-400">
                  {TEAM_MAP[plan.firstInnings.battingTeamId].shortName}
                </div>
                <div className="font-['JetBrains_Mono'] text-lg font-bold text-white">
                  {plan.firstInnings.runs}/{plan.firstInnings.wickets}
                </div>
                <div className="text-[11px] text-slate-400">
                  {plan.firstInnings.overs} ov · {plan.firstInnings.fours}×4 · {plan.firstInnings.sixes}×6
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <div className="text-xs font-bold text-slate-400">
                  {TEAM_MAP[plan.secondInnings.battingTeamId].shortName}
                </div>
                <div className="font-['JetBrains_Mono'] text-lg font-bold text-white">
                  {plan.secondInnings.runs}/{plan.secondInnings.wickets}
                </div>
                <div className="text-[11px] text-slate-400">
                  {plan.secondInnings.overs} ov · {plan.secondInnings.fours}×4 · {plan.secondInnings.sixes}×6
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onBackToLeague}
              className="mt-5 w-full rounded-xl bg-amber-500 px-5 py-3 text-sm font-bold text-[#0b101b] hover:bg-amber-400 transition-colors"
            >
              Back to League Table
            </button>
          </div>
        ) : eventBanner ? (
          <div className={`rounded-2xl border-2 px-7 py-3 text-center shadow-2xl ${eventBanner.cls}`}>
            <div className="font-['Barlow_Condensed'] text-5xl font-extrabold tracking-wider">
              {eventBanner.text}
            </div>
            <div className="text-xs font-semibold text-slate-200">{eventBanner.sub}</div>
          </div>
        ) : null}
      </div>

      {/* Bottom Live Commentary Bar */}
      <div className="flex justify-center">
        {currentBeat && !finished && (
          <div className="rounded-xl border border-white/12 bg-[#080e1c]/90 px-4 py-2 text-xs sm:text-sm font-medium text-slate-100 shadow-lg">
            {currentBeat.commentary}
          </div>
        )}
      </div>
    </div>
  );
}
