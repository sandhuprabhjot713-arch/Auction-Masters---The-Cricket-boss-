import { useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  FastForward,
  Flame,
  Gavel,
  LogOut,
  MessageSquareQuote,
  Mic,
  MicOff,
  Play,
  SkipForward,
  SlidersHorizontal,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import {
  canTeamBid,
  formatPrice,
  formatPriceShort,
  getJumpBidAmount,
  getNextBidAmount,
} from '../game/auctionEngine';
import type { CaptionPayload } from '../game/hindiHost';
import { QUALITY_PRESET_OPTIONS, type QualityPreset } from '../game/quality';
import { SLEDGE_LINES } from '../game/sledging';
import { STARTING_PURSE_LAKHS, TEAM_MAP, TEAMS } from '../game/teams';
import { RefreshLockButton } from './RefreshLockButton';
import type {
  AuctionLotState,
  CameraPreset,
  SledgeEvent,
  SoldRecord,
  TeamId,
  TeamState,
} from '../game/types';

interface AuctionHUDProps {
  playerTeamId: TeamId;
  teams: Record<TeamId, TeamState>;
  lot: AuctionLotState;
  totalPlayers: number;
  totalSets: number;
  soldRecords: SoldRecord[];
  cameraPreset: CameraPreset;
  qualityPreset: QualityPreset;
  muted: boolean;
  hostEnabled: boolean;
  refreshLocked: boolean;
  hostCaption: CaptionPayload | null;
  activeSledge: SledgeEvent | null;
  roomLabel?: string;
  canControlFlow?: boolean;
  onBid: (amountLakhs: number) => void;
  onPass: () => void;
  onSkipPlayer: () => void;
  onSledge: (toTeamId: TeamId, lineId: string) => void;
  onChangeCamera: (preset: CameraPreset) => void;
  onChangeQuality: (preset: QualityPreset) => void;
  onToggleHost: () => void;
  onToggleMute: () => void;
  onToggleRefreshLock: () => void;
  onStartLeague: () => void;
  onExitToSelect: () => void;
}

const CAMERA_PRESETS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'hall', label: 'Hall' },
  { id: 'stage', label: 'Sheru' },
  { id: 'myTable', label: 'Table' },
  { id: 'overhead', label: 'Top' },
];

export function AuctionHUD({
  playerTeamId,
  teams,
  lot,
  totalPlayers,
  totalSets,
  soldRecords,
  cameraPreset,
  qualityPreset,
  muted,
  hostEnabled,
  refreshLocked,
  hostCaption,
  activeSledge,
  roomLabel,
  canControlFlow = true,
  onBid,
  onPass,
  onSkipPlayer,
  onSledge,
  onChangeCamera,
  onChangeQuality,
  onToggleHost,
  onToggleMute,
  onToggleRefreshLock,
  onStartLeague,
  onExitToSelect,
}: AuctionHUDProps) {
  const rivalTeams = TEAMS.filter((t) => t.id !== playerTeamId);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [sledgeOpen, setSledgeOpen] = useState(false);
  const [sledgeTarget, setSledgeTarget] = useState<TeamId>(rivalTeams[0]?.id ?? 'CSK');
  const [qualityOpen, setQualityOpen] = useState(false);
  const [squadOpen, setSquadOpen] = useState(false);
  const [allPursesOpen, setAllPursesOpen] = useState(false);
  const [expandedTeamId, setExpandedTeamId] = useState<TeamId | null>(null);

  const myState = teams[playerTeamId];
  const myTeam = TEAM_MAP[playerTeamId];
  const leadingTeam = lot.leadingTeamId ? TEAM_MAP[lot.leadingTeamId] : null;
  const isUserLeading = lot.leadingTeamId === playerTeamId;
  const isBiddingOpen =
    lot.stage === 'bidding' || lot.stage === 'goingOnce' || lot.stage === 'goingTwice';

  const nextBid = getNextBidAmount(
    lot.currentBidLakhs,
    lot.leadingTeamId,
    lot.player.basePriceLakhs,
  );
  const jumpBid = getJumpBidAmount(
    lot.currentBidLakhs,
    lot.leadingTeamId,
    lot.player.basePriceLakhs,
  );

  const canAffordNext = canTeamBid(myState, lot.player, nextBid);
  const canAffordJump = canTeamBid(myState, lot.player, jumpBid);
  const timerRatio = Math.max(0, Math.min(1, lot.timerSeconds / Math.max(0.1, lot.timerMaxSeconds)));

  const soldCount = soldRecords.filter((r) => r.winnerTeamId !== null).length;
  const unsoldCount = soldRecords.length - soldCount;

  const handleSendSledge = (lineId: string) => {
    onSledge(sledgeTarget, lineId);
    setSledgeOpen(false);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4 select-none">
      {/* ── Top Bar ── */}
      <div className="flex w-full flex-col gap-1.5">
        {/* Pinned Row: Set / Lot Status (left) & Team Players / Purse (right) */}
        <div className="flex w-full items-start justify-between gap-2">
          {/* Set / Lot Status */}
          <div className="pointer-events-auto min-w-0 flex items-center gap-2.5 sm:gap-3 rounded-xl border border-amber-400/25 bg-[#090f1d]/92 px-3 py-1.5 sm:px-3.5 sm:py-2 shadow-lg">
            <div
              className="h-8 w-1 rounded-full shrink-0"
              style={{ backgroundColor: myTeam.primaryColor }}
            />
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-amber-300 tabular-nums truncate">
                <span>Set {lot.player.setNumber}/{totalSets}</span>
                <span className="text-slate-600">·</span>
                <span className="truncate">{lot.player.category}</span>
                <span className="text-slate-600 hidden sm:inline">·</span>
                <span className="hidden sm:inline text-slate-300">{lot.player.set}</span>
              </div>
              <div className="flex items-center gap-2 sm:gap-2.5 text-[11px] sm:text-xs text-slate-300 mt-0.5 tabular-nums whitespace-nowrap">
                <span className="font-semibold text-white">
                  Lot {Math.min(totalPlayers, lot.playerIndex + 1)}/{totalPlayers}
                </span>
                <span className="text-emerald-400">{soldCount} Sold</span>
                <span className="text-slate-400">{unsoldCount} Unsold</span>
                {roomLabel && (
                  <span className="hidden md:inline rounded bg-emerald-500/15 border border-emerald-400/30 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                    {roomLabel}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Clickable Team Purse & Squad Button (pinned top-right) */}
          <button
            type="button"
            onClick={() => setSquadOpen(true)}
            title="View bought and retained players"
            className="pointer-events-auto shrink-0 whitespace-nowrap rounded-xl border border-white/15 bg-[#090f1d]/92 px-3 py-1.5 text-right shadow-lg transition-colors hover:border-amber-400/60 hover:bg-[#0f172b]"
          >
            <div className="flex items-center justify-end gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
              <Users className="h-3 w-3 text-amber-400" />
              <span>{myTeam.shortName} · {myState.squad.length} Players</span>
            </div>
            <div className="font-['JetBrains_Mono'] text-sm font-bold text-amber-300 tabular-nums">
              {formatPrice(myState.purseLakhs)}
            </div>
          </button>
        </div>

        {/* Top Action Controls Row: Pinned Skip + Swipeable Controls */}
        <div className="flex w-full items-center gap-1.5 sm:gap-2 sm:justify-end">
          {canControlFlow && (
            <button
              type="button"
              disabled={!isBiddingOpen}
              onClick={onSkipPlayer}
              title="Skip player (goes to an AI team at its highest value, never to real players)"
              className="pointer-events-auto flex h-10 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border border-sky-400/55 bg-sky-500/20 px-3 text-xs font-bold text-sky-100 shadow-lg transition-colors hover:bg-sky-500/30 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <SkipForward className="h-4 w-4 text-sky-300" />
              <span>Skip</span>
            </button>
          )}

          {/* Swipeable Action Controls */}
          <div className="pointer-events-auto no-scrollbar touch-pan-x overscroll-x-contain flex min-w-0 flex-nowrap items-center justify-start gap-1.5 sm:gap-2 overflow-x-auto pb-0.5">
          {/* All Teams Purse Button */}
          <button
            type="button"
            onClick={() => {
              setExpandedTeamId(null);
              setAllPursesOpen(true);
            }}
            title="View all 10 teams' remaining purse and squads"
            className="flex h-10 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border border-white/15 bg-[#090f1d]/92 px-2.5 text-xs font-semibold text-slate-200 shadow-lg transition-colors hover:border-amber-400/60 hover:bg-[#0f172b] hover:text-amber-200"
          >
            <Wallet className="h-4 w-4 text-amber-400" />
            <span>All Purses</span>
          </button>

          {/* Host Mic Toggle */}
          <button
            type="button"
            onClick={onToggleHost}
            title={hostEnabled ? 'Mute Sheru Bhai voice' : 'Enable Sheru Bhai voice'}
            className={`flex h-10 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition-colors ${
              hostEnabled
                ? 'border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                : 'border-white/10 bg-[#090f1d]/92 text-slate-400 hover:text-white'
            }`}
          >
            {hostEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
            <span>Sheru</span>
          </button>

          {/* Audio Mute */}
          <button
            type="button"
            onClick={onToggleMute}
            title={muted ? 'Unmute audio' : 'Mute audio'}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#090f1d]/92 text-slate-200 hover:border-white/25"
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
          </button>

          {/* Refresh Lock Toggle */}
          <div className="shrink-0">
            <RefreshLockButton locked={refreshLocked} onToggle={onToggleRefreshLock} />
          </div>

          {/* Quality Menu Trigger */}
          <button
            type="button"
            onClick={() => setQualityOpen((v) => !v)}
            title="Graphics quality"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-[#090f1d]/92 text-slate-200 transition-colors ${
              qualityOpen ? 'border-amber-400/60 text-amber-200' : 'border-white/10 hover:border-white/25'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>

          {/* Enter League */}
          {canControlFlow && (
            <button
              type="button"
              onClick={onStartLeague}
              className="flex h-10 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white shadow-lg hover:bg-emerald-500 transition-colors"
            >
              <Trophy className="h-4 w-4" />
              <span>League</span>
            </button>
          )}

          {/* Back / Exit */}
          <button
            type="button"
            onClick={onExitToSelect}
            title="Back to character select"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#090f1d]/92 text-slate-400 hover:border-rose-400/40 hover:text-rose-300"
          >
            <LogOut className="h-4 w-4" />
          </button>
          </div>
        </div>
      </div>

      {/* Quality Popover (fixed outside scrollable banner so it never clips) */}
      {qualityOpen && (
        <div className="pointer-events-auto fixed right-3 top-28 z-50 w-40 rounded-xl border border-white/15 bg-[#0a1020]/98 p-1.5 shadow-2xl">
          <div className="flex items-center justify-between px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <span>Graphics</span>
            <button
              type="button"
              onClick={() => setQualityOpen(false)}
              className="rounded p-0.5 text-slate-400 hover:text-white"
              aria-label="Close graphics menu"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {QUALITY_PRESET_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                onChangeQuality(opt.id);
                setQualityOpen(false);
              }}
              className={`w-full rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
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

      {/* ── Center-Top Banners: Sledge Event & Sheru Bhai Caption ── */}
      <div className="my-auto flex flex-col items-center gap-2.5 pointer-events-none">
        {activeSledge && (
          <div className="max-w-lg rounded-2xl border-2 border-amber-400 bg-[#181108]/95 px-5 py-3 text-center shadow-2xl">
            <div className="flex items-center justify-center gap-2 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <span>{TEAM_MAP[activeSledge.fromTeamId].shortName}</span>
              <span className="text-slate-500">→</span>
              <span>{TEAM_MAP[activeSledge.toTeamId].shortName}</span>
              {activeSledge.isReply && (
                <span className="ml-1 rounded bg-rose-500/25 px-1.5 py-0.5 text-[10px] text-rose-200">
                  Clapback
                </span>
              )}
            </div>
            <p className="mt-1 text-base font-bold text-white sm:text-lg">
              “{activeSledge.text}”
            </p>
          </div>
        )}

        {hostCaption?.isError && (
          <div className="flex max-w-xl items-center gap-3 rounded-2xl border border-rose-400/50 bg-[#1a0d14]/95 px-3.5 py-2 shadow-2xl">
            <div className="min-w-0 leading-snug">
              <div className="text-[10px] font-bold uppercase tracking-widest text-rose-300">
                {hostCaption.speaker}
              </div>
              <div className="text-sm font-medium text-slate-100 line-clamp-2">
                {hostCaption.text}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Bottom Compact Bidding Dock ── */}
      <div className="flex flex-col items-center gap-2">
        {/* Inline Sledge Picker (Exact 7 requested clean Hindi lines) */}
        {sledgeOpen && (
          <div className="pointer-events-auto w-full max-w-[780px] rounded-2xl border border-amber-400/40 bg-[#0b1222]/96 p-3.5 shadow-2xl">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                <MessageSquareQuote className="h-4 w-4" />
                <span>Sledge Rival Management</span>
              </div>
              <button
                type="button"
                onClick={() => setSledgeOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Target Rival Team Strip */}
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {rivalTeams.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSledgeTarget(t.id)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors ${
                    sledgeTarget === t.id
                      ? 'border-amber-400 bg-amber-500/20 text-white'
                      : 'border-white/10 bg-white/5 text-slate-300 hover:border-white/25'
                  }`}
                >
                  {t.shortName}
                </button>
              ))}
            </div>

            {/* 7 Clean Hindi Sledge Buttons */}
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {SLEDGE_LINES.map((line) => (
                <button
                  key={line.id}
                  type="button"
                  onClick={() => handleSendSledge(line.id)}
                  className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left text-xs font-medium text-slate-100 hover:border-amber-400/50 hover:bg-amber-500/15 transition-colors"
                >
                  “{line.text}”
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Main Compact Control Bar */}
        <div className="pointer-events-auto w-full max-w-[780px] rounded-2xl border border-white/12 bg-[#090f1d]/94 shadow-2xl overflow-hidden">
          {/* Timer Progress Hairline */}
          <div className="h-1 w-full bg-white/10">
            <div
              className={`h-full transition-[width] duration-150 ${
                lot.stage === 'sold'
                  ? 'bg-emerald-500'
                  : lot.stage === 'unsold'
                    ? 'bg-slate-500'
                    : lot.stage === 'goingTwice'
                      ? 'bg-rose-500'
                      : lot.stage === 'goingOnce'
                        ? 'bg-amber-400'
                        : 'bg-sky-400'
              }`}
              style={{ width: `${timerRatio * 100}%` }}
            />
          </div>

          <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
            {/* Active Player Summary */}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-['Barlow_Condensed'] text-xl sm:text-2xl font-bold tracking-wide text-white truncate">
                  {lot.player.name}
                </span>
                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-200 shrink-0">
                  {lot.player.role}
                </span>
                <span className="hidden sm:inline text-[11px] font-mono text-amber-300 shrink-0">
                  OVR {lot.player.rating}
                </span>
              </div>
              <div className="flex items-center gap-2.5 text-xs text-slate-300 tabular-nums mt-0.5">
                <span>Base {formatPriceShort(lot.player.basePriceLakhs)}</span>
                <span className="text-slate-600">·</span>
                <span className="text-slate-300">
                  {lot.player.primaryStatLabel}: {lot.player.primaryStatValue}
                </span>
                <span className="hidden sm:inline text-slate-600">·</span>
                <span className="hidden sm:inline text-slate-400">{lot.player.country}</span>
              </div>
            </div>

            {/* Current Bid Display */}
            <div className="text-right shrink-0 pr-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {lot.stage === 'sold'
                  ? 'SOLD'
                  : lot.stage === 'unsold'
                    ? 'UNSOLD'
                    : lot.stage === 'goingTwice'
                      ? 'GOING TWICE'
                      : lot.stage === 'goingOnce'
                        ? 'GOING ONCE'
                        : leadingTeam
                          ? `${leadingTeam.shortName} LEADS`
                          : 'OPENING BID'}
              </div>
              <div
                className={`font-['JetBrains_Mono'] text-lg sm:text-xl font-bold tabular-nums ${
                  lot.stage === 'sold'
                    ? 'text-emerald-400'
                    : lot.stage === 'unsold'
                      ? 'text-slate-400'
                      : 'text-amber-300'
                }`}
              >
                {formatPrice(lot.currentBidLakhs)}
              </div>
            </div>

            {/* Collapse Toggle */}
            <button
              type="button"
              onClick={() => setDockCollapsed((v) => !v)}
              title={dockCollapsed ? 'Expand controls' : 'Minimize controls'}
              className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:bg-white/10 hover:text-white shrink-0"
            >
              {dockCollapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
          </div>

          {dockCollapsed && (
            <div className="border-t border-white/10 px-3.5 py-2.5 flex items-center gap-2">
              <button
                type="button"
                disabled={!isBiddingOpen || isUserLeading || !canAffordNext}
                onClick={() => onBid(nextBid)}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-400 px-5 py-3.5 text-base sm:text-lg font-extrabold tracking-wide text-[#0b101b] shadow-[0_8px_24px_rgba(245,158,11,0.32)] transition-transform active:scale-[0.98] hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none tabular-nums"
              >
                <Gavel className="h-5 w-5" />
                <span>
                  {isUserLeading
                    ? 'YOU ARE LEADING'
                    : lot.stage === 'sold'
                      ? 'SOLD'
                      : lot.stage === 'unsold'
                        ? 'UNSOLD'
                        : `BID ${formatPriceShort(nextBid)}`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSledgeOpen((v) => !v)}
                className={`flex shrink-0 items-center justify-center gap-1.5 rounded-xl border px-4 py-3.5 text-sm sm:text-base font-extrabold transition-colors active:scale-[0.98] ${
                  sledgeOpen
                    ? 'border-rose-400 bg-rose-500/30 text-rose-100'
                    : 'border-rose-400/45 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                }`}
              >
                <Flame className="h-5 w-5" />
                <span>Sledge</span>
              </button>
            </div>
          )}

          {!dockCollapsed && (
            <div className="border-t border-white/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              {/* Bidding Buttons */}
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  disabled={!isBiddingOpen || isUserLeading || !canAffordNext}
                  onClick={() => onBid(nextBid)}
                  className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs sm:text-sm font-bold text-[#0b101b] shadow hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40 transition-colors tabular-nums"
                >
                  <Gavel className="h-4 w-4" />
                  <span>{isUserLeading ? 'Leading' : `Bid ${formatPriceShort(nextBid)}`}</span>
                </button>

                <button
                  type="button"
                  disabled={!isBiddingOpen || isUserLeading || !canAffordJump}
                  onClick={() => onBid(jumpBid)}
                  className="flex items-center gap-1 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-40 transition-colors tabular-nums"
                >
                  <FastForward className="h-3.5 w-3.5" />
                  <span>{formatPriceShort(jumpBid)}</span>
                </button>

                <button
                  type="button"
                  disabled={!isBiddingOpen || lot.playerPassed}
                  onClick={onPass}
                  className="flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{lot.playerPassed ? 'Passed' : 'Pass'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSledgeOpen((v) => !v)}
                  className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                    sledgeOpen
                      ? 'border-rose-400 bg-rose-500/25 text-rose-100'
                      : 'border-rose-400/35 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                  }`}
                >
                  <Flame className="h-3.5 w-3.5" />
                  <span>Sledge</span>
                </button>
              </div>

              {/* Camera Switcher */}
              <div className="flex items-center gap-1">
                <Camera className="h-3.5 w-3.5 text-slate-500 mr-0.5 hidden sm:block" />
                {CAMERA_PRESETS.map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => onChangeCamera(cam.id)}
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                      cameraPreset === cam.id
                        ? 'bg-white/18 text-white'
                        : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                    }`}
                  >
                    {cam.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── My Squad Modal (Click purse / players count to inspect) ── */}
      {squadOpen && (
        <div
          className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setSquadOpen(false)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-amber-400/35 bg-[#090f1d] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header with Cross (X) Minimize Button */}
            <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#0d1528] px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="h-9 w-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: myTeam.primaryColor }}
                />
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-widest text-amber-300">
                    My Squad
                  </div>
                  <h2 className="font-['Barlow_Condensed'] text-2xl font-bold tracking-wide text-white truncate">
                    {myTeam.name} ({myState.squad.length} Players)
                  </h2>
                </div>
              </div>
              <button
                type="button"
                aria-label="Minimize squad view"
                onClick={() => setSquadOpen(false)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-300 transition-colors hover:border-amber-400/50 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Summary Metrics */}
            {(() => {
              const batCount = myState.squad.filter((s) => s.player.role === 'Batter').length;
              const bowlCount = myState.squad.filter((s) => s.player.role === 'Bowler').length;
              const wkCount = myState.squad.filter((s) => s.player.role === 'Wicketkeeper').length;
              const arCount = myState.squad.filter((s) => s.player.role === 'All-Rounder').length;
              const overseasCount = myState.squad.filter((s) => s.player.isOverseas).length;
              const totalSpent = myState.squad.reduce((sum, s) => sum + s.priceLakhs, 0);

              return (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 border-b border-white/10 bg-[#0b1222] px-5 py-3 text-xs">
                    <div className="rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">Purse Left</div>
                      <div className="font-['JetBrains_Mono'] text-sm font-bold text-amber-300 tabular-nums">
                        {formatPrice(myState.purseLakhs)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">Spent</div>
                      <div className="font-['JetBrains_Mono'] text-sm font-bold text-emerald-300 tabular-nums">
                        {formatPrice(totalSpent)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">Overseas</div>
                      <div className="font-['JetBrains_Mono'] text-sm font-bold text-white tabular-nums">
                        {overseasCount}/8
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">Balance</div>
                      <div className="text-xs font-bold text-slate-200 tabular-nums mt-0.5">
                        {batCount}B · {bowlCount}Bo · {wkCount}W · {arCount}A
                      </div>
                    </div>
                  </div>

                  {/* Scrollable Player List */}
                  <div className="flex-1 overflow-y-auto px-5 py-4">
                    {myState.squad.length === 0 ? (
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-10 text-center">
                        <div className="text-sm font-semibold text-slate-200">
                          No players bought yet
                        </div>
                        <div className="mt-1 text-xs text-slate-400">
                          Win bids during the auction to build your squad.
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {myState.squad.map((entry, idx) => (
                          <div
                            key={`${entry.player.id}_${idx}`}
                            className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0d1629] px-3.5 py-2.5"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-sm font-bold text-white">
                                  {entry.player.name}
                                </span>
                                {entry.retained && (
                                  <span className="shrink-0 rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-sky-300">
                                    Retained
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-400">
                                {entry.player.role} · {entry.player.country} · OVR {entry.player.rating}
                              </div>
                            </div>
                            <div className="shrink-0 text-right font-['JetBrains_Mono'] text-xs font-bold text-amber-300 tabular-nums">
                              {formatPriceShort(entry.priceLakhs)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              );
            })()}

            {/* Footer with Continue Button */}
            <div className="flex items-center justify-end gap-2 border-t border-white/10 bg-[#0d1528] px-5 py-3.5">
              <button
                type="button"
                onClick={() => setSquadOpen(false)}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-[#0b101b] transition-colors hover:bg-amber-400"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Continue Auction</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ── All Teams Purse Modal (Top-right All Purses button) ── */}
      {allPursesOpen && (
        <div
          className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setAllPursesOpen(false)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-amber-400/35 bg-[#090f1d] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header with Cross (X) Minimize Button */}
            <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#0d1528] px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
                  <Wallet className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-widest text-amber-300">
                    Live Standings
                  </div>
                  <h2 className="font-['Barlow_Condensed'] text-2xl font-bold tracking-wide text-white truncate">
                    All Teams Purse ({TEAMS.length} Franchises)
                  </h2>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close all teams purse view"
                onClick={() => setAllPursesOpen(false)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-300 transition-colors hover:border-amber-400/50 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Scrollable 10-Team Purse List (sorted by remaining purse descending) */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2.5">
              {[...TEAMS]
                .sort((a, b) => teams[b.id].purseLakhs - teams[a.id].purseLakhs)
                .map((team) => {
                  const st = teams[team.id];
                  const isMine = team.id === playerTeamId;
                  const isExpanded = expandedTeamId === team.id;
                  const spentLakhs = Math.max(0, STARTING_PURSE_LAKHS - st.purseLakhs);
                  const pursePct = Math.max(
                    0,
                    Math.min(100, (st.purseLakhs / STARTING_PURSE_LAKHS) * 100),
                  );
                  const overseas = st.squad.filter((s) => s.player.isOverseas).length;
                  const bat = st.squad.filter((s) => s.player.role === 'Batter').length;
                  const bowl = st.squad.filter((s) => s.player.role === 'Bowler').length;
                  const wk = st.squad.filter((s) => s.player.role === 'Wicketkeeper').length;
                  const ar = st.squad.filter((s) => s.player.role === 'All-Rounder').length;

                  return (
                    <div
                      key={team.id}
                      className={`overflow-hidden rounded-xl border transition-colors ${
                        isMine
                          ? 'border-amber-400/60 bg-amber-500/[0.08]'
                          : 'border-white/10 bg-[#0d1629]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedTeamId(isExpanded ? null : team.id)}
                        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-white/[0.03]"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <div
                            className="h-9 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: team.primaryColor }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="truncate font-['Barlow_Condensed'] text-xl font-bold text-white">
                                {team.name}
                              </span>
                              <span className="shrink-0 text-[11px] font-semibold text-slate-400">
                                {team.shortName}
                              </span>
                              {isMine && (
                                <span className="shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                                  You
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-400 tabular-nums">
                              <span>{st.squad.length} Players</span>
                              <span>OS {overseas}/8</span>
                              <span>{bat}B · {bowl}Bo · {wk}W · {ar}A</span>
                              <span className="hidden sm:inline">Spent {formatPriceShort(spentLakhs)}</span>
                            </div>
                            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                              <div
                                className="h-full rounded-full transition-[width] duration-300"
                                style={{
                                  width: `${pursePct}%`,
                                  backgroundColor: isMine ? '#f59e0b' : team.primaryColor,
                                }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2.5 pl-2">
                          <div className="text-right">
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                              Purse Left
                            </div>
                            <div className="font-['JetBrains_Mono'] text-sm font-bold text-amber-300 tabular-nums sm:text-base">
                              {formatPrice(st.purseLakhs)}
                            </div>
                          </div>
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4 text-slate-400" />
                          ) : (
                            <ChevronDown className="h-4 w-4 text-slate-400" />
                          )}
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="border-t border-white/10 bg-[#080f1d] px-4 py-3">
                          {st.squad.length === 0 ? (
                            <div className="text-xs text-slate-400">No players bought yet.</div>
                          ) : (
                            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                              {st.squad.map((entry, idx) => (
                                <div
                                  key={`${team.id}_${entry.player.id}_${idx}`}
                                  className="flex items-center justify-between gap-2 rounded-lg border border-white/8 bg-white/[0.03] px-3 py-1.5 text-xs"
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="truncate font-semibold text-white">
                                        {entry.player.name}
                                      </span>
                                      {entry.retained && (
                                        <span className="shrink-0 rounded bg-sky-500/20 px-1 py-0.5 text-[8px] font-bold uppercase text-sky-300">
                                          Ret
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] text-slate-400">
                                      {entry.player.role} · OVR {entry.player.rating}
                                    </div>
                                  </div>
                                  <span className="shrink-0 font-['JetBrains_Mono'] text-[11px] font-bold text-amber-300 tabular-nums">
                                    {formatPriceShort(entry.priceLakhs)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>

            {/* Footer with Continue Button */}
            <div className="flex items-center justify-end gap-2 border-t border-white/10 bg-[#0d1528] px-5 py-3.5">
              <button
                type="button"
                onClick={() => setAllPursesOpen(false)}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-[#0b101b] transition-colors hover:bg-amber-400"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Continue Auction</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
