import type {
  AuctionLotState,
  LeagueFixture,
  SledgeEvent,
  SoldRecord,
  TeamId,
  TeamState,
} from './types';

export type GameMode = 'offline' | 'multiplayer';

export type RoomPhase = 'lobby' | 'auction' | 'league';

export interface RoomMember {
  clientId: string;
  name: string;
  characterId: string;
  teamId: TeamId | null;
  retainedIds: string[];
  isHost: boolean;
  connected: boolean;
}

export interface RoomSnapshot {
  roomCode: string;
  phase: RoomPhase;
  hostClientId: string;
  members: RoomMember[];
  poolOrderIds: string[];
  totalPlayers: number;
  teams: Record<TeamId, TeamState>;
  lot: AuctionLotState | null;
  soldRecords: SoldRecord[];
  fixtures: LeagueFixture[];
  eventSeq: number;
}

export interface SledgeBroadcast extends SledgeEvent {
  hindiSpeech: string;
  seq: number;
}

export type ServerWsMessage =
  | { type: 'room:state'; snapshot: RoomSnapshot; yourClientId: string }
  | { type: 'room:error'; message: string }
  | { type: 'auction:timer'; timerSeconds: number; timerMaxSeconds: number; stage: AuctionLotState['stage']; playerIndex: number }
  | { type: 'auction:lot'; lot: AuctionLotState; isNewSet: boolean; seq: number }
  | { type: 'auction:bid'; lot: AuctionLotState; bidderTeamId: TeamId; amountLakhs: number; isOpening: boolean; seq: number }
  | { type: 'auction:resolved'; lot: AuctionLotState; teams: Record<TeamId, TeamState>; record: SoldRecord; seq: number }
  | { type: 'sledge:fired'; event: SledgeBroadcast }
  | { type: 'league:updated'; fixtures: LeagueFixture[]; seq: number };

export type ClientWsMessage =
  | { type: 'room:create'; clientId: string; name: string; characterId: string }
  | { type: 'room:join'; roomCode: string; clientId: string; name: string; characterId: string }
  | { type: 'room:updateMember'; characterId?: string; name?: string; teamId?: TeamId | null; retainedIds?: string[] }
  | { type: 'auction:start' }
  | { type: 'auction:bid'; amountLakhs: number }
  | { type: 'auction:pass' }
  | { type: 'auction:skip' }
  | { type: 'sledge:send'; toTeamId: TeamId; lineId: string }
  | { type: 'league:start' }
  | { type: 'league:reportMatch'; fixture: LeagueFixture }
  | { type: 'league:simulateRemaining' };
