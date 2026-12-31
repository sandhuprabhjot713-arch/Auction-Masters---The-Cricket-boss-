import {
  ArrowLeft,
  CheckCircle2,
  FastForward,
  Lock,
  Play,
  RotateCcw,
  Shield,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import stadiumHero from '../assets/images/stadium_night_hero_1798541111754.jpg';
import {
  findPlayerKnockoutMatch,
  getPlayerTournamentStatus,
  MATCHES_PER_TEAM,
  OVERS_PER_INNINGS,
  QUALIFY_TOP_N,
} from '../game/leagueEngine';
import { TEAM_MAP } from '../game/teams';
import type {
  KnockoutBracket,
  KnockoutMatch,
  LeagueFixture,
  LeagueStanding,
  TeamId,
  TournamentStage,
} from '../game/types';

interface LeagueScreenProps {
  playerTeamId: TeamId;
  fixtures: LeagueFixture[];
  standings: LeagueStanding[];
  bracket: KnockoutBracket | null;
  playingXiCount: number;
  playingXiTarget: number;
  playingXiMode: 'auto' | 'manual';
  captainName?: string | null;
  viceCaptainName?: string | null;
  onOpenPlayingXI: () => void;
  onPlayNextMatch: () => void;
  onPlayKnockoutMatch: (match: KnockoutMatch) => void;
  onSimulateKnockoutRound: () => void;
  onSimulateRemaining: () => void;
  onStartTrophyCeremony: () => void;
  onBackToAuction: () => void;
  onNewGame: () => void;
}

const STAGE_STEPS: Array<{ key: TournamentStage; label: string }> = [
  { key: 'league', label: 'League' },
  { key: 'playoffs1', label: 'Q1 & Eliminator' },
  { key: 'qualifier2', label: 'Qualifier 2' },
  { key: 'final', label: 'PTL Final' },
  { key: 'complete', label: 'Champion' },
];

const STATUS_TONE_CLASS: Record<'gold' | 'emerald' | 'sky' | 'rose' | 'slate', string> = {
  gold: 'border-amber-400/60 bg-amber-500/20 text-amber-200',
  emerald: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
  sky: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
  rose: 'border-rose-400/45 bg-rose-500/15 text-rose-200',
  slate: 'border-white/15 bg-white/10 text-slate-300',
};

function stageDisplayName(stage: KnockoutMatch['stage']): string {
  if (stage === 'qualifier1') return 'Qualifier 1';
  if (stage === 'eliminator') return 'Eliminator';
  if (stage === 'qualifier2') return 'Qualifier 2';
  return 'PTL Final';
}

function BracketMatchCard({
  match,
  playerTeamId,
  note,
}: {
  match: KnockoutMatch;
  playerTeamId: TeamId;
  note?: string;
}) {
  const isMine =
    match.homeTeamId === playerTeamId || match.awayTeamId === playerTeamId;
  const home = match.homeTeamId ? TEAM_MAP[match.homeTeamId] : null;
  const away = match.awayTeamId ? TEAM_MAP[match.awayTeamId] : null;

  const homeInn =
    match.firstInnings && match.homeTeamId === match.firstInnings.battingTeamId
      ? match.firstInnings
      : match.secondInnings && match.homeTeamId === match.secondInnings.battingTeamId
        ? match.secondInnings
        : null;
  const awayInn =
    match.firstInnings && match.awayTeamId === match.firstInnings.battingTeamId
      ? match.firstInnings
      : match.secondInnings && match.awayTeamId === match.secondInnings.battingTeamId
        ? match.secondInnings
        : null;

  return (
    <div
      className={`rounded-xl border p-2.5 text-xs ${
        isMine
          ? 'border-amber-400/65 bg-amber-500/10'
          : 'border-white/10 bg-[#0d162a]'
      }`}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
        <span>{match.label}</span>
        {match.played ? (
          <span className="text-emerald-300">Final</span>
        ) : match.homeTeamId && match.awayTeamId ? (
          <span className="text-amber-300">Upcoming</span>
        ) : (
          <span className="text-slate-500">TBD</span>
        )}
      </div>

      <div className="flex flex-col gap-1">
        {/* Home Team */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            {home ? (
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: home.primaryColor }}
              />
            ) : (
              <span className="h-2.5 w-2.5 rounded-full bg-white/15 shrink-0" />
            )}
            <span
              className={`truncate font-bold ${
                match.winnerTeamId && match.winnerTeamId === match.homeTeamId
                  ? 'text-emerald-300'
                  : match.loserTeamId && match.loserTeamId === match.homeTeamId
                    ? 'text-slate-500 line-through'
                    : home
                      ? 'text-white'
                      : 'text-slate-500'
              }`}
            >
              {home ? `${match.homeSeed ? `#${match.homeSeed} ` : ''}${home.shortName}` : 'TBD'}
            </span>
          </div>
          {homeInn && (
            <span className="font-mono text-[11px] text-slate-300 tabular-nums">
              {homeInn.runs}/{homeInn.wickets}
            </span>
          )}
        </div>

        {/* Away Team */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            {away ? (
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: away.primaryColor }}
              />
            ) : (
              <span className="h-2.5 w-2.5 rounded-full bg-white/15 shrink-0" />
            )}
            <span
              className={`truncate font-bold ${
                match.winnerTeamId && match.winnerTeamId === match.awayTeamId
                  ? 'text-emerald-300'
                  : match.loserTeamId && match.loserTeamId === match.awayTeamId
                    ? 'text-slate-500 line-through'
                    : away
                      ? 'text-white'
                      : 'text-slate-500'
              }`}
            >
              {away ? `${match.awaySeed ? `#${match.awaySeed} ` : ''}${away.shortName}` : 'TBD'}
            </span>
          </div>
          {awayInn && (
            <span className="font-mono text-[11px] text-slate-300 tabular-nums">
              {awayInn.runs}/{awayInn.wickets}
            </span>
          )}
        </div>
      </div>

      {match.played && match.marginText ? (
        <div className="mt-1.5 border-t border-white/8 pt-1 text-[10px] text-amber-200 truncate">
          {match.marginText}
        </div>
      ) : note ? (
        <div className="mt-1.5 border-t border-white/8 pt-1 text-[10px] text-slate-400 truncate">
          {note}
        </div>
      ) : null}
    </div>
  );
}

export function LeagueScreen({
  playerTeamId,
  fixtures,
  standings,
  bracket,
  playingXiCount,
  playingXiTarget,
  playingXiMode,
  captainName = null,
  viceCaptainName = null,
  onOpenPlayingXI,
  onPlayNextMatch,
  onPlayKnockoutMatch,
  onSimulateKnockoutRound,
  onSimulateRemaining,
  onStartTrophyCeremony,
  onBackToAuction,
  onNewGame,
}: LeagueScreenProps) {
  const myTeam = TEAM_MAP[playerTeamId];

  const myMatches = fixtures
    .filter((f) => f.homeTeamId === playerTeamId || f.awayTeamId === playerTeamId)
    .sort((a, b) => a.round - b.round);

  const nextMatch = myMatches.find((f) => !f.played) ?? null;
  const completedMatches = myMatches.filter((f) => f.played);
  const myRank = standings.findIndex((s) => s.teamId === playerTeamId) + 1;
  const myStanding = standings.find((s) => s.teamId === playerTeamId);
  const leagueComplete = nextMatch === null;
  const inTop4 = myRank > 0 && myRank <= QUALIFY_TOP_N;
  const fourthPlacePoints = standings[QUALIFY_TOP_N - 1]?.points ?? 0;

  const activeStage: TournamentStage =
    leagueComplete && bracket ? bracket.stage : 'league';
  const activeStageIdx = STAGE_STEPS.findIndex((s) => s.key === activeStage);

  const statusInfo = getPlayerTournamentStatus(
    playerTeamId,
    standings,
    leagueComplete,
    bracket,
  );
  const isChampion = statusInfo.status === 'PTL Champion';
  const myKnockoutMatch = findPlayerKnockoutMatch(bracket, playerTeamId);
  const hasKoRemaining = bracket !== null && bracket.stage !== 'complete';
  const waitingForQ2 =
    bracket !== null &&
    bracket.stage === 'qualifier2' &&
    bracket.qualifier1.winnerTeamId === playerTeamId;

  const nextOpponentId = nextMatch
    ? nextMatch.homeTeamId === playerTeamId
      ? nextMatch.awayTeamId
      : nextMatch.homeTeamId
    : null;
  const nextOpponent = nextOpponentId ? TEAM_MAP[nextOpponentId] : null;

  const koOpponentId = myKnockoutMatch
    ? myKnockoutMatch.homeTeamId === playerTeamId
      ? myKnockoutMatch.awayTeamId
      : myKnockoutMatch.homeTeamId
    : null;
  const koOpponent = koOpponentId ? TEAM_MAP[koOpponentId] : null;

  const totalLeagueMatches = fixtures.length;
  const playedLeagueMatches = fixtures.filter((f) => f.played).length;

  return (
    <div className="min-h-screen w-full bg-[#060b16] text-slate-100">
      {/* Night Floodlit Stadium Banner */}
      <header className="relative w-full border-b border-white/10 overflow-hidden">
        <img
          src={stadiumHero}
          alt="Cricket Stadium at Night"
          className="absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div className="relative z-10 max-w-[1200px] mx-auto px-5 py-5 flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-[#060b16]/92 via-[#060b16]/75 to-[#060b16]/90">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-amber-400">
                <Trophy className="h-4 w-4" />
                <span>
                  10 Teams · {MATCHES_PER_TEAM} Matches · Top {QUALIFY_TOP_N} to PTL Playoffs
                </span>
              </div>
              <span
                className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold ${STATUS_TONE_CLASS[statusInfo.tone]}`}
              >
                Status: {statusInfo.label}
              </span>
            </div>
            <h1 className="mt-1 font-['Barlow_Condensed'] text-3xl sm:text-4xl font-bold tracking-wide text-white">
              {myTeam.name}
            </h1>
            <p className="mt-0.5 text-sm text-slate-300 tabular-nums">
              {myStanding?.played ?? 0}/{MATCHES_PER_TEAM} played · {myStanding?.points ?? 0} pts ·
              NRR{' '}
              {(myStanding?.nrr ?? 0) >= 0
                ? `+${(myStanding?.nrr ?? 0).toFixed(3)}`
                : (myStanding?.nrr ?? 0).toFixed(3)}{' '}
              · League {playedLeagueMatches}/{totalLeagueMatches}
            </p>
            {(captainName || viceCaptainName) && (
              <p className="mt-0.5 text-xs text-amber-200/90">
                {captainName ? `C: ${captainName}` : ''}
                {captainName && viceCaptainName ? ' · ' : ''}
                {viceCaptainName ? `VC: ${viceCaptainName}` : ''}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenPlayingXI}
              className="flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/25 tabular-nums"
            >
              <Users className="h-3.5 w-3.5" />
              <span>
                Playing XI ({playingXiCount}/{playingXiTarget} ·{' '}
                {playingXiMode === 'auto' ? 'Auto' : 'Manual'})
              </span>
            </button>
            <button
              type="button"
              onClick={onBackToAuction}
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#0c1426]/90 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-white/30"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Auction Hall</span>
            </button>
            <button
              type="button"
              onClick={onNewGame}
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#0c1426]/90 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-amber-400/50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>New Game</span>
            </button>
          </div>
        </div>
      </header>

      {/* Live Tournament Stage Status Bar */}
      <div className="border-b border-white/10 bg-[#091122]">
        <div className="max-w-[1200px] mx-auto px-5 py-3 overflow-x-auto no-scrollbar">
          <div className="flex min-w-[620px] items-center justify-between gap-2">
            {STAGE_STEPS.map((step, idx) => {
              const isCurrent = step.key === activeStage;
              const isDone = activeStage === 'complete' || idx < activeStageIdx;

              return (
                <div key={step.key} className="flex flex-1 items-center gap-2">
                  <div
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold whitespace-nowrap ${
                      isCurrent
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : isDone
                          ? 'border-emerald-400/40 bg-emerald-500/12 text-emerald-300'
                          : 'border-white/10 bg-white/[0.03] text-slate-400'
                    }`}
                  >
                    {isDone ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    ) : isCurrent ? (
                      <Shield className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <Lock className="h-3.5 w-3.5 shrink-0 opacity-60" />
                    )}
                    <span>{step.label}</span>
                  </div>
                  {idx < STAGE_STEPS.length - 1 && (
                    <span className="text-slate-600 text-xs font-bold">›</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <main className="max-w-[1200px] mx-auto px-5 py-6 flex flex-col gap-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Active Match / Playoff Status Card & Match History */}
          <section className="lg:col-span-5 flex flex-col gap-5">
            {!leagueComplete && nextMatch ? (
              <div className="rounded-2xl border border-amber-400/35 bg-[#0c1426] p-5 shadow-xl">
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-amber-300 tabular-nums">
                  <span>
                    League · Round {nextMatch.round}/{MATCHES_PER_TEAM}
                  </span>
                  <span>{OVERS_PER_INNINGS} Overs · 1 min</span>
                </div>

                <div className="mt-4 flex items-center justify-between gap-3">
                  <div className="flex-1 rounded-xl border border-white/10 bg-white/5 p-3 text-center">
                    <div
                      className="mx-auto h-2 w-12 rounded-full"
                      style={{ backgroundColor: myTeam.primaryColor }}
                    />
                    <div className="mt-2 font-['Barlow_Condensed'] text-2xl font-bold text-white">
                      {myTeam.shortName}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {myTeam.city}
                    </div>
                  </div>

                  <div className="font-['Barlow_Condensed'] text-xl font-bold text-slate-500">
                    VS
                  </div>

                  <div className="flex-1 rounded-xl border border-white/10 bg-white/5 p-3 text-center">
                    <div
                      className="mx-auto h-2 w-12 rounded-full"
                      style={{ backgroundColor: nextOpponent?.primaryColor ?? '#64748b' }}
                    />
                    <div className="mt-2 font-['Barlow_Condensed'] text-2xl font-bold text-white">
                      {nextOpponent?.shortName}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {nextOpponent?.city}
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={onPlayNextMatch}
                    className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-sm font-bold text-[#0b101b] hover:bg-amber-400 transition-colors"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Play 1-Min Match</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenPlayingXI}
                    title="Edit Automatic or Manual Playing XI"
                    className="flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/12 px-3 py-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
                  >
                    <Users className="h-4 w-4" />
                    <span>XI</span>
                  </button>
                  <button
                    type="button"
                    onClick={onSimulateRemaining}
                    title="Simulate remaining league matches"
                    className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-3 text-xs font-semibold text-slate-200 hover:bg-white/10"
                  >
                    <FastForward className="h-4 w-4" />
                    <span>Sim Rest</span>
                  </button>
                </div>
              </div>
            ) : myKnockoutMatch && koOpponent ? (
              /* Active Live Playoff Match Card (Q1 / Eliminator / Q2 / PTL Final) */
              <div className="rounded-2xl border border-amber-400/60 bg-[#0d172c] p-5 shadow-2xl">
                <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-amber-300">
                  <span>PTL Playoffs · {stageDisplayName(myKnockoutMatch.stage)}</span>
                  <span>{OVERS_PER_INNINGS} Overs · 1 min</span>
                </div>

                <div className="mt-4 flex items-center justify-between gap-3">
                  <div className="flex-1 rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-center">
                    <div
                      className="mx-auto h-2 w-12 rounded-full"
                      style={{ backgroundColor: myTeam.primaryColor }}
                    />
                    <div className="mt-2 font-['Barlow_Condensed'] text-2xl font-bold text-white">
                      {myTeam.shortName}
                    </div>
                    <div className="text-[11px] text-amber-200">
                      {myKnockoutMatch.stage === 'qualifier1'
                        ? 'Win → Final · Loss → Q2'
                        : myKnockoutMatch.stage === 'final'
                          ? 'Win the PTL Trophy'
                          : 'Win to advance'}
                    </div>
                  </div>

                  <div className="font-['Barlow_Condensed'] text-xl font-bold text-amber-400">
                    VS
                  </div>

                  <div className="flex-1 rounded-xl border border-white/15 bg-white/5 p-3 text-center">
                    <div
                      className="mx-auto h-2 w-12 rounded-full"
                      style={{ backgroundColor: koOpponent.primaryColor }}
                    />
                    <div className="mt-2 font-['Barlow_Condensed'] text-2xl font-bold text-white">
                      {koOpponent.shortName}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {koOpponent.city}
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => onPlayKnockoutMatch(myKnockoutMatch)}
                    className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-sm font-bold text-[#0b101b] hover:bg-amber-400"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Play {stageDisplayName(myKnockoutMatch.stage)}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenPlayingXI}
                    className="flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/12 px-3 py-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
                  >
                    <Users className="h-4 w-4" />
                    <span>XI</span>
                  </button>
                  <button
                    type="button"
                    onClick={onSimulateKnockoutRound}
                    className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-3 text-xs font-semibold text-slate-200 hover:bg-white/10"
                  >
                    <FastForward className="h-4 w-4" />
                    <span>Sim Round</span>
                  </button>
                </div>
              </div>
            ) : waitingForQ2 ? (
              /* Won Qualifier 1 — Waiting for Qualifier 2 to decide Final opponent */
              <div className="rounded-2xl border border-emerald-400/50 bg-emerald-950/35 p-6 shadow-xl">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-7 w-7 text-emerald-400" />
                  <h2 className="font-['Barlow_Condensed'] text-3xl font-bold text-white">
                    Through to PTL Final!
                  </h2>
                </div>
                <p className="mt-2 text-sm text-emerald-100">
                  You won Qualifier 1 and booked a direct spot in the PTL Final. Simulate
                  Qualifier 2 to find your Final opponent.
                </p>
                <div className="mt-5 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={onSimulateKnockoutRound}
                    className="flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-[#0b101b] hover:bg-amber-400"
                  >
                    <FastForward className="h-4 w-4" />
                    <span>Sim Qualifier 2</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenPlayingXI}
                    className="flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/15"
                  >
                    <Users className="h-4 w-4" />
                    <span>Edit XI</span>
                  </button>
                </div>
              </div>
            ) : isChampion ? (
              /* Earned PTL Champion Card — Trophy Ceremony Unlocked ONLY Here */
              <div className="rounded-2xl border border-amber-400/70 bg-amber-500/15 p-6 shadow-2xl">
                <div className="flex items-center gap-2.5">
                  <Trophy className="h-8 w-8 text-amber-300" />
                  <h2 className="font-['Barlow_Condensed'] text-3xl font-bold text-white">
                    PTL CHAMPIONS!
                  </h2>
                </div>
                <p className="mt-2 text-sm text-amber-100">
                  {bracket?.finalMatch?.marginText
                    ? `${bracket.finalMatch.marginText}. ${myTeam.name} lifted the PTL Trophy!`
                    : `${myTeam.name} won the PTL Final and lifted the trophy!`}
                </p>
                <div className="mt-5 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={onStartTrophyCeremony}
                    className="flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-[#0b101b] hover:bg-amber-400"
                  >
                    <Trophy className="h-4 w-4" />
                    <span>Watch Trophy Ceremony</span>
                  </button>
                  <button
                    type="button"
                    onClick={onNewGame}
                    className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/15"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>New Season</span>
                  </button>
                </div>
              </div>
            ) : (
              /* Eliminated / Runner-Up Card */
              <div className="rounded-2xl border border-rose-400/40 bg-rose-950/35 p-6">
                <div className="flex items-center gap-2.5">
                  <XCircle className="h-7 w-7 text-rose-400" />
                  <h2 className="font-['Barlow_Condensed'] text-3xl font-bold text-white">
                    {statusInfo.status}
                  </h2>
                </div>
                <p className="mt-2 text-sm text-slate-200 tabular-nums">
                  {bracket && bracket.championTeamId
                    ? `PTL Champion: ${TEAM_MAP[bracket.championTeamId].name}. You finished #${myRank || '—'} with ${myStanding?.points ?? 0} pts.`
                    : statusInfo.status === 'Eliminated'
                      ? `You finished league #${myRank || '—'} with ${myStanding?.points ?? 0} pts (Top ${QUALIFY_TOP_N} advance to PTL Playoffs).`
                      : `${statusInfo.label}. Simulate the rest of the Playoffs to crown the champion.`}
                </p>
                <div className="mt-5 flex flex-wrap gap-2.5">
                  {hasKoRemaining && (
                    <button
                      type="button"
                      onClick={onSimulateKnockoutRound}
                      className="flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-[#0b101b] hover:bg-amber-400"
                    >
                      <FastForward className="h-4 w-4" />
                      <span>Sim Playoff Round</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onNewGame}
                    className={`flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold ${
                      hasKoRemaining
                        ? 'border border-white/20 bg-white/10 text-white hover:bg-white/15'
                        : 'bg-amber-500 text-[#0b101b] hover:bg-amber-400'
                    }`}
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Start New Season</span>
                  </button>
                </div>
              </div>
            )}

            {/* My Team's Match History */}
            <div className="rounded-2xl border border-white/10 bg-[#0b1222] p-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-['Barlow_Condensed'] text-xl font-bold tracking-wide text-white">
                  {myTeam.shortName} League Results
                </h2>
                <span className="text-xs text-slate-400 tabular-nums">
                  {completedMatches.length}/{MATCHES_PER_TEAM}
                </span>
              </div>

              {completedMatches.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  No matches played yet. Start your first 1-minute stadium match above.
                </p>
              ) : (
                <div className="flex flex-col gap-2 max-h-[320px] overflow-y-auto pr-1">
                  {[...completedMatches].reverse().map((m) => {
                    const oppId = m.homeTeamId === playerTeamId ? m.awayTeamId : m.homeTeamId;
                    const won = m.winnerTeamId === playerTeamId;
                    return (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-white/5 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 font-semibold text-white">
                            <span className="text-slate-400 tabular-nums">R{m.round}</span>
                            <span>vs {TEAM_MAP[oppId].shortName}</span>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {m.firstInnings && m.secondInnings
                              ? `${TEAM_MAP[m.firstInnings.battingTeamId].shortName} ${m.firstInnings.runs}/${m.firstInnings.wickets} · ${TEAM_MAP[m.secondInnings.battingTeamId].shortName} ${m.secondInnings.runs}/${m.secondInnings.wickets}`
                              : m.marginText}
                          </div>
                        </div>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-bold shrink-0 ${
                            won
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {won ? 'WIN +2' : 'LOSS'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Right Column: Official 10-Team PTL Points Table */}
          <section className="lg:col-span-7">
            <div className="rounded-2xl border border-white/10 bg-[#0b1222] overflow-hidden shadow-xl">
              <div className="px-5 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-['Barlow_Condensed'] text-2xl font-bold tracking-wide text-white">
                    Points Table
                  </h2>
                  <p className="text-xs text-slate-400">
                    Win = 2 pts · Top {QUALIFY_TOP_N} qualify for Playoffs · NRR tiebreaker
                  </p>
                </div>
                <div
                  className={`rounded-lg border px-2.5 py-1 text-xs font-bold tabular-nums ${
                    inTop4
                      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-amber-400/35 bg-amber-500/12 text-amber-200'
                  }`}
                >
                  {inTop4
                    ? `Top ${QUALIFY_TOP_N} (#${myRank} · ${myStanding?.points ?? 0} pts)`
                    : `#${myRank || '—'} · 4th has ${fourthPlacePoints} pts`}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm tabular-nums">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      <th className="py-2.5 pl-4 pr-2">#</th>
                      <th className="py-2.5 px-2">Team</th>
                      <th className="py-2.5 px-2 text-center">P</th>
                      <th className="py-2.5 px-2 text-center">W</th>
                      <th className="py-2.5 px-2 text-center">L</th>
                      <th className="py-2.5 px-2 text-right">NRR</th>
                      <th className="py-2.5 px-2 text-right font-bold text-white">Pts</th>
                      <th className="py-2.5 pl-2 pr-4 text-right">Zone</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6">
                    {standings.map((row, idx) => {
                      const team = TEAM_MAP[row.teamId];
                      const isMine = row.teamId === playerTeamId;
                      const isPlayoffCut = idx === QUALIFY_TOP_N - 1;
                      const inZone = row.played > 0 && idx < QUALIFY_TOP_N;
                      const maxPossible = row.points + (MATCHES_PER_TEAM - row.played) * 2;
                      const mathematicallyOut =
                        leagueComplete
                          ? idx >= QUALIFY_TOP_N
                          : row.played > 0 && maxPossible < fourthPlacePoints;

                      return (
                        <tr
                          key={row.teamId}
                          className={`${
                            isMine ? 'bg-amber-500/12' : 'hover:bg-white/[0.03]'
                          } ${isPlayoffCut ? 'border-b-2 border-dashed border-emerald-400/50' : ''}`}
                        >
                          <td className="py-2.5 pl-4 pr-2 text-slate-400 font-semibold">
                            <span className="inline-flex items-center gap-1.5">
                              {idx + 1}
                              {row.qualified && (
                                <span
                                  title={
                                    leagueComplete
                                      ? 'Qualified for PTL Playoffs'
                                      : 'Currently in Top 4 Playoff Spot'
                                  }
                                  className="rounded bg-emerald-500/20 px-1 py-px text-[10px] font-bold text-emerald-300"
                                >
                                  Q
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="py-2.5 px-2">
                            <div className="flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: team.primaryColor }}
                              />
                              <span className={`font-bold ${isMine ? 'text-amber-300' : 'text-white'}`}>
                                {team.shortName}
                              </span>
                              <span className="hidden sm:inline text-xs text-slate-400 truncate">
                                {team.name}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-center text-slate-300">{row.played}</td>
                          <td className="py-2.5 px-2 text-center text-emerald-300">{row.won}</td>
                          <td className="py-2.5 px-2 text-center text-slate-400">{row.lost}</td>
                          <td className="py-2.5 px-2 text-right font-mono text-xs text-slate-300">
                            {row.nrr >= 0 ? `+${row.nrr.toFixed(3)}` : row.nrr.toFixed(3)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono font-bold text-white">
                            {row.points}
                          </td>
                          <td className="py-2.5 pl-2 pr-4 text-right text-[11px] font-semibold whitespace-nowrap">
                            {inZone ? (
                              <span className="text-emerald-400">
                                {idx < 2 ? 'Q1 Spot' : 'Elim Spot'}
                              </span>
                            ) : mathematicallyOut ? (
                              <span className="text-rose-400">Out</span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="border-t border-white/8 bg-[#091122] px-5 py-2 text-[11px] text-slate-400">
                Dashed line marks the Top {QUALIFY_TOP_N} PTL Playoff cutoff: #1 vs #2 play
                Qualifier 1, #3 vs #4 play the Eliminator.
              </div>
            </div>
          </section>
        </div>

        {/* Left-to-Right Premier T20 Page Playoff Bracket */}
        {leagueComplete && bracket && (
          <section className="rounded-2xl border border-amber-400/25 bg-[#091122] p-5 shadow-xl">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-['Barlow_Condensed'] text-2xl font-bold uppercase tracking-wide text-white">
                  PTL Playoffs Bracket
                </h2>
                <p className="text-xs text-slate-400">
                  Top {QUALIFY_TOP_N} teams · Qualifier 1 &amp; Eliminator → Qualifier 2 → PTL Final
                  {bracket.championTeamId
                    ? ` · Champion: ${TEAM_MAP[bracket.championTeamId].name}`
                    : ''}
                </p>
              </div>
              {hasKoRemaining && (
                <button
                  type="button"
                  onClick={onSimulateKnockoutRound}
                  className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-amber-400/50"
                >
                  <FastForward className="h-3.5 w-3.5" />
                  <span>Sim Current Round</span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto pb-1">
              <div className="grid min-w-[700px] grid-cols-3 gap-4">
                {/* Column 1: Qualifier 1 & Eliminator */}
                <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#0b1426] p-3">
                  <div className="border-b border-white/10 pb-2 text-xs font-bold uppercase tracking-wider text-sky-300">
                    Q1 &amp; Eliminator
                  </div>
                  <BracketMatchCard
                    match={bracket.qualifier1}
                    playerTeamId={playerTeamId}
                    note="Winner → PTL Final · Loser → Q2"
                  />
                  <BracketMatchCard
                    match={bracket.eliminator}
                    playerTeamId={playerTeamId}
                    note="Winner → Q2 · Loser → Eliminated"
                  />
                </div>

                {/* Column 2: Qualifier 2 */}
                <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#0b1426] p-3">
                  <div className="border-b border-white/10 pb-2 text-xs font-bold uppercase tracking-wider text-violet-300">
                    Qualifier 2
                  </div>
                  {bracket.qualifier2 ? (
                    <BracketMatchCard
                      match={bracket.qualifier2}
                      playerTeamId={playerTeamId}
                      note="Loser Q1 vs Winner Eliminator"
                    />
                  ) : (
                    <div className="py-6 text-center text-xs text-slate-500">
                      Waiting for Q1 &amp; Eliminator
                    </div>
                  )}
                  <div className="mt-auto rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2 text-[11px] text-slate-400">
                    Loser of Qualifier 1 gets a second chance against the Eliminator winner.
                  </div>
                </div>

                {/* Column 3: PTL Final */}
                <div className="flex flex-col gap-3 rounded-2xl border border-amber-400/35 bg-amber-500/[0.06] p-3">
                  <div className="border-b border-amber-400/25 pb-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                    PTL Final
                  </div>
                  {bracket.finalMatch ? (
                    <BracketMatchCard
                      match={bracket.finalMatch}
                      playerTeamId={playerTeamId}
                      note="Winner Q1 vs Winner Q2"
                    />
                  ) : (
                    <div className="py-6 text-center text-xs text-amber-200">
                      Waiting for Qualifiers
                    </div>
                  )}
                  {bracket.championTeamId && (
                    <div className="mt-auto rounded-xl border border-amber-400/50 bg-amber-500/20 px-3 py-2.5 text-center">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                        PTL Champion
                      </div>
                      <div className="font-['Barlow_Condensed'] text-2xl font-bold text-white">
                        {TEAM_MAP[bracket.championTeamId].name}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
