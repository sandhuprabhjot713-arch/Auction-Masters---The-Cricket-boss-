import { useMemo, useState } from 'react';
import {
  Check,
  Crown,
  Globe,
  Shield,
  Sparkles,
  Trash2,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { formatPriceShort } from '../game/auctionEngine';
import {
  getPlayingXIStats,
  MAX_OVERSEAS_IN_XI,
  MAX_PLAYING_XI,
  sanitizePlayingXI,
  selectAutoPlayingXI,
} from '../game/leagueEngine';
import { TEAM_MAP } from '../game/teams';
import type { BoughtPlayer, PlayerRole, TeamId, TeamState } from '../game/types';

type BuilderMode = 'auto' | 'manual';
type RoleFilter = 'All' | PlayerRole;

interface PlayingXIModalProps {
  teamId: TeamId;
  teamState: TeamState;
  initialSelectedIds: string[];
  initialMode: BuilderMode;
  initialCaptainId?: string | null;
  initialViceCaptainId?: string | null;
  confirmLabel?: string;
  onConfirm: (
    selectedIds: string[],
    mode: BuilderMode,
    captainId: string | null,
    viceCaptainId: string | null,
  ) => void;
  onClose: () => void;
}

interface SlotMeta {
  index: number;
  label: string;
  shortLabel: string;
  group: 'openers' | 'middle' | 'finishers' | 'bowlers';
  preferredRoles: PlayerRole[];
}

const BATTING_SLOTS: SlotMeta[] = [
  { index: 0, label: 'Opener', shortLabel: 'OPN', group: 'openers', preferredRoles: ['Batter', 'Wicketkeeper', 'All-Rounder'] },
  { index: 1, label: 'Opener', shortLabel: 'OPN', group: 'openers', preferredRoles: ['Batter', 'Wicketkeeper', 'All-Rounder'] },
  { index: 2, label: 'No. 3 (One Down)', shortLabel: 'TOP', group: 'middle', preferredRoles: ['Batter', 'Wicketkeeper', 'All-Rounder'] },
  { index: 3, label: 'Middle Order', shortLabel: 'MID', group: 'middle', preferredRoles: ['Batter', 'Wicketkeeper', 'All-Rounder'] },
  { index: 4, label: 'Middle Order', shortLabel: 'MID', group: 'middle', preferredRoles: ['Wicketkeeper', 'Batter', 'All-Rounder'] },
  { index: 5, label: 'Finisher / Keeper', shortLabel: 'FIN', group: 'finishers', preferredRoles: ['All-Rounder', 'Wicketkeeper', 'Batter'] },
  { index: 6, label: 'All-Rounder', shortLabel: 'AR', group: 'finishers', preferredRoles: ['All-Rounder', 'Bowler', 'Batter'] },
  { index: 7, label: 'Bowling All-Rounder', shortLabel: 'BAR', group: 'bowlers', preferredRoles: ['All-Rounder', 'Bowler'] },
  { index: 8, label: 'Bowler', shortLabel: 'BWL', group: 'bowlers', preferredRoles: ['Bowler', 'All-Rounder'] },
  { index: 9, label: 'Bowler', shortLabel: 'BWL', group: 'bowlers', preferredRoles: ['Bowler', 'All-Rounder'] },
  { index: 10, label: 'Tail-End Bowler', shortLabel: 'BWL', group: 'bowlers', preferredRoles: ['Bowler', 'All-Rounder'] },
];

const BOARD_SECTIONS: Array<{
  key: SlotMeta['group'];
  title: string;
  subtitle: string;
  accentClass: string;
  borderClass: string;
  slotIndices: number[];
}> = [
  {
    key: 'openers',
    title: 'Openers',
    subtitle: 'Slots 1 – 2',
    accentClass: 'text-amber-300',
    borderClass: 'border-amber-400/35 bg-amber-500/[0.06]',
    slotIndices: [0, 1],
  },
  {
    key: 'middle',
    title: 'Middle Order',
    subtitle: 'Slots 3 – 5',
    accentClass: 'text-sky-300',
    borderClass: 'border-sky-400/35 bg-sky-500/[0.06]',
    slotIndices: [2, 3, 4],
  },
  {
    key: 'finishers',
    title: 'Finishers & All-Rounders',
    subtitle: 'Slots 6 – 7',
    accentClass: 'text-violet-300',
    borderClass: 'border-violet-400/35 bg-violet-500/[0.06]',
    slotIndices: [5, 6],
  },
  {
    key: 'bowlers',
    title: 'Bowlers & Lower Order',
    subtitle: 'Slots 8 – 11',
    accentClass: 'text-emerald-300',
    borderClass: 'border-emerald-400/35 bg-emerald-500/[0.06]',
    slotIndices: [7, 8, 9, 10],
  },
];

const ROLE_FILTERS: RoleFilter[] = ['All', 'Batter', 'Wicketkeeper', 'All-Rounder', 'Bowler'];

const ROLE_BADGE_CLASS: Record<PlayerRole, string> = {
  Batter: 'bg-sky-500/20 text-sky-200 border-sky-400/30',
  Wicketkeeper: 'bg-violet-500/20 text-violet-200 border-violet-400/30',
  'All-Rounder': 'bg-amber-500/20 text-amber-200 border-amber-400/30',
  Bowler: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30',
};

const ROLE_SHORT: Record<PlayerRole, string> = {
  Batter: 'BAT',
  Wicketkeeper: 'WK',
  'All-Rounder': 'AR',
  Bowler: 'BOWL',
};

function orderIdsIntoSlots(
  ids: string[],
  entryMap: Map<string, BoughtPlayer>,
): Array<string | null> {
  const slots: Array<string | null> = Array(MAX_PLAYING_XI).fill(null);
  const remaining = ids.filter((id) => entryMap.has(id)).slice(0, MAX_PLAYING_XI);
  const used = new Set<string>();

  // Assign best-matching roles to real-life batting order slots first
  for (const slot of BATTING_SLOTS) {
    let pickId: string | null = null;
    for (const pref of slot.preferredRoles) {
      const candidate = remaining
        .filter((id) => !used.has(id) && entryMap.get(id)!.player.role === pref)
        .sort((a, b) => entryMap.get(b)!.player.rating - entryMap.get(a)!.player.rating)[0];
      if (candidate) {
        pickId = candidate;
        break;
      }
    }
    if (pickId) {
      slots[slot.index] = pickId;
      used.add(pickId);
    }
  }

  // Place any leftover players in the first open slot
  for (const id of remaining) {
    if (used.has(id)) continue;
    const emptyIdx = slots.findIndex((s) => s === null);
    if (emptyIdx === -1) break;
    slots[emptyIdx] = id;
    used.add(id);
  }

  return slots;
}

function hydrateSlotsPreservingOrder(
  ids: string[],
  entryMap: Map<string, BoughtPlayer>,
  preferAutoOrder: boolean,
): Array<string | null> {
  if (preferAutoOrder) {
    return orderIdsIntoSlots(ids, entryMap);
  }
  const slots: Array<string | null> = Array(MAX_PLAYING_XI).fill(null);
  const clean = ids.filter((id) => entryMap.has(id)).slice(0, MAX_PLAYING_XI);
  clean.forEach((id, idx) => {
    slots[idx] = id;
  });
  return slots;
}

function pickDefaultLeaders(
  ids: string[],
  entryMap: Map<string, BoughtPlayer>,
  preferredCaptain?: string | null,
  preferredViceCaptain?: string | null,
): { captainId: string | null; viceCaptainId: string | null } {
  const idSet = new Set(ids.filter((id) => entryMap.has(id)));
  const ranked = Array.from(idSet).sort(
    (a, b) => (entryMap.get(b)?.player.rating ?? 0) - (entryMap.get(a)?.player.rating ?? 0),
  );
  const captainId =
    preferredCaptain && idSet.has(preferredCaptain)
      ? preferredCaptain
      : ranked[0] ?? null;
  const viceCaptainId =
    preferredViceCaptain && idSet.has(preferredViceCaptain) && preferredViceCaptain !== captainId
      ? preferredViceCaptain
      : ranked.find((id) => id !== captainId) ?? null;
  return { captainId, viceCaptainId };
}

export function PlayingXIModal({
  teamId,
  teamState,
  initialSelectedIds,
  initialMode,
  initialCaptainId = null,
  initialViceCaptainId = null,
  confirmLabel = 'Confirm Playing XI',
  onConfirm,
  onClose,
}: PlayingXIModalProps) {
  const team = TEAM_MAP[teamId];
  const squad = teamState.squad;
  const targetCount = Math.min(MAX_PLAYING_XI, squad.length);

  const entryMap = useMemo(() => {
    const map = new Map<string, BoughtPlayer>();
    for (const b of squad) map.set(b.player.id, b);
    return map;
  }, [squad]);

  const initialSlotsData = useMemo(() => {
    const clean = sanitizePlayingXI(teamState, initialSelectedIds);
    const seed = clean.length > 0 ? clean : selectAutoPlayingXI(teamState);
    const hydrated = hydrateSlotsPreservingOrder(
      seed,
      entryMap,
      clean.length === 0 || initialMode === 'auto',
    );
    const leaders = pickDefaultLeaders(
      hydrated.filter((id): id is string => id !== null),
      entryMap,
      initialCaptainId,
      initialViceCaptainId,
    );
    return { hydrated, leaders };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [mode, setMode] = useState<BuilderMode>(initialMode);
  const [slots, setSlots] = useState<Array<string | null>>(initialSlotsData.hydrated);
  const [captainId, setCaptainId] = useState<string | null>(initialSlotsData.leaders.captainId);
  const [viceCaptainId, setViceCaptainId] = useState<string | null>(
    initialSlotsData.leaders.viceCaptainId,
  );
  const [activeSlotIdx, setActiveSlotIdx] = useState<number | null>(null);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('All');
  const [notice, setNotice] = useState<string | null>(null);

  const selectedIds = useMemo(
    () => slots.filter((id): id is string => id !== null),
    [slots],
  );
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const stats = useMemo(() => getPlayingXIStats(teamState, selectedIds), [teamState, selectedIds]);
  const selectedEntriesSorted = useMemo(
    () =>
      selectedIds
        .map((id) => entryMap.get(id))
        .filter((e): e is BoughtPlayer => Boolean(e)),
    [selectedIds, entryMap],
  );
  const effectiveCaptainId = captainId && selectedSet.has(captainId) ? captainId : null;
  const effectiveViceCaptainId =
    viceCaptainId && selectedSet.has(viceCaptainId) && viceCaptainId !== effectiveCaptainId
      ? viceCaptainId
      : null;
  const captainEntry = effectiveCaptainId ? entryMap.get(effectiveCaptainId) ?? null : null;
  const viceCaptainEntry = effectiveViceCaptainId
    ? entryMap.get(effectiveViceCaptainId) ?? null
    : null;

  const domesticCount = useMemo(
    () => squad.filter((b) => !b.player.isOverseas).length,
    [squad],
  );
  const mustAllowExtraOverseas = domesticCount < Math.max(0, targetCount - MAX_OVERSEAS_IN_XI);

  const filteredSquad = useMemo(() => {
    const list =
      roleFilter === 'All'
        ? squad
        : squad.filter((b) => b.player.role === roleFilter);
    return [...list].sort((a, b) => {
      const aSel = selectedSet.has(a.player.id) ? 1 : 0;
      const bSel = selectedSet.has(b.player.id) ? 1 : 0;
      // Show available players first below the board so it's fast to pick
      if (aSel !== bSel) return aSel - bSel;
      return b.player.rating - a.player.rating;
    });
  }, [squad, roleFilter, selectedSet]);

  const findBestEmptySlot = (role: PlayerRole, currentSlots: Array<string | null>): number => {
    // Only allow picking into slots 0..targetCount-1
    const maxSlot = targetCount;
    for (const slot of BATTING_SLOTS) {
      if (slot.index >= maxSlot) break;
      if (currentSlots[slot.index] === null && slot.preferredRoles[0] === role) {
        return slot.index;
      }
    }
    for (const slot of BATTING_SLOTS) {
      if (slot.index >= maxSlot) break;
      if (currentSlots[slot.index] === null && slot.preferredRoles.includes(role)) {
        return slot.index;
      }
    }
    for (let i = 0; i < maxSlot; i++) {
      if (currentSlots[i] === null) return i;
    }
    return -1;
  };

  const handleSetCaptain = (id: string | null) => {
    if (!id) {
      setCaptainId(null);
      return;
    }
    setCaptainId(id);
    if (viceCaptainId === id) {
      setViceCaptainId(null);
    }
    setNotice(null);
  };

  const handleSetViceCaptain = (id: string | null) => {
    if (!id) {
      setViceCaptainId(null);
      return;
    }
    setViceCaptainId(id);
    if (captainId === id) {
      setCaptainId(null);
    }
    setNotice(null);
  };

  const handleSelectAuto = () => {
    const autoIds = selectAutoPlayingXI(teamState);
    const ordered = orderIdsIntoSlots(autoIds, entryMap);
    const leaders = pickDefaultLeaders(
      ordered.filter((id): id is string => id !== null),
      entryMap,
      effectiveCaptainId,
      effectiveViceCaptainId,
    );
    setMode('auto');
    setSlots(ordered);
    setCaptainId(leaders.captainId);
    setViceCaptainId(leaders.viceCaptainId);
    setActiveSlotIdx(null);
    setNotice(null);
  };

  const handleSelectManual = () => {
    setMode('manual');
    setNotice(null);
  };

  const handleAutoFillRest = () => {
    const locked = selectedIds;
    const filled = selectAutoPlayingXI(teamState, locked);
    const filledSet = new Set(locked);
    const extras = filled.filter((id) => !filledSet.has(id));
    const nextSlots = [...slots];
    for (const id of extras) {
      const entry = entryMap.get(id);
      if (!entry) continue;
      const idx = findBestEmptySlot(entry.player.role, nextSlots);
      if (idx !== -1) nextSlots[idx] = id;
    }
    const leaders = pickDefaultLeaders(
      nextSlots.filter((id): id is string => id !== null),
      entryMap,
      effectiveCaptainId,
      effectiveViceCaptainId,
    );
    setSlots(nextSlots);
    setCaptainId(leaders.captainId);
    setViceCaptainId(leaders.viceCaptainId);
    setActiveSlotIdx(null);
    setNotice(null);
  };

  const handleClear = () => {
    setMode('manual');
    setSlots(Array(MAX_PLAYING_XI).fill(null));
    setCaptainId(null);
    setViceCaptainId(null);
    setActiveSlotIdx(0);
    setNotice(null);
  };

  const handleSlotClick = (idx: number) => {
    if (idx >= targetCount) return;
    setActiveSlotIdx((prev) => (prev === idx ? null : idx));
    setNotice(null);
  };

  const handleRemoveFromSlot = (idx: number) => {
    const removedId = slots[idx];
    setMode('manual');
    setSlots((prev) => {
      const next = [...prev];
      next[idx] = null;
      return next;
    });
    if (removedId && removedId === captainId) setCaptainId(null);
    if (removedId && removedId === viceCaptainId) setViceCaptainId(null);
    setActiveSlotIdx(idx);
    setNotice(null);
  };

  const handlePickPlayer = (entry: BoughtPlayer) => {
    const playerId = entry.player.id;
    const isOverseas = entry.player.isOverseas;
    setMode('manual');

    const existingSlot = slots.indexOf(playerId);

    // If a board slot is focused, move/place this player right into that slot
    if (activeSlotIdx !== null && activeSlotIdx < targetCount) {
      if (existingSlot === activeSlotIdx) {
        handleRemoveFromSlot(activeSlotIdx);
        return;
      }

      const targetOccupantId = slots[activeSlotIdx];
      const targetOccupant = targetOccupantId ? entryMap.get(targetOccupantId) : null;

      // Check overseas cap when bringing a new overseas player into the XI
      if (existingSlot === -1 && isOverseas && !targetOccupant?.player.isOverseas) {
        if (stats.overseas >= MAX_OVERSEAS_IN_XI && !mustAllowExtraOverseas) {
          setNotice(`Maximum ${MAX_OVERSEAS_IN_XI} overseas players allowed in the Playing XI.`);
          return;
        }
      }

      setSlots((prev) => {
        const next = [...prev];
        if (existingSlot !== -1) {
          // Swap positions on the board
          next[existingSlot] = targetOccupantId;
        }
        next[activeSlotIdx] = playerId;
        return next;
      });
      if (existingSlot === -1 && targetOccupantId) {
        if (targetOccupantId === captainId) setCaptainId(null);
        if (targetOccupantId === viceCaptainId) setViceCaptainId(null);
      }

      // Advance focus to next empty slot for fast tapping
      const afterSlots = [...slots];
      if (existingSlot !== -1) afterSlots[existingSlot] = targetOccupantId;
      afterSlots[activeSlotIdx] = playerId;
      const nextEmpty = afterSlots.findIndex((s, i) => i < targetCount && s === null);
      setActiveSlotIdx(nextEmpty === -1 ? null : nextEmpty);
      setNotice(null);
      return;
    }

    // No slot focused: toggle out if already on board
    if (existingSlot !== -1) {
      handleRemoveFromSlot(existingSlot);
      return;
    }

    // Add into best matching open slot on the board
    if (selectedIds.length >= targetCount) {
      setNotice(`Playing XI is full (${targetCount}/${targetCount}). Tap a slot above to swap.`);
      return;
    }
    if (isOverseas && stats.overseas >= MAX_OVERSEAS_IN_XI && !mustAllowExtraOverseas) {
      setNotice(`Maximum ${MAX_OVERSEAS_IN_XI} overseas players allowed in the Playing XI.`);
      return;
    }

    const slotIdx = findBestEmptySlot(entry.player.role, slots);
    if (slotIdx === -1) return;

    setSlots((prev) => {
      const next = [...prev];
      next[slotIdx] = playerId;
      return next;
    });
    setNotice(null);
  };

  const isComplete = selectedIds.length === targetCount;
  const remaining = Math.max(0, targetCount - selectedIds.length);
  const needsMorePlayersInSquad = squad.length < MAX_PLAYING_XI;

  const handleConfirm = () => {
    if (targetCount === 0) {
      onConfirm([], mode, null, null);
      return;
    }
    if (isComplete) {
      const leaders = pickDefaultLeaders(
        selectedIds,
        entryMap,
        effectiveCaptainId,
        effectiveViceCaptainId,
      );
      onConfirm(selectedIds, mode, leaders.captainId, leaders.viceCaptainId);
      return;
    }
    const filled = selectAutoPlayingXI(teamState, selectedIds);
    const ordered = orderIdsIntoSlots(filled, entryMap).filter(
      (id): id is string => id !== null,
    );
    const leaders = pickDefaultLeaders(
      ordered,
      entryMap,
      effectiveCaptainId,
      effectiveViceCaptainId,
    );
    onConfirm(ordered, 'auto', leaders.captainId, leaders.viceCaptainId);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#050a14] text-slate-100"
      role="dialog"
      aria-modal="true"
      aria-label="Build Playing XI"
    >
      {/* Top Team Strip */}
      <div className="h-1.5 w-full shrink-0" style={{ backgroundColor: team.primaryColor }} />

      {/* Compact Sticky Header */}
      <header className="shrink-0 border-b border-white/10 bg-[#0a1224] px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-amber-400">
              <Shield className="h-3.5 w-3.5 shrink-0" />
              <span>Playing XI Board · {team.name}</span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Tap a position slot on the board to fill or swap, or pick players directly from the big squad list below.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSelectAuto}
              className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                mode === 'auto'
                  ? 'border-amber-400 bg-amber-500 text-[#0b101b]'
                  : 'border-white/15 bg-white/5 text-slate-200 hover:border-amber-400/50'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Automatic Best XI</span>
            </button>
            <button
              type="button"
              onClick={handleSelectManual}
              className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                mode === 'manual'
                  ? 'border-amber-400 bg-amber-500 text-[#0b101b]'
                  : 'border-white/15 bg-white/5 text-slate-200 hover:border-amber-400/50'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Manual Build XI</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Playing XI Builder"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-300 hover:border-white/35 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Live Stats Bar */}
      <div className="shrink-0 border-b border-white/10 bg-[#0d172d] px-4 py-2 sm:px-6">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <div>
              <span className="text-slate-400">Selected </span>
              <span className={`font-bold ${isComplete ? 'text-emerald-300' : 'text-amber-300'}`}>
                {stats.count}/{targetCount}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <Globe className="h-3.5 w-3.5 text-slate-400" />
              <span className="text-slate-400">Overseas </span>
              <span className={`font-bold ${stats.overseas > MAX_OVERSEAS_IN_XI ? 'text-rose-300' : 'text-white'}`}>
                {stats.overseas}/{MAX_OVERSEAS_IN_XI}
              </span>
            </div>
            <div>
              <span className="text-slate-400">BAT </span>
              <span className="font-bold text-sky-300">{stats.bat || '—'}</span>
            </div>
            <div>
              <span className="text-slate-400">BWL </span>
              <span className="font-bold text-emerald-300">{stats.bowl || '—'}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
            <span className="rounded-md bg-sky-500/15 px-2 py-0.5 text-sky-200">
              BAT {stats.roleCounts.Batter}
            </span>
            <span className="rounded-md bg-violet-500/15 px-2 py-0.5 text-violet-200">
              WK {stats.roleCounts.Wicketkeeper}
            </span>
            <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-amber-200">
              AR {stats.roleCounts['All-Rounder']}
            </span>
            <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-emerald-200">
              BOWL {stats.roleCounts.Bowler}
            </span>
          </div>
        </div>
      </div>

      {/* Scrollable Big Workspace: Board on Top, Big Squad Pool Below */}
      <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-5">
          {/* Status / Tip Banner */}
          {(notice || needsMorePlayersInSquad || activeSlotIdx !== null) && (
            <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-2.5 text-xs sm:text-sm text-amber-100 flex flex-wrap items-center justify-between gap-2">
              <span>
                {notice
                  ? notice
                  : activeSlotIdx !== null
                    ? `Picking for #${activeSlotIdx + 1} ${BATTING_SLOTS[activeSlotIdx].label} — tap any player name in the big list below.`
                    : `Your squad currently has ${squad.length} players (fewer than ${MAX_PLAYING_XI}). All ${squad.length} will play until you buy more in the Auction Hall.`}
              </span>
              {activeSlotIdx !== null && (
                <button
                  type="button"
                  onClick={() => setActiveSlotIdx(null)}
                  className="rounded-lg border border-amber-400/40 bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/30"
                >
                  Cancel Slot Focus
                </button>
              )}
            </div>
          )}

          {/* BIG PLAYING XI REAL-LIFE BATTING ORDER BOARD */}
          <section className="rounded-2xl border border-white/12 bg-[#091224] p-4 sm:p-5 shadow-2xl">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-['Barlow_Condensed'] text-2xl sm:text-3xl font-bold tracking-wide text-white uppercase">
                  Playing XI Lineup Board
                </h2>
                <p className="text-xs text-slate-400">
                  Openers · Middle Order · Finishers &amp; All-Rounders · Bowlers &amp; Lower Order
                </p>
              </div>
              <div className="flex items-center gap-2">
                {remaining > 0 && (
                  <button
                    type="button"
                    onClick={handleAutoFillRest}
                    className="flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    <span>Fill {remaining} Left</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleClear}
                  className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:border-rose-400/40 hover:text-rose-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear Board</span>
                </button>
              </div>
            </div>

            {/* Leadership Selection Bar: Captain (C) & Vice-Captain (VC) */}
            <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="flex items-center gap-3 rounded-xl border border-amber-400/40 bg-amber-500/[0.08] px-3 py-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-400 text-xs font-black text-[#0b101b]">
                  <Crown className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor="xi-captain-select"
                    className="block text-[10px] font-bold uppercase tracking-wider text-amber-300"
                  >
                    Captain (C)
                  </label>
                  <select
                    id="xi-captain-select"
                    value={effectiveCaptainId ?? ''}
                    onChange={(e) => handleSetCaptain(e.target.value || null)}
                    disabled={selectedEntriesSorted.length === 0}
                    className="mt-0.5 w-full rounded-lg border border-amber-400/35 bg-[#0b1426] px-2 py-1 text-xs font-bold text-white outline-none focus:border-amber-400 disabled:opacity-50"
                  >
                    <option value="">Select Captain…</option>
                    {selectedEntriesSorted.map((entry) => (
                      <option key={entry.player.id} value={entry.player.id}>
                        {entry.player.name} ({ROLE_SHORT[entry.player.role]} · {entry.player.rating})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-xl border border-sky-400/40 bg-sky-500/[0.08] px-3 py-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-400 text-[11px] font-black text-[#0b101b]">
                  VC
                </div>
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor="xi-vc-select"
                    className="block text-[10px] font-bold uppercase tracking-wider text-sky-300"
                  >
                    Vice-Captain (VC)
                  </label>
                  <select
                    id="xi-vc-select"
                    value={effectiveViceCaptainId ?? ''}
                    onChange={(e) => handleSetViceCaptain(e.target.value || null)}
                    disabled={selectedEntriesSorted.length < 2}
                    className="mt-0.5 w-full rounded-lg border border-sky-400/35 bg-[#0b1426] px-2 py-1 text-xs font-bold text-white outline-none focus:border-sky-400 disabled:opacity-50"
                  >
                    <option value="">Select Vice-Captain…</option>
                    {selectedEntriesSorted
                      .filter((entry) => entry.player.id !== effectiveCaptainId)
                      .map((entry) => (
                        <option key={entry.player.id} value={entry.player.id}>
                          {entry.player.name} ({ROLE_SHORT[entry.player.role]} · {entry.player.rating})
                        </option>
                      ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto pb-1">
              <div className="grid min-w-[820px] grid-cols-4 gap-3">
                {BOARD_SECTIONS.map((section) => (
                  <div
                    key={section.key}
                    className={`flex flex-col rounded-2xl border p-3 ${section.borderClass}`}
                  >
                    <div className="mb-2.5 flex items-baseline justify-between gap-2 border-b border-white/10 pb-2">
                      <h3
                        className={`font-['Barlow_Condensed'] text-xl font-bold uppercase tracking-wide ${section.accentClass}`}
                      >
                        {section.title}
                      </h3>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 whitespace-nowrap">
                        {section.subtitle}
                      </span>
                    </div>

                    <div className="flex flex-col gap-2">
                      {section.slotIndices.map((slotIdx) => {
                        const meta = BATTING_SLOTS[slotIdx];
                        const disabled = slotIdx >= targetCount;
                        const pid = slots[slotIdx];
                        const entry = pid ? entryMap.get(pid) ?? null : null;
                        const isFocused = activeSlotIdx === slotIdx;

                        return (
                          <div
                            key={slotIdx}
                            className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition-colors ${
                              disabled
                                ? 'border-white/5 bg-black/25 opacity-45'
                                : isFocused
                                  ? 'border-amber-400 bg-amber-500/20'
                                  : entry
                                    ? 'border-white/15 bg-[#0d172c] hover:border-amber-400/60'
                                    : 'border-dashed border-white/20 bg-[#070e1d] hover:border-amber-400/55'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <button
                                type="button"
                                disabled={disabled}
                                onClick={() => handleSlotClick(slotIdx)}
                                className="w-full text-left"
                              >
                                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider">
                                  <span className="text-amber-300 tabular-nums">#{slotIdx + 1}</span>
                                  <span className="truncate text-slate-400">{meta.label}</span>
                                </div>

                                {entry ? (
                                  <div className="mt-1 flex items-center gap-1.5">
                                    <span className="truncate text-sm font-bold text-white leading-tight">
                                      {entry.player.name}
                                    </span>
                                    {entry.player.isOverseas && (
                                      <span className="shrink-0 rounded bg-sky-500/25 px-1 py-px text-[9px] font-bold text-sky-200">
                                        OS
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <div className="mt-1 text-xs font-medium text-slate-500">
                                    {disabled
                                      ? 'Empty'
                                      : isFocused
                                        ? 'Pick below…'
                                        : '+ Select'}
                                  </div>
                                )}
                              </button>

                              {entry && (
                                <div className="mt-1 flex items-center gap-1.5 text-[10px]">
                                  <span
                                    className={`rounded border px-1.5 py-px font-semibold ${ROLE_BADGE_CLASS[entry.player.role]}`}
                                  >
                                    {ROLE_SHORT[entry.player.role]}
                                  </span>
                                  <span className="text-slate-400 tabular-nums">
                                    {entry.player.rating}
                                  </span>
                                </div>
                              )}
                            </div>

                            {entry && !disabled && (
                              <button
                                type="button"
                                onClick={() => handleRemoveFromSlot(slotIdx)}
                                aria-label={`Remove ${entry.player.name} from slot ${slotIdx + 1}`}
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-black/40 text-slate-400 hover:border-rose-400/60 hover:bg-rose-500/25 hover:text-rose-200"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* BIG SQUAD PLAYER SELECTION POOL DOWN BELOW */}
          <section className="rounded-2xl border border-white/12 bg-[#091224] p-4 sm:p-5 shadow-xl">
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-['Barlow_Condensed'] text-2xl sm:text-3xl font-bold uppercase tracking-wide text-white">
                  All Squad Players ({squad.length})
                </h2>
                <p className="text-xs text-slate-400">
                  {activeSlotIdx !== null
                    ? `Tap a player below to place directly into #${activeSlotIdx + 1} ${BATTING_SLOTS[activeSlotIdx].label}.`
                    : 'Tap any player name below to add to the best open position on the board (or remove if already picked).'}
                </p>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                {ROLE_FILTERS.map((rf) => (
                  <button
                    key={rf}
                    type="button"
                    onClick={() => setRoleFilter(rf)}
                    className={`whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      roleFilter === rf
                        ? 'border-amber-400/75 bg-amber-500/20 text-amber-200'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {rf === 'All'
                      ? `All (${squad.length})`
                      : rf === 'Wicketkeeper'
                        ? 'Wicketkeepers'
                        : rf === 'All-Rounder'
                          ? 'All-Rounders'
                          : `${rf}s`}
                  </button>
                ))}
              </div>
            </div>

            {squad.length === 0 ? (
              <div className="py-14 text-center text-sm text-slate-400">
                No players in your squad yet. Go back to the Auction Hall to buy players.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredSquad.map((entry) => {
                  const { player, priceLakhs, retained } = entry;
                  const slotIdx = slots.indexOf(player.id);
                  const isSelected = slotIdx !== -1;
                  const slotMeta = isSelected ? BATTING_SLOTS[slotIdx] : null;

                  return (
                    <button
                      key={player.id}
                      type="button"
                      onClick={() => handlePickPlayer(entry)}
                      className={`flex min-h-[88px] flex-col justify-between gap-2 rounded-2xl border p-3.5 text-left transition-colors ${
                        isSelected
                          ? 'border-amber-400 bg-amber-500/15 text-white'
                          : activeSlotIdx !== null
                            ? 'border-sky-400/35 bg-[#0e1a32] text-slate-100 hover:border-amber-400 hover:bg-[#132240]'
                            : 'border-white/12 bg-[#0d172c] text-slate-100 hover:border-amber-400/60 hover:bg-[#12203a]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-base sm:text-lg font-bold leading-snug text-white">
                              {player.name}
                            </span>
                            {effectiveCaptainId === player.id && (
                              <span className="shrink-0 rounded bg-amber-400 px-1.5 py-px text-[10px] font-black text-[#0b101b]">
                                C
                              </span>
                            )}
                            {effectiveViceCaptainId === player.id && (
                              <span className="shrink-0 rounded bg-sky-400 px-1.5 py-px text-[10px] font-black text-[#0b101b]">
                                VC
                              </span>
                            )}
                            {player.isOverseas && (
                              <span className="shrink-0 rounded bg-sky-500/25 px-1.5 py-px text-[10px] font-bold uppercase text-sky-200">
                                OS
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-xs text-slate-400">
                            {player.country} · {retained ? 'Retained' : formatPriceShort(priceLakhs)}
                          </div>
                        </div>

                        <div className="shrink-0 text-right tabular-nums">
                          <div className="font-['Barlow_Condensed'] text-3xl font-bold leading-none text-amber-300">
                            {player.rating}
                          </div>
                          <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                            OVR
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/8 text-[11px]">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded border px-1.5 py-px font-semibold ${ROLE_BADGE_CLASS[player.role]}`}
                          >
                            {ROLE_SHORT[player.role]}
                          </span>
                          <span className="text-slate-400 truncate max-w-[140px]">
                            {player.primaryStatLabel} {player.primaryStatValue}
                          </span>
                        </div>

                        {isSelected && slotMeta ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-[#0b101b] tabular-nums">
                            <Check className="h-3 w-3" />
                            #{slotIdx + 1} {slotMeta.shortLabel}
                          </span>
                        ) : (
                          <span className="rounded-md bg-white/8 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                            + Add
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Fixed Bottom Confirm Bar */}
      <footer className="shrink-0 border-t border-white/10 bg-[#0a1224] px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-slate-300">
            {mode === 'auto' && isComplete ? (
              <span>
                Balanced <strong className="text-amber-300">Automatic Best XI</strong> ready.
              </span>
            ) : isComplete ? (
              <span className="font-semibold text-emerald-300">
                Playing XI complete ({stats.count}/{targetCount}).
              </span>
            ) : (
              <span>
                Select <strong className="text-amber-300">{remaining}</strong> more player{remaining === 1 ? '' : 's'} — or auto-fill when saving.
              </span>
            )}
            {(captainEntry || viceCaptainEntry) && (
              <span className="ml-2 text-xs text-slate-400">
                {captainEntry ? `· C: ${captainEntry.player.name}` : ''}{' '}
                {viceCaptainEntry ? `· VC: ${viceCaptainEntry.player.name}` : ''}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-200 hover:border-white/30"
            >
              Keep Current
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-xs sm:text-sm font-bold text-[#0b101b] hover:bg-amber-400"
            >
              <Check className="h-4 w-4" />
              <span>{!isComplete && remaining > 0 ? 'Auto-Fill & Save' : confirmLabel}</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
