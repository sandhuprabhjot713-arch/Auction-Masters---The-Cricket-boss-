import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { IncomingMessage, Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const STARTING_PURSE_LAKHS = 12000;
const MIN_SQUAD_SIZE = 14;
const MAX_SQUAD_SIZE = 22;
const MAX_OVERSEAS = 8;
const BID_TIMER_SECONDS = 3.0;
const GOING_ONCE_SECONDS = 1.2;
const GOING_TWICE_SECONDS = 1.0;
const POST_LOT_HOLD_SECONDS = 1.2;
const OVERS_PER_INNINGS = 20;

interface RosterTeam {
  id: string;
  name: string;
  shortName: string;
  tableIndex: number;
  strengthBias: Record<string, number>;
  aggression: number;
}

interface RosterSetMeta {
  setNumber: number;
  name: string;
  category: string;
  count: number;
}

interface RosterPlayer {
  id: string;
  name: string;
  role: string;
  category: string;
  bowlingStyle: string;
  set: string;
  setNumber: number;
  country: string;
  isOverseas: boolean;
  isUncapped: boolean;
  age: number;
  basePriceLakhs: number;
  retentionPriceLakhs?: number;
  rating: number;
  matches: number;
  primaryStatLabel: string;
  primaryStatValue: string;
  secondaryStatLabel: string;
  secondaryStatValue: string;
  previousTeamId?: string;
}

interface SledgeLine {
  id: string;
  text: string;
  hindiSpeech: string;
}

interface RosterData {
  teams: RosterTeam[];
  auctionSets: RosterSetMeta[];
  playerPool: RosterPlayer[];
  retainableByTeam: Record<string, RosterPlayer[]>;
  sledgeLines: SledgeLine[];
}

const rosterPath = path.resolve(__dirname, 'roster.json');
const ROSTER: RosterData = JSON.parse(fs.readFileSync(rosterPath, 'utf8'));
const TEAM_MAP = new Map<string, RosterTeam>(ROSTER.teams.map((t) => [t.id, t]));

interface BoughtPlayer {
  player: RosterPlayer;
  priceLakhs: number;
  retained?: boolean;
}

interface TeamState {
  teamId: string;
  purseLakhs: number;
  rtmRemaining: number;
  squad: BoughtPlayer[];
}

interface BidEntry {
  teamId: string;
  amountLakhs: number;
  timestamp: number;
}

interface SoldRecord {
  player: RosterPlayer;
  winnerTeamId: string | null;
  finalPriceLakhs: number;
}

type LotStage = 'idle' | 'bidding' | 'goingOnce' | 'goingTwice' | 'sold' | 'unsold';

interface AuctionLotState {
  playerIndex: number;
  player: RosterPlayer;
  currentBidLakhs: number;
  leadingTeamId: string | null;
  stage: LotStage;
  timerSeconds: number;
  timerMaxSeconds: number;
  bidHistory: BidEntry[];
  lastBidderFlashTime: number;
  playerPassed: boolean;
}

interface InningsSummary {
  battingTeamId: string;
  runs: number;
  wickets: number;
  overs: number;
  balls: number;
  fours: number;
  sixes: number;
}

interface LeagueFixture {
  id: string;
  round: number;
  homeTeamId: string;
  awayTeamId: string;
  played: boolean;
  firstInnings?: InningsSummary;
  secondInnings?: InningsSummary;
  winnerTeamId?: string;
  marginText?: string;
}

interface RoomMember {
  clientId: string;
  name: string;
  characterId: string;
  teamId: string | null;
  retainedIds: string[];
  isHost: boolean;
  connected: boolean;
}

interface SocketMeta {
  clientId: string;
  roomCode: string | null;
}

interface Room {
  roomCode: string;
  phase: 'lobby' | 'auction' | 'league';
  hostClientId: string;
  members: Map<string, RoomMember>;
  sockets: Map<string, WebSocket>;
  pool: RosterPlayer[];
  teams: Record<string, TeamState>;
  lot: AuctionLotState | null;
  soldRecords: SoldRecord[];
  fixtures: LeagueFixture[];
  seedMap: Record<string, number>;
  lastAnnouncedSet: number;
  nextAiBidAt: number;
  lastBroadcastTimerAt: number;
  eventSeq: number;
  passedClientIds: Set<string>;
  tickTimer: ReturnType<typeof setInterval> | null;
  emptySince: number | null;
}

function generateRoomCode(existing: Map<string, Room>): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let tries = 0; tries < 50; tries++) {
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!existing.has(code)) return code;
  }
  return `R${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

function makeSeedMap(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of ROSTER.teams) {
    out[t.id] = 0.8 + Math.random() * 0.42;
  }
  return out;
}

function buildOrderedShuffledPool(): RosterPlayer[] {
  const result: RosterPlayer[] = [];
  for (const meta of ROSTER.auctionSets) {
    const group = ROSTER.playerPool.filter((p) => p.setNumber === meta.setNumber);
    for (let i = group.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [group[i], group[j]] = [group[j], group[i]];
    }
    result.push(...group);
  }
  return result;
}

function createInitialTeamsState(retainedMap?: Record<string, RosterPlayer[]>): Record<string, TeamState> {
  const state: Record<string, TeamState> = {};
  for (const team of ROSTER.teams) {
    const retained = (retainedMap?.[team.id] ?? []).slice(0, 4);
    const spent = retained.reduce((sum, p) => sum + (p.retentionPriceLakhs ?? p.basePriceLakhs), 0);
    state[team.id] = {
      teamId: team.id,
      purseLakhs: Math.max(0, STARTING_PURSE_LAKHS - spent),
      rtmRemaining: 0,
      squad: retained.map((p) => ({
        player: p,
        priceLakhs: p.retentionPriceLakhs ?? p.basePriceLakhs,
        retained: true,
      })),
    };
  }
  return state;
}

function getNextBidIncrement(currentLakhs: number): number {
  if (currentLakhs < 100) return 5;
  if (currentLakhs < 200) return 10;
  if (currentLakhs < 500) return 20;
  if (currentLakhs < 1000) return 25;
  return 50;
}

function getNextBidAmount(currentLakhs: number, leadingTeamId: string | null, basePriceLakhs: number): number {
  if (!leadingTeamId) return basePriceLakhs;
  return currentLakhs + getNextBidIncrement(currentLakhs);
}

function canTeamBid(teamState: TeamState, player: RosterPlayer, bidAmountLakhs: number): boolean {
  if (teamState.squad.length >= MAX_SQUAD_SIZE) return false;
  if (player.isOverseas) {
    const overseas = teamState.squad.filter((b) => b.player.isOverseas).length;
    if (overseas >= MAX_OVERSEAS) return false;
  }
  return bidAmountLakhs <= teamState.purseLakhs;
}

function estimateAiValuation(teamId: string, teamState: TeamState, player: RosterPlayer, seedBias: number): number {
  const team = TEAM_MAP.get(teamId);
  if (!team) return 0;
  const r = player.rating;
  let baseVal = 10;
  if (r >= 93) baseVal = 1750 + (r - 93) * 380;
  else if (r >= 90) baseVal = 1150 + (r - 90) * 210;
  else if (r >= 87) baseVal = 680 + (r - 87) * 160;
  else if (r >= 84) baseVal = 340 + (r - 84) * 110;
  else if (r >= 80) baseVal = 115 + (r - 80) * 52;
  else if (r >= 77) baseVal = 25 + (r - 77) * 22;

  if (!player.isOverseas && r >= 85) baseVal *= 1.15;
  if (player.setNumber <= 1 || player.setNumber === 11 || player.setNumber === 22 || player.setNumber === 27) {
    baseVal *= 1.12;
  }

  const counts: Record<string, number> = { Batter: 0, Bowler: 0, 'All-Rounder': 0, Wicketkeeper: 0 };
  for (const s of teamState.squad) counts[s.player.role] = (counts[s.player.role] ?? 0) + 1;

  let needFactor = 1.0;
  if (player.role === 'Wicketkeeper' && counts.Wicketkeeper === 0) needFactor = 1.32;
  else if (player.role === 'Wicketkeeper' && counts.Wicketkeeper >= 3) needFactor = 0.45;
  else if (player.role === 'Bowler' && counts.Bowler < 4) needFactor = 1.22;
  else if (player.role === 'Bowler' && counts.Bowler >= 8) needFactor = 0.42;
  else if (player.role === 'Batter' && counts.Batter < 4) needFactor = 1.2;
  else if (player.role === 'Batter' && counts.Batter >= 8) needFactor = 0.42;
  else if (player.role === 'All-Rounder' && counts['All-Rounder'] < 3) needFactor = 1.22;

  const slotsLeft = Math.max(1, MIN_SQUAD_SIZE - teamState.squad.length);
  const purseHealth = Math.min(1.2, Math.max(0.45, teamState.purseLakhs / (slotsLeft * 620)));
  const roleBias = team.strengthBias[player.role] ?? 1.0;
  const maxBid = baseVal * roleBias * team.aggression * needFactor * purseHealth * seedBias;
  const rounded = Math.round(maxBid / 5) * 5;
  return rounded < player.basePriceLakhs ? 0 : rounded;
}

function generateLeagueSchedule(): LeagueFixture[] {
  const ids = ROSTER.teams.map((t) => t.id);
  const n = ids.length;
  const circle = [...ids];
  const baseRounds: Array<Array<[string, string]>> = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs: Array<[string, string]> = [];
    for (let i = 0; i < n / 2; i++) {
      const a = circle[i];
      const b = circle[n - 1 - i];
      pairs.push(r % 2 === 0 ? [a, b] : [b, a]);
    }
    baseRounds.push(pairs);
    const last = circle.pop()!;
    circle.splice(1, 0, last);
  }
  const allRounds = [
    ...baseRounds,
    ...baseRounds.slice(0, 5).map((rp) => rp.map(([h, a]) => [a, h] as [string, string])),
  ];
  const fixtures: LeagueFixture[] = [];
  allRounds.forEach((pairs, rIdx) => {
    pairs.forEach(([homeTeamId, awayTeamId], pIdx) => {
      fixtures.push({
        id: `m_r${rIdx + 1}_${pIdx + 1}`,
        round: rIdx + 1,
        homeTeamId,
        awayTeamId,
        played: false,
      });
    });
  });
  return fixtures;
}

function simulateFixture(
  fixture: LeagueFixture,
  teams: Record<string, TeamState>,
  humanTeamIds?: Set<string>,
): LeagueFixture {
  const strength = (teamId: string) => {
    const sq = teams[teamId]?.squad ?? [];
    const bonus = humanTeamIds?.has(teamId) ? { bat: 1.5, bowl: 1.2 } : { bat: 0, bowl: 0 };
    if (!sq.length) return { bat: 72 + bonus.bat, bowl: 72 + bonus.bowl };
    const bat = sq
      .filter((b) => b.player.role !== 'Bowler')
      .map((b) => b.player.rating)
      .sort((a, b) => b - a)
      .slice(0, 7);
    const bowl = sq
      .filter((b) => b.player.role === 'Bowler' || b.player.role === 'All-Rounder')
      .map((b) => b.player.rating)
      .sort((a, b) => b - a)
      .slice(0, 5);
    const avg = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 72);
    return { bat: avg(bat) + bonus.bat, bowl: avg(bowl) + bonus.bowl };
  };

  const simInn = (batId: string, batStr: number, bowlStr: number, target?: number): InningsSummary => {
    let runs = 0;
    let wickets = 0;
    let fours = 0;
    let sixes = 0;
    let ov = 0;
    for (let o = 1; o <= OVERS_PER_INNINGS; o++) {
      const diff = (batStr - bowlStr) * 0.14;
      const boost = o <= 6 ? 1.1 : o >= 16 ? 2.3 : 0.25;
      for (let b = 0; b < 6; b++) {
        if (wickets >= 10) break;
        const r = Math.random() * 100;
        const sc = Math.max(2, Math.min(18, 6.2 + diff * 0.9 + boost * 1.9));
        const fc = Math.max(6, Math.min(24, 12.5 + diff * 1.0 + boost * 1.4));
        const wc = Math.max(2.2, Math.min(11.5, 4.6 - diff * 0.65 + (o >= 17 ? 1.5 : 0)));
        if (r < wc) wickets += 1;
        else if (r < wc + sc) {
          runs += 6;
          sixes += 1;
        } else if (r < wc + sc + fc) {
          runs += 4;
          fours += 1;
        } else if (r < 68) {
          runs += Math.random() < 0.35 ? 2 : 1;
        }
      }
      ov = o;
      if (wickets >= 10 || (target !== undefined && runs >= target)) break;
    }
    return { battingTeamId: batId, runs, wickets, overs: ov, balls: ov * 6, fours, sixes };
  };

  const batFirst = Math.random() >= 0.5 ? fixture.homeTeamId : fixture.awayTeamId;
  const batSecond = batFirst === fixture.homeTeamId ? fixture.awayTeamId : fixture.homeTeamId;
  const s1 = strength(batFirst);
  const s2 = strength(batSecond);
  const i1 = simInn(batFirst, s1.bat, s2.bowl);
  const i2 = simInn(batSecond, s2.bat, s1.bowl, i1.runs + 1);

  let winnerTeamId = batFirst;
  let marginText = '';
  const shortOf = (id: string) => TEAM_MAP.get(id)?.shortName ?? id;
  if (i2.runs >= i1.runs + 1) {
    winnerTeamId = batSecond;
    const wl = Math.max(1, 10 - i2.wickets);
    marginText = `${shortOf(batSecond)} won by ${wl} wicket${wl === 1 ? '' : 's'}`;
  } else if (i1.runs > i2.runs) {
    winnerTeamId = batFirst;
    const rd = i1.runs - i2.runs;
    marginText = `${shortOf(batFirst)} won by ${rd} run${rd === 1 ? '' : 's'}`;
  } else {
    winnerTeamId = Math.random() >= 0.5 ? batFirst : batSecond;
    marginText = `${shortOf(winnerTeamId)} won via Super Over`;
  }

  return {
    ...fixture,
    played: true,
    firstInnings: i1,
    secondInnings: i2,
    winnerTeamId,
    marginText,
  };
}

function makeLotState(player: RosterPlayer, playerIndex: number): AuctionLotState {
  return {
    playerIndex,
    player,
    currentBidLakhs: player.basePriceLakhs,
    leadingTeamId: null,
    stage: 'bidding',
    timerSeconds: BID_TIMER_SECONDS,
    timerMaxSeconds: BID_TIMER_SECONDS,
    bidHistory: [],
    lastBidderFlashTime: 0,
    playerPassed: false,
  };
}

function buildSnapshot(room: Room) {
  return {
    roomCode: room.roomCode,
    phase: room.phase,
    hostClientId: room.hostClientId,
    members: Array.from(room.members.values()),
    poolOrderIds: room.pool.map((p) => p.id),
    totalPlayers: room.pool.length,
    teams: room.teams,
    lot: room.lot,
    soldRecords: room.soldRecords,
    fixtures: room.fixtures,
    eventSeq: room.eventSeq,
  };
}

function sendJson(ws: WebSocket | undefined, payload: unknown) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(payload));
}

function broadcastRoom(room: Room, payload: unknown) {
  const raw = JSON.stringify(payload);
  for (const ws of room.sockets.values()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(raw);
    }
  }
}

function broadcastState(room: Room) {
  const snapshot = buildSnapshot(room);
  for (const [clientId, ws] of room.sockets.entries()) {
    sendJson(ws, { type: 'room:state', snapshot, yourClientId: clientId });
  }
}

function getHumanTeamIds(room: Room): Set<string> {
  const set = new Set<string>();
  for (const m of room.members.values()) {
    if (m.teamId) set.add(m.teamId);
  }
  return set;
}

function firstAvailableTeam(room: Room): string | null {
  const taken = getHumanTeamIds(room);
  return ROSTER.teams.find((t) => !taken.has(t.id))?.id ?? null;
}

export function attachMultiplayerServer(httpServer: HttpServer) {
  const wss = new WebSocketServer({ noServer: true });
  httpServer.on('upgrade', (req, socket, head) => {
    const pathname = (req.url ?? '').split('?')[0];
    if (pathname !== '/ws') return;
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });
  const rooms = new Map<string, Room>();
  const socketMeta = new WeakMap<WebSocket, SocketMeta>();

  // Periodic garbage collection for abandoned rooms
  setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      if (room.emptySince && now - room.emptySince > 30 * 60 * 1000) {
        if (room.tickTimer) clearInterval(room.tickTimer);
        rooms.delete(code);
      }
    }
  }, 60_000);

  function stopRoomTimer(room: Room) {
    if (room.tickTimer) {
      clearInterval(room.tickTimer);
      room.tickTimer = null;
    }
  }

  function advanceLot(room: Room) {
    if (!room.lot) return;
    const nextIdx = room.lot.playerIndex + 1;
    if (nextIdx >= room.pool.length) {
      stopRoomTimer(room);
      room.fixtures = generateLeagueSchedule();
      room.phase = 'league';
      room.eventSeq += 1;
      broadcastState(room);
      return;
    }
    const nextPlayer = room.pool[nextIdx];
    const isNewSet = nextPlayer.setNumber !== room.lastAnnouncedSet;
    room.lastAnnouncedSet = nextPlayer.setNumber;
    room.lot = makeLotState(nextPlayer, nextIdx);
    room.seedMap = makeSeedMap();
    room.passedClientIds.clear();
    room.nextAiBidAt = Date.now() + 450;
    room.eventSeq += 1;
    broadcastRoom(room, {
      type: 'auction:lot',
      lot: room.lot,
      isNewSet,
      seq: room.eventSeq,
    });
  }

  function resolveCurrentLot(room: Room) {
    const lot = room.lot;
    if (!lot) return;
    const winner = lot.leadingTeamId;
    const record: SoldRecord = winner
      ? { player: lot.player, winnerTeamId: winner, finalPriceLakhs: lot.currentBidLakhs }
      : { player: lot.player, winnerTeamId: null, finalPriceLakhs: 0 };

    if (winner) {
      const wt = room.teams[winner];
      wt.purseLakhs = Math.max(0, wt.purseLakhs - lot.currentBidLakhs);
      wt.squad = [...wt.squad, { player: lot.player, priceLakhs: lot.currentBidLakhs }];
    }

    room.soldRecords = [...room.soldRecords, record];
    room.lot = {
      ...lot,
      stage: winner ? 'sold' : 'unsold',
      timerSeconds: POST_LOT_HOLD_SECONDS,
      timerMaxSeconds: POST_LOT_HOLD_SECONDS,
    };
    room.eventSeq += 1;
    broadcastRoom(room, {
      type: 'auction:resolved',
      lot: room.lot,
      teams: room.teams,
      record,
      seq: room.eventSeq,
    });
  }

  /** Skipped player NEVER goes to any real player's team; sells to an eligible AI team at its highest value. */
  function skipCurrentLot(room: Room, excludedTeamIds: Set<string>) {
    const lot = room.lot;
    if (!lot || lot.stage === 'sold' || lot.stage === 'unsold') return;

    const minFloor = Math.max(
      lot.player.basePriceLakhs,
      lot.leadingTeamId && !excludedTeamIds.has(lot.leadingTeamId) ? lot.currentBidLakhs : 0,
    );

    let winner: string | null = null;
    let bestPrice = 0;

    for (const t of ROSTER.teams) {
      if (excludedTeamIds.has(t.id)) continue;
      const st = room.teams[t.id];
      if (!st) continue;
      const rawCap = estimateAiValuation(t.id, st, lot.player, room.seedMap[t.id] ?? 1);
      const affordableMax = Math.floor(st.purseLakhs / 5) * 5;
      const desired = Math.min(affordableMax, Math.max(0, rawCap));
      if (desired >= minFloor && canTeamBid(st, lot.player, desired) && desired > bestPrice) {
        winner = t.id;
        bestPrice = desired;
      }
    }

    if (!winner) {
      let fallbackScore = -1;
      for (const t of ROSTER.teams) {
        if (excludedTeamIds.has(t.id)) continue;
        const st = room.teams[t.id];
        if (!st || !canTeamBid(st, lot.player, minFloor)) continue;
        const rawCap = estimateAiValuation(t.id, st, lot.player, room.seedMap[t.id] ?? 1);
        const affordableMax = Math.floor(st.purseLakhs / 5) * 5;
        const price = Math.min(affordableMax, Math.max(minFloor, rawCap));
        if (price > fallbackScore) {
          fallbackScore = price;
          winner = t.id;
          bestPrice = price;
        }
      }
    }

    const record: SoldRecord =
      winner && bestPrice > 0
        ? { player: lot.player, winnerTeamId: winner, finalPriceLakhs: bestPrice }
        : { player: lot.player, winnerTeamId: null, finalPriceLakhs: 0 };

    if (winner && bestPrice > 0) {
      const wt = room.teams[winner];
      wt.purseLakhs = Math.max(0, wt.purseLakhs - bestPrice);
      wt.squad = [...wt.squad, { player: lot.player, priceLakhs: bestPrice }];
    }

    room.soldRecords = [...room.soldRecords, record];
    room.lot = {
      ...lot,
      leadingTeamId: winner && bestPrice > 0 ? winner : null,
      currentBidLakhs: winner && bestPrice > 0 ? bestPrice : lot.currentBidLakhs,
      stage: winner && bestPrice > 0 ? 'sold' : 'unsold',
      timerSeconds: POST_LOT_HOLD_SECONDS,
      timerMaxSeconds: POST_LOT_HOLD_SECONDS,
    };
    room.eventSeq += 1;
    broadcastRoom(room, {
      type: 'auction:resolved',
      lot: room.lot,
      teams: room.teams,
      record,
      seq: room.eventSeq,
    });
  }

  function applyBid(room: Room, teamId: string, amountLakhs: number): boolean {
    const lot = room.lot;
    if (!lot) return false;
    if (lot.stage !== 'bidding' && lot.stage !== 'goingOnce' && lot.stage !== 'goingTwice') return false;
    if (lot.leadingTeamId === teamId) return false;
    const tState = room.teams[teamId];
    if (!tState || !canTeamBid(tState, lot.player, amountLakhs)) return false;

    const isOpening = lot.leadingTeamId === null;
    room.lot = {
      ...lot,
      currentBidLakhs: amountLakhs,
      leadingTeamId: teamId,
      stage: 'bidding',
      timerSeconds: BID_TIMER_SECONDS,
      timerMaxSeconds: BID_TIMER_SECONDS,
      lastBidderFlashTime: Date.now(),
      bidHistory: [...lot.bidHistory, { teamId, amountLakhs, timestamp: Date.now() }],
    };
    room.nextAiBidAt = Date.now() + 350 + Math.random() * 450;
    room.eventSeq += 1;
    broadcastRoom(room, {
      type: 'auction:bid',
      lot: room.lot,
      bidderTeamId: teamId,
      amountLakhs,
      isOpening,
      seq: room.eventSeq,
    });
    return true;
  }

  function startRoomAuctionLoop(room: Room) {
    stopRoomTimer(room);
    const dt = 0.15;

    room.tickTimer = setInterval(() => {
      if (room.phase !== 'auction' || !room.lot) return;
      const lot = room.lot;
      const now = Date.now();

      // AI bids ONLY for teams NOT claimed by human friends
      if (
        (lot.stage === 'bidding' || lot.stage === 'goingOnce' || lot.stage === 'goingTwice') &&
        now >= room.nextAiBidAt
      ) {
        const humans = getHumanTeamIds(room);
        const nextAmt = getNextBidAmount(lot.currentBidLakhs, lot.leadingTeamId, lot.player.basePriceLakhs);
        const candidates: Array<{ teamId: string; weight: number }> = [];
        for (const t of ROSTER.teams) {
          if (humans.has(t.id)) continue;
          if (t.id === lot.leadingTeamId) continue;
          const st = room.teams[t.id];
          if (!canTeamBid(st, lot.player, nextAmt)) continue;
          const maxVal = estimateAiValuation(t.id, st, lot.player, room.seedMap[t.id] ?? 1);
          if (maxVal >= nextAmt) {
            candidates.push({
              teamId: t.id,
              weight: Math.max(0.15, (maxVal - nextAmt) / 200) * (0.6 + Math.random() * 0.8),
            });
          }
        }
        if (candidates.length > 0) {
          candidates.sort((a, b) => b.weight - a.weight);
          applyBid(room, candidates[0].teamId, nextAmt);
          return;
        }
        room.nextAiBidAt = now + 450;
      }

      const remaining = lot.timerSeconds - dt;
      if (remaining > 0) {
        room.lot = { ...lot, timerSeconds: remaining };
        if (now - room.lastBroadcastTimerAt >= 200) {
          room.lastBroadcastTimerAt = now;
          broadcastRoom(room, {
            type: 'auction:timer',
            timerSeconds: remaining,
            timerMaxSeconds: lot.timerMaxSeconds,
            stage: lot.stage,
            playerIndex: lot.playerIndex,
          });
        }
        return;
      }

      // Stage transitions
      if (lot.stage === 'bidding') {
        const connectedHumans = Array.from(room.members.values()).filter((m) => m.connected && m.teamId);
        const allHumansPassed =
          connectedHumans.length > 0 && connectedHumans.every((m) => room.passedClientIds.has(m.clientId));
        if (!lot.leadingTeamId && allHumansPassed) {
          resolveCurrentLot(room);
          return;
        }
        room.lot = {
          ...lot,
          stage: 'goingOnce',
          timerSeconds: GOING_ONCE_SECONDS,
          timerMaxSeconds: GOING_ONCE_SECONDS,
        };
        broadcastRoom(room, {
          type: 'auction:timer',
          timerSeconds: GOING_ONCE_SECONDS,
          timerMaxSeconds: GOING_ONCE_SECONDS,
          stage: 'goingOnce',
          playerIndex: lot.playerIndex,
        });
      } else if (lot.stage === 'goingOnce') {
        room.lot = {
          ...lot,
          stage: 'goingTwice',
          timerSeconds: GOING_TWICE_SECONDS,
          timerMaxSeconds: GOING_TWICE_SECONDS,
        };
        broadcastRoom(room, {
          type: 'auction:timer',
          timerSeconds: GOING_TWICE_SECONDS,
          timerMaxSeconds: GOING_TWICE_SECONDS,
          stage: 'goingTwice',
          playerIndex: lot.playerIndex,
        });
      } else if (lot.stage === 'goingTwice') {
        resolveCurrentLot(room);
      } else if (lot.stage === 'sold' || lot.stage === 'unsold') {
        advanceLot(room);
      }
    }, 150);
  }

  function startLeagueFromRoom(room: Room) {
    stopRoomTimer(room);
    const startIdx = room.lot?.playerIndex ?? 0;
    for (let i = startIdx; i < room.pool.length; i++) {
      const p = room.pool[i];
      if (room.soldRecords.some((r) => r.player.id === p.id)) continue;
      const seeds = makeSeedMap();
      let bestTeam: string | null = null;
      let bestCap = 0;
      for (const t of ROSTER.teams) {
        const st = room.teams[t.id];
        const cap = estimateAiValuation(t.id, st, p, seeds[t.id] ?? 1);
        if (cap >= p.basePriceLakhs && canTeamBid(st, p, cap) && cap > bestCap) {
          bestCap = cap;
          bestTeam = t.id;
        }
      }
      if (bestTeam) {
        const bt = room.teams[bestTeam];
        const price = Math.max(
          p.basePriceLakhs,
          Math.min(bt.purseLakhs, Math.round((bestCap * 0.85) / 5) * 5),
        );
        bt.purseLakhs = Math.max(0, bt.purseLakhs - price);
        bt.squad = [...bt.squad, { player: p, priceLakhs: price }];
        room.soldRecords.push({ player: p, winnerTeamId: bestTeam, finalPriceLakhs: price });
      } else {
        room.soldRecords.push({ player: p, winnerTeamId: null, finalPriceLakhs: 0 });
      }
    }
    if (room.fixtures.length === 0) {
      room.fixtures = generateLeagueSchedule();
    }
    room.phase = 'league';
    room.eventSeq += 1;
    broadcastState(room);
  }

  wss.on('connection', (ws: WebSocket, _req: IncomingMessage) => {
    const meta: SocketMeta = { clientId: '', roomCode: null };
    socketMeta.set(ws, meta);

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type ?? '');

      if (type === 'room:create') {
        const clientId = String(msg.clientId || `p_${Math.random().toString(36).slice(2, 10)}`);
        const name = String(msg.name || 'Player').trim().slice(0, 22) || 'Player';
        const characterId = String(msg.characterId || 'c_ananya');
        const roomCode = generateRoomCode(rooms);
        const firstTeam = ROSTER.teams[0].id;
        const defaultRetained = (ROSTER.retainableByTeam[firstTeam] ?? []).slice(0, 2).map((p) => p.id);

        const room: Room = {
          roomCode,
          phase: 'lobby',
          hostClientId: clientId,
          members: new Map(),
          sockets: new Map(),
          pool: buildOrderedShuffledPool(),
          teams: createInitialTeamsState(),
          lot: null,
          soldRecords: [],
          fixtures: [],
          seedMap: makeSeedMap(),
          lastAnnouncedSet: 0,
          nextAiBidAt: 0,
          lastBroadcastTimerAt: 0,
          eventSeq: 1,
          passedClientIds: new Set(),
          tickTimer: null,
          emptySince: null,
        };

        room.members.set(clientId, {
          clientId,
          name,
          characterId,
          teamId: firstTeam,
          retainedIds: defaultRetained,
          isHost: true,
          connected: true,
        });
        room.sockets.set(clientId, ws);
        rooms.set(roomCode, room);

        meta.clientId = clientId;
        meta.roomCode = roomCode;
        broadcastState(room);
        return;
      }

      if (type === 'room:join') {
        const roomCode = String(msg.roomCode || '').trim().toUpperCase();
        const room = rooms.get(roomCode);
        if (!room) {
          sendJson(ws, { type: 'room:error', message: `Room "${roomCode}" not found. Check the code and try again.` });
          return;
        }

        const clientId = String(msg.clientId || `p_${Math.random().toString(36).slice(2, 10)}`);
        const name = String(msg.name || 'Friend').trim().slice(0, 22) || 'Friend';
        const characterId = String(msg.characterId || 'c_arjun');
        room.emptySince = null;

        const existing = room.members.get(clientId);
        if (existing) {
          existing.connected = true;
          existing.name = name || existing.name;
          existing.characterId = characterId || existing.characterId;
        } else {
          if (room.members.size >= 10) {
            sendJson(ws, { type: 'room:error', message: 'This room already has all 10 teams claimed.' });
            return;
          }
          const freeTeam = firstAvailableTeam(room);
          const defaultRetained = freeTeam
            ? (ROSTER.retainableByTeam[freeTeam] ?? []).slice(0, 2).map((p) => p.id)
            : [];
          room.members.set(clientId, {
            clientId,
            name,
            characterId,
            teamId: freeTeam,
            retainedIds: defaultRetained,
            isHost: room.hostClientId === clientId,
            connected: true,
          });
        }

        room.sockets.set(clientId, ws);
        meta.clientId = clientId;
        meta.roomCode = roomCode;
        broadcastState(room);
        return;
      }

      // All actions below require active room membership
      if (!meta.roomCode || !meta.clientId) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;
      const member = room.members.get(meta.clientId);
      if (!member) return;

      if (type === 'room:updateMember' && room.phase === 'lobby') {
        if (typeof msg.name === 'string') {
          member.name = msg.name.trim().slice(0, 22) || member.name;
        }
        if (typeof msg.characterId === 'string') {
          member.characterId = msg.characterId;
        }
        if (typeof msg.teamId === 'string' && TEAM_MAP.has(msg.teamId)) {
          const takenByOther = Array.from(room.members.values()).some(
            (m) => m.clientId !== member.clientId && m.teamId === msg.teamId,
          );
          if (!takenByOther) {
            member.teamId = msg.teamId;
            member.retainedIds = (ROSTER.retainableByTeam[msg.teamId] ?? []).slice(0, 2).map((p) => p.id);
          }
        }
        if (Array.isArray(msg.retainedIds) && member.teamId) {
          const allowed = new Set((ROSTER.retainableByTeam[member.teamId] ?? []).map((p) => p.id));
          member.retainedIds = msg.retainedIds
            .map(String)
            .filter((id) => allowed.has(id))
            .slice(0, 4);
        }
        broadcastState(room);
        return;
      }

      if (type === 'auction:start') {
        if (room.hostClientId !== member.clientId || room.phase !== 'lobby') return;
        const retainedByTeam: Record<string, RosterPlayer[]> = {};
        const humans = getHumanTeamIds(room);

        for (const t of ROSTER.teams) {
          const options = ROSTER.retainableByTeam[t.id] ?? [];
          if (humans.has(t.id)) {
            const owner = Array.from(room.members.values()).find((m) => m.teamId === t.id);
            const selectedIds = new Set(owner?.retainedIds ?? []);
            retainedByTeam[t.id] = options.filter((p) => selectedIds.has(p.id)).slice(0, 4);
          } else {
            const count = 2 + Math.floor(Math.random() * 3);
            retainedByTeam[t.id] = options.slice(0, count);
          }
        }

        room.pool = buildOrderedShuffledPool();
        room.teams = createInitialTeamsState(retainedByTeam);
        room.soldRecords = [];
        room.fixtures = [];
        room.seedMap = makeSeedMap();
        room.passedClientIds.clear();
        room.lot = makeLotState(room.pool[0], 0);
        room.lastAnnouncedSet = room.pool[0].setNumber;
        room.nextAiBidAt = Date.now() + 550;
        room.phase = 'auction';
        room.eventSeq += 1;
        broadcastState(room);
        startRoomAuctionLoop(room);
        return;
      }

      if (type === 'auction:bid' && room.phase === 'auction') {
        if (!member.teamId) return;
        const amount = Number(msg.amountLakhs);
        if (!Number.isFinite(amount) || amount <= 0) return;
        applyBid(room, member.teamId, Math.round(amount));
        return;
      }

      if (type === 'auction:pass' && room.phase === 'auction') {
        room.passedClientIds.add(member.clientId);
        const connectedHumans = Array.from(room.members.values()).filter((m) => m.connected && m.teamId);
        if (
          room.lot &&
          connectedHumans.length > 0 &&
          connectedHumans.every((m) => room.passedClientIds.has(m.clientId))
        ) {
          room.lot = { ...room.lot, timerSeconds: Math.min(room.lot.timerSeconds, 0.7) };
        }
        return;
      }

      if (type === 'auction:skip' && room.phase === 'auction') {
        if (room.hostClientId !== member.clientId) return;
        const humanTeamIds = new Set<string>();
        for (const m of room.members.values()) {
          if (m.teamId) humanTeamIds.add(m.teamId);
        }
        skipCurrentLot(room, humanTeamIds);
        return;
      }

      if (type === 'sledge:send' && room.phase === 'auction') {
        if (!member.teamId) return;
        const toTeamId = String(msg.toTeamId || '');
        if (!TEAM_MAP.has(toTeamId) || toTeamId === member.teamId) return;
        const line = ROSTER.sledgeLines.find((l) => l.id === msg.lineId) ?? ROSTER.sledgeLines[0];

        room.eventSeq += 1;
        broadcastRoom(room, {
          type: 'sledge:fired',
          event: {
            id: room.eventSeq,
            seq: room.eventSeq,
            fromTeamId: member.teamId,
            toTeamId,
            text: line.text,
            hindiSpeech: line.hindiSpeech,
            isReply: false,
          },
        });

        // If target is an AI franchise, AI automatically claps back after 2.4s!
        const isTargetHuman = getHumanTeamIds(room).has(toTeamId);
        if (!isTargetHuman) {
          const fromTeamId = member.teamId;
          setTimeout(() => {
            if (room.phase !== 'auction') return;
            const pool = ROSTER.sledgeLines.filter((l) => l.id !== line.id);
            const reply = pool[Math.floor(Math.random() * pool.length)] ?? ROSTER.sledgeLines[0];
            room.eventSeq += 1;
            broadcastRoom(room, {
              type: 'sledge:fired',
              event: {
                id: room.eventSeq,
                seq: room.eventSeq,
                fromTeamId: toTeamId,
                toTeamId: fromTeamId,
                text: reply.text,
                hindiSpeech: reply.hindiSpeech,
                isReply: true,
              },
            });
          }, 2400);
        }
        return;
      }

      if (type === 'league:start') {
        if (room.hostClientId !== member.clientId) return;
        startLeagueFromRoom(room);
        return;
      }

      if (type === 'league:reportMatch' && room.phase === 'league') {
        const incoming = msg.fixture as LeagueFixture | undefined;
        if (!incoming?.id) return;
        const idx = room.fixtures.findIndex((f) => f.id === incoming.id);
        if (idx === -1 || room.fixtures[idx].played) return;
        const target = room.fixtures[idx];
        // Verify reporter owns one of the two teams in this fixture
        if (target.homeTeamId !== member.teamId && target.awayTeamId !== member.teamId) return;

        room.fixtures[idx] = {
          ...target,
          played: true,
          firstInnings: incoming.firstInnings,
          secondInnings: incoming.secondInnings,
          winnerTeamId: incoming.winnerTeamId,
          marginText: incoming.marginText,
        };

        // Auto-simulate any AI-vs-AI fixtures in the same round
        const humans = getHumanTeamIds(room);
        room.fixtures = room.fixtures.map((f) => {
          if (f.round === target.round && !f.played && !humans.has(f.homeTeamId) && !humans.has(f.awayTeamId)) {
            return simulateFixture(f, room.teams);
          }
          return f;
        });

        room.eventSeq += 1;
        broadcastRoom(room, { type: 'league:updated', fixtures: room.fixtures, seq: room.eventSeq });
        return;
      }

      if (type === 'league:simulateRemaining' && room.phase === 'league') {
        if (room.hostClientId !== member.clientId) return;
        const humans = getHumanTeamIds(room);
        room.fixtures = room.fixtures.map((f) => (f.played ? f : simulateFixture(f, room.teams, humans)));
        room.eventSeq += 1;
        broadcastRoom(room, { type: 'league:updated', fixtures: room.fixtures, seq: room.eventSeq });
      }
    });

    ws.on('close', () => {
      if (!meta.roomCode || !meta.clientId) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;
      const currentWs = room.sockets.get(meta.clientId);
      if (currentWs === ws) {
        room.sockets.delete(meta.clientId);
      }
      const member = room.members.get(meta.clientId);
      if (member) {
        member.connected = false;
      }
      // Hand off host to another connected member if host left
      if (room.hostClientId === meta.clientId) {
        const nextHost = Array.from(room.members.values()).find((m) => m.connected);
        if (nextHost) {
          room.members.forEach((m) => {
            m.isHost = m.clientId === nextHost.clientId;
          });
          room.hostClientId = nextHost.clientId;
        }
      }
      const anyConnected = Array.from(room.members.values()).some((m) => m.connected);
      if (!anyConnected) {
        room.emptySince = Date.now();
      }
      broadcastState(room);
    });
  });
}
