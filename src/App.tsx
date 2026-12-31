import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuctionHUD } from './components/AuctionHUD';
import { CharacterSelectScreen } from './components/CharacterSelectScreen';
import { LeagueScreen } from './components/LeagueScreen';
import { MatchOverlay } from './components/MatchOverlay';
import { ModeSelectScreen } from './components/ModeSelectScreen';
import { MultiplayerLobbyScreen } from './components/MultiplayerLobbyScreen';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PlayingXIModal } from './components/PlayingXIModal';
import { RefreshLockButton, RefreshLockToast } from './components/RefreshLockButton';
import { StudioIntroScreen } from './components/StudioIntroScreen';
import { TeamRetentionScreen } from './components/TeamRetentionScreen';
import { TrophyCeremonyOverlay } from './components/TrophyCeremonyOverlay';
import {
  canTeamBid,
  createInitialTeamsState,
  estimateAiValuation,
  formatPriceShort,
  getNextBidAmount,
  pickNextAiBidder,
} from './game/auctionEngine';
import { auctionAudio } from './game/audio';
import { CHARACTER_MAP, PLAYABLE_CHARACTERS } from './game/characters';
import { hindiHost, type CaptionPayload } from './game/hindiHost';
import {
  advanceBracketAfterMatch,
  buildKnockoutBracket,
  computeStandings,
  createLiveMatchPlan,
  generateLeagueSchedule,
  MATCH_DURATION_SECONDS,
  MAX_PLAYING_XI,
  sanitizePlayingXI,
  selectAutoPlayingXI,
  simulateFixtureResult,
  simulateKnockoutRound,
} from './game/leagueEngine';
import { getOrCreateClientId, MultiplayerClient } from './game/multiplayerClient';
import type { GameMode, RoomSnapshot, ServerWsMessage } from './game/multiplayerTypes';
import { AUCTION_SETS, buildOrderedShuffledPool, RETAINABLE_BY_TEAM } from './game/players';
import { loadQualityPreset, saveQualityPreset, type QualityPreset } from './game/quality';
import { pickRivalCounterSledge, SLEDGE_LINES } from './game/sledging';
import { TEAM_MAP, TEAMS } from './game/teams';
import { useRefreshLock } from './game/useRefreshLock';
import type {
  AppScreen,
  AuctionLotState,
  CameraPreset,
  CricketPlayer,
  KnockoutBracket,
  KnockoutMatch,
  LeagueFixture,
  LiveMatchPlan,
  MatchOverBeat,
  PlayableCharacter,
  SceneBroadcastPayload,
  SledgeEvent,
  SoldRecord,
  TeamId,
  TeamState,
} from './game/types';
import { mountAuctionHallScene, type AuctionHallController } from './scene/buildAuctionHall';
import {
  mountStadiumScene,
  type StadiumController,
  type StadiumWeather,
} from './scene/buildStadium';
import {
  mountTrophyCeremonyScene,
  type CeremonyPhase,
  type TrophyCeremonyController,
} from './scene/buildTrophyCeremony';
import type { TimeOfDay } from './scene/pbrTextures';

const BID_TIMER_SECONDS = 3.0;
const GOING_ONCE_SECONDS = 1.2;
const GOING_TWICE_SECONDS = 1.0;
const POST_LOT_HOLD_SECONDS = 1.2;

function buildValuationMap(
  teams: Record<TeamId, TeamState>,
  player: CricketPlayer,
  seedMap: Record<TeamId, number>,
): Record<TeamId, number> {
  const out = {} as Record<TeamId, number>;
  for (const t of TEAMS) {
    out[t.id] = estimateAiValuation(t.id, teams[t.id], player, seedMap[t.id] ?? 1);
  }
  return out;
}

function makeSeedMap(): Record<TeamId, number> {
  const m = {} as Record<TeamId, number>;
  for (const t of TEAMS) {
    m[t.id] = 0.8 + Math.random() * 0.42;
  }
  return m;
}

function makeLotState(player: CricketPlayer, playerIndex: number): AuctionLotState {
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

function buildBroadcastPayload(
  lot: AuctionLotState,
  teams: Record<TeamId, TeamState>,
  soldRecords: SoldRecord[],
  playerTeamId: TeamId,
): SceneBroadcastPayload {
  const lead = lot.leadingTeamId ? TEAM_MAP[lot.leadingTeamId] : null;
  const recent = soldRecords.slice(-5).reverse().map((r) => {
    const wt = r.winnerTeamId ? TEAM_MAP[r.winnerTeamId] : null;
    return {
      name: r.player.name,
      teamAbbr: wt ? wt.shortName : 'UNSOLD',
      teamColor: wt ? wt.primaryColor : '#64748b',
      priceText: r.winnerTeamId ? formatPriceShort(r.finalPriceLakhs) : '—',
      sold: r.winnerTeamId !== null,
    };
  });

  return {
    playerName: lot.player.name,
    role: lot.player.role,
    category: lot.player.category,
    country: lot.player.country,
    setName: lot.player.set,
    setNumber: lot.player.setNumber,
    totalSets: AUCTION_SETS.length,
    rating: lot.player.rating,
    basePriceText: formatPriceShort(lot.player.basePriceLakhs),
    currentBidText: formatPriceShort(lot.currentBidLakhs),
    leadingTeamName: lead ? lead.name : 'No Bids Yet',
    leadingTeamAbbr: lead ? lead.shortName : 'OPEN',
    leadingTeamColor: lead ? lead.primaryColor : '#d4af37',
    stage: lot.stage,
    timerRatio: Math.max(0, Math.min(1, lot.timerSeconds / Math.max(0.1, lot.timerMaxSeconds))),
    statLine: `${lot.player.primaryStatLabel}: ${lot.player.primaryStatValue}  ·  ${lot.player.secondaryStatLabel}: ${lot.player.secondaryStatValue}`,
    recentSold: recent,
    purses: TEAMS.map((t) => ({
      teamId: t.id,
      abbr: t.shortName,
      color: t.primaryColor,
      purseText: formatPriceShort(teams[t.id].purseLakhs),
      squadCount: teams[t.id].squad.length,
    })),
    activeBidTeamId: lot.leadingTeamId,
    winnerTeamId: lot.stage === 'sold' ? lot.leadingTeamId : null,
    playerTeamId,
  };
}

export function App() {
  const [gameMode, setGameMode] = useState<GameMode>('offline');
  const [screen, setScreen] = useState<AppScreen>('intro');
  const [character, setCharacter] = useState<PlayableCharacter>(PLAYABLE_CHARACTERS[0]);
  const [playerTeamId, setPlayerTeamId] = useState<TeamId>('MI');
  const [qualityPreset, setQualityPreset] = useState<QualityPreset>(() => loadQualityPreset());
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('hall');
  const [muted, setMuted] = useState(false);
  const [hostEnabled, setHostEnabled] = useState<boolean>(() => hindiHost.isEnabled());
  const [hostCaption, setHostCaption] = useState<CaptionPayload | null>(null);

  // Multiplayer room state
  const [mpSnapshot, setMpSnapshot] = useState<RoomSnapshot | null>(null);
  const [mpClientId, setMpClientId] = useState<string>(() => getOrCreateClientId());
  const [mpConnected, setMpConnected] = useState(false);
  const [mpConnecting, setMpConnecting] = useState(false);
  const [mpError, setMpError] = useState<string | null>(null);
  const [mpPassedLotIndex, setMpPassedLotIndex] = useState<number>(-1);

  // Offline & shared auction view state
  const {
    locked: refreshLocked,
    toggleLock: handleToggleRefreshLock,
    notice: refreshLockNotice,
  } = useRefreshLock();
  const [pool, setPool] = useState<CricketPlayer[]>([]);
  const [teams, setTeams] = useState<Record<TeamId, TeamState>>(() => createInitialTeamsState());
  const [lot, setLot] = useState<AuctionLotState | null>(null);
  const [soldRecords, setSoldRecords] = useState<SoldRecord[]>([]);
  const [activeSledge, setActiveSledge] = useState<SledgeEvent | null>(null);

  // League & Match state
  const [fixtures, setFixtures] = useState<LeagueFixture[]>([]);
  const [bracket, setBracket] = useState<KnockoutBracket | null>(null);
  const [playingXiByTeam, setPlayingXiByTeam] = useState<Partial<Record<TeamId, string[]>>>({});
  const [captainByTeam, setCaptainByTeam] = useState<Partial<Record<TeamId, string | null>>>({});
  const [viceCaptainByTeam, setViceCaptainByTeam] = useState<
    Partial<Record<TeamId, string | null>>
  >({});
  const [playingXiMode, setPlayingXiMode] = useState<'auto' | 'manual'>('auto');
  const [showPlayingXIModal, setShowPlayingXIModal] = useState(false);
  const [activePlan, setActivePlan] = useState<LiveMatchPlan | null>(null);
  const [matchBeatIndex, setMatchBeatIndex] = useState(0);
  const [matchElapsed, setMatchElapsed] = useState(0);
  const [matchPaused, setMatchPaused] = useState(false);
  const [matchFinished, setMatchFinished] = useState(false);
  const [stadiumTimeOfDay, setStadiumTimeOfDay] = useState<TimeOfDay>('night');
  const [stadiumWeather, setStadiumWeather] = useState<StadiumWeather>('clear');
  const [ceremonyPhase, setCeremonyPhase] = useState<CeremonyPhase>('walk');

  // Refs for stable timers, WS client & 3D scene controllers
  const hallContainerRef = useRef<HTMLDivElement | null>(null);
  const hallCtrlRef = useRef<AuctionHallController | null>(null);
  const stadiumContainerRef = useRef<HTMLDivElement | null>(null);
  const stadiumCtrlRef = useRef<StadiumController | null>(null);
  const ceremonyContainerRef = useRef<HTMLDivElement | null>(null);
  const ceremonyCtrlRef = useRef<TrophyCeremonyController | null>(null);
  const mpClientRef = useRef<MultiplayerClient | null>(null);
  const bracketRef = useRef<KnockoutBracket | null>(null);
  const activeKoMatchRef = useRef<KnockoutMatch | null>(null);

  const screenRef = useRef<AppScreen>(screen);
  const gameModeRef = useRef<GameMode>(gameMode);
  const playerTeamIdRef = useRef<TeamId>(playerTeamId);
  const characterIdRef = useRef<string>(character.id);
  const fixturesRef = useRef<LeagueFixture[]>(fixtures);
  const playingXiByTeamRef = useRef<Partial<Record<TeamId, string[]>>>(playingXiByTeam);
  const openedXiPromptForLeagueRef = useRef<boolean>(false);
  const poolRef = useRef<CricketPlayer[]>([]);
  const teamsRef = useRef<Record<TeamId, TeamState>>(teams);
  const lotRef = useRef<AuctionLotState | null>(null);
  const soldRef = useRef<SoldRecord[]>([]);
  const seedMapRef = useRef<Record<TeamId, number>>(makeSeedMap());
  const nextAiBidAtRef = useRef<number>(0);
  const lastAnnouncedSetRef = useRef<number>(0);
  const lastEventSeqRef = useRef<number>(0);
  const sledgeSeqRef = useRef<number>(1);
  const sledgeTimerRef = useRef<number | null>(null);
  const replyTimerRef = useRef<number | null>(null);
  const lotLockRef = useRef<boolean>(false);

  useEffect(() => {
    playingXiByTeamRef.current = playingXiByTeam;
  }, [playingXiByTeam]);

  useEffect(() => {
    bracketRef.current = bracket;
  }, [bracket]);

  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);
  useEffect(() => {
    gameModeRef.current = gameMode;
  }, [gameMode]);
  useEffect(() => {
    playerTeamIdRef.current = playerTeamId;
  }, [playerTeamId]);
  useEffect(() => {
    characterIdRef.current = character.id;
  }, [character.id]);
  useEffect(() => {
    fixturesRef.current = fixtures;
  }, [fixtures]);
  useEffect(() => {
    poolRef.current = pool;
  }, [pool]);
  useEffect(() => {
    teamsRef.current = teams;
  }, [teams]);
  useEffect(() => {
    lotRef.current = lot;
  }, [lot]);
  useEffect(() => {
    soldRef.current = soldRecords;
  }, [soldRecords]);

  // Subscribe to Sheru Bhai & rival sledge captions
  useEffect(() => {
    hindiHost.subscribeCaption(setHostCaption);
    return () => {
      hindiHost.subscribeCaption(null);
      hindiHost.stop();
      mpClientRef.current?.disconnect();
      if (sledgeTimerRef.current) window.clearTimeout(sledgeTimerRef.current);
      if (replyTimerRef.current) window.clearTimeout(replyTimerRef.current);
    };
  }, []);

  // Push structural broadcast updates to 3D hall LED screens
  useEffect(() => {
    if (screen !== 'auction' || !lot || !hallCtrlRef.current) return;
    hallCtrlRef.current.updateBroadcast(
      buildBroadcastPayload(lot, teams, soldRecords, playerTeamId),
    );
  }, [screen, lot, teams, soldRecords, playerTeamId]);

  const hasLot = Boolean(lot);

  // Mount / dispose 3D Auction Hall scene
  useEffect(() => {
    if (screen !== 'auction' || !hasLot || !hallContainerRef.current) return;
    const ctrl = mountAuctionHallScene(
      hallContainerRef.current,
      playerTeamId,
      character,
      qualityPreset,
    );
    hallCtrlRef.current = ctrl;
    ctrl.setCameraPreset(cameraPreset);
    if (lotRef.current) {
      ctrl.updateBroadcast(
        buildBroadcastPayload(lotRef.current, teamsRef.current, soldRef.current, playerTeamId),
      );
    }

    return () => {
      ctrl.dispose();
      hallCtrlRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, hasLot, playerTeamId, character]);

  // Mount / dispose 3D Stadium scene
  useEffect(() => {
    if (screen !== 'match' || !activePlan || !stadiumContainerRef.current) return;
    const home = TEAM_MAP[activePlan.firstBattingTeamId];
    const away = TEAM_MAP[activePlan.secondBattingTeamId];
    const ctrl = mountStadiumScene(stadiumContainerRef.current, home, away, qualityPreset);
    ctrl.setTimeOfDay(stadiumTimeOfDay);
    ctrl.setWeather(stadiumWeather);
    stadiumCtrlRef.current = ctrl;

    return () => {
      ctrl.dispose();
      stadiumCtrlRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, activePlan]);

  // Mount / dispose 3D Trophy Ceremony scene
  useEffect(() => {
    if (screen !== 'ceremony' || !ceremonyContainerRef.current) return;
    const team = TEAM_MAP[playerTeamId];
    const ctrl = mountTrophyCeremonyScene(
      ceremonyContainerRef.current,
      team,
      qualityPreset,
      ({ phase }) => {
        setCeremonyPhase(phase);
        if (phase === 'celebrate') {
          auctionAudio.playTrophyFanfare();
        }
      },
    );
    ceremonyCtrlRef.current = ctrl;
    auctionAudio.playTrophyFanfare();

    return () => {
      ctrl.dispose();
      ceremonyCtrlRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, playerTeamId]);

  // Update quality live without recreating scene
  const handleChangeQuality = useCallback((preset: QualityPreset) => {
    setQualityPreset(preset);
    saveQualityPreset(preset);
    hallCtrlRef.current?.setQuality(preset);
    stadiumCtrlRef.current?.setQuality(preset);
    ceremonyCtrlRef.current?.setQuality(preset);
  }, []);

  const handleCycleTimeOfDay = useCallback(() => {
    const order: TimeOfDay[] = ['night', 'golden', 'dusk', 'sunrise'];
    setStadiumTimeOfDay((prev) => {
      const next = order[(order.indexOf(prev) + 1) % order.length];
      stadiumCtrlRef.current?.setTimeOfDay(next);
      return next;
    });
  }, []);

  const handleCycleWeather = useCallback(() => {
    const order: StadiumWeather[] = ['clear', 'rain', 'fog'];
    setStadiumWeather((prev) => {
      const next = order[(order.indexOf(prev) + 1) % order.length];
      stadiumCtrlRef.current?.setWeather(next);
      return next;
    });
  }, []);

  const handleChangeCamera = useCallback((preset: CameraPreset) => {
    setCameraPreset(preset);
    hallCtrlRef.current?.setCameraPreset(preset);
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      auctionAudio.setMuted(next);
      hindiHost.setMuted(next);
      return next;
    });
  }, []);

  const handleToggleHost = useCallback(() => {
    setHostEnabled((prev) => {
      const next = !prev;
      hindiHost.setEnabled(next);
      return next;
    });
  }, []);

  // Announce a new lot (single seamless take when crossing into a new set 1..33)
  const announceCurrentLot = useCallback((player: CricketPlayer) => {
    const isNewSet = player.setNumber !== lastAnnouncedSetRef.current;
    if (isNewSet) {
      lastAnnouncedSetRef.current = player.setNumber;
      hindiHost.announceSetAndLot(player);
    } else {
      hindiHost.announceLot(player, false);
    }
  }, []);

  // ── Multiplayer WebSocket Message Handler (Idempotent) ──
  const handleServerMessage = useCallback(
    (msg: ServerWsMessage) => {
      if (msg.type === 'room:error') {
        setMpConnecting(false);
        setMpError(msg.message);
        return;
      }

      if (msg.type === 'room:state') {
        const snap = msg.snapshot;
        setMpConnecting(false);
        setMpError(null);
        setMpSnapshot(snap);
        setMpClientId(msg.yourClientId);

        const me = snap.members.find((m) => m.clientId === msg.yourClientId);
        if (me?.teamId) setPlayerTeamId(me.teamId);
        if (me?.characterId) {
          const foundChar = CHARACTER_MAP.get(me.characterId);
          if (foundChar) setCharacter(foundChar);
        }

        // Save room code so reconnect automatically rejoins
        mpClientRef.current?.updateReconnectRoom({
          type: 'room:join',
          roomCode: snap.roomCode,
          clientId: msg.yourClientId,
          name: me?.name ?? 'Player',
          characterId: me?.characterId ?? characterIdRef.current,
        });

        // Update shared authoritative state
        teamsRef.current = snap.teams;
        soldRef.current = snap.soldRecords;
        setTeams(snap.teams);
        setSoldRecords(snap.soldRecords);
        setFixtures(snap.fixtures);
        if (snap.lot) {
          lotRef.current = snap.lot;
          setLot(snap.lot);
        }

        if (snap.phase === 'lobby') {
          setScreen('lobby');
        } else if (snap.phase === 'auction') {
          if (screenRef.current !== 'auction') {
            lastAnnouncedSetRef.current = 0;
            setScreen('auction');
            if (snap.lot) {
              window.setTimeout(() => announceCurrentLot(snap.lot!.player), 450);
            }
          }
        } else if (snap.phase === 'league') {
          if (screenRef.current !== 'match') {
            setScreen('league');
            const myTeamId = me?.teamId ?? playerTeamIdRef.current;
            const myTeamState = snap.teams[myTeamId];
            if (myTeamState) {
              const existing = sanitizePlayingXI(
                myTeamState,
                playingXiByTeamRef.current[myTeamId],
              );
              if (existing.length === 0) {
                const autoIds = selectAutoPlayingXI(myTeamState);
                const nextMap = { ...playingXiByTeamRef.current, [myTeamId]: autoIds };
                playingXiByTeamRef.current = nextMap;
                setPlayingXiByTeam(nextMap);
                setPlayingXiMode('auto');
              }
            }
            if (!openedXiPromptForLeagueRef.current) {
              openedXiPromptForLeagueRef.current = true;
              setShowPlayingXIModal(true);
            }
          }
        }
        lastEventSeqRef.current = Math.max(lastEventSeqRef.current, snap.eventSeq);
        return;
      }

      if (msg.type === 'auction:timer') {
        const cur = lotRef.current;
        if (!cur || cur.playerIndex !== msg.playerIndex) return;
        const prevStage = cur.stage;
        const updated: AuctionLotState = {
          ...cur,
          timerSeconds: msg.timerSeconds,
          timerMaxSeconds: msg.timerMaxSeconds,
          stage: msg.stage,
        };
        lotRef.current = updated;
        setLot(updated);
        hallCtrlRef.current?.setTimer(
          Math.max(0, Math.min(1, msg.timerSeconds / Math.max(0.1, msg.timerMaxSeconds))),
          msg.stage,
        );
        if (prevStage !== msg.stage) {
          if (msg.stage === 'goingOnce') {
            auctionAudio.playWarningTick(false);
            hindiHost.announceGoingOnce(cur.leadingTeamId, cur.currentBidLakhs);
          } else if (msg.stage === 'goingTwice') {
            auctionAudio.playWarningTick(true);
            hindiHost.announceGoingTwice(cur.leadingTeamId, cur.currentBidLakhs);
          }
        }
        return;
      }

      if (msg.type === 'auction:lot') {
        if (msg.seq <= lastEventSeqRef.current) return;
        lastEventSeqRef.current = msg.seq;
        lotRef.current = msg.lot;
        setLot(msg.lot);
        setMpPassedLotIndex(-1);
        announceCurrentLot(msg.lot.player);
        return;
      }

      if (msg.type === 'auction:bid') {
        if (msg.seq <= lastEventSeqRef.current) return;
        lastEventSeqRef.current = msg.seq;
        lotRef.current = msg.lot;
        setLot(msg.lot);
        auctionAudio.playBid(msg.amountLakhs, msg.bidderTeamId === playerTeamIdRef.current);
        hallCtrlRef.current?.triggerBidFlash(msg.bidderTeamId);
        hindiHost.announceBid(msg.bidderTeamId, msg.amountLakhs, msg.isOpening);
        return;
      }

      if (msg.type === 'auction:resolved') {
        if (msg.seq <= lastEventSeqRef.current) return;
        lastEventSeqRef.current = msg.seq;
        lotRef.current = msg.lot;
        teamsRef.current = msg.teams;
        setLot(msg.lot);
        setTeams(msg.teams);
        setSoldRecords((prev) =>
          prev.some((r) => r.player.id === msg.record.player.id) ? prev : [...prev, msg.record],
        );
        if (msg.record.winnerTeamId) {
          hallCtrlRef.current?.triggerGavel(true);
          auctionAudio.playGavelSlam(true);
          hindiHost.announceSold(
            msg.record.player.name,
            msg.record.winnerTeamId,
            msg.record.finalPriceLakhs,
          );
        } else {
          hallCtrlRef.current?.triggerGavel(false);
          auctionAudio.playGavelSlam(false);
          hindiHost.announceUnsold(msg.record.player.name);
        }
        return;
      }

      if (msg.type === 'sledge:fired') {
        if (msg.event.seq <= lastEventSeqRef.current) return;
        lastEventSeqRef.current = msg.event.seq;
        setActiveSledge(msg.event);
        hallCtrlRef.current?.triggerSledge(msg.event.fromTeamId, msg.event.toTeamId);
        hindiHost.speakSledge(msg.event.fromTeamId, msg.event.hindiSpeech, msg.event.isReply);
        if (sledgeTimerRef.current) window.clearTimeout(sledgeTimerRef.current);
        sledgeTimerRef.current = window.setTimeout(() => setActiveSledge(null), 3500);
        return;
      }

      if (msg.type === 'league:updated') {
        if (msg.seq <= lastEventSeqRef.current) return;
        lastEventSeqRef.current = msg.seq;
        setFixtures(msg.fixtures);
      }
    },
    [announceCurrentLot],
  );

  // Ensure multiplayer WS connection helper
  const ensureMpClient = useCallback(() => {
    if (!mpClientRef.current) {
      const client = new MultiplayerClient();
      mpClientRef.current = client;
      client.connect(handleServerMessage, setMpConnected);
    }
    return mpClientRef.current;
  }, [handleServerMessage]);

  // Leave multiplayer room cleanly
  const leaveMultiplayer = useCallback(() => {
    hindiHost.stop();
    mpClientRef.current?.disconnect();
    mpClientRef.current = null;
    setMpSnapshot(null);
    setMpConnected(false);
    setMpConnecting(false);
    setMpError(null);
    setGameMode('offline');
    setBracket(null);
    bracketRef.current = null;
    activeKoMatchRef.current = null;
    setPlayingXiByTeam({});
    setCaptainByTeam({});
    setViceCaptainByTeam({});
    setPlayingXiMode('auto');
    setShowPlayingXIModal(false);
    playingXiByTeamRef.current = {};
    openedXiPromptForLeagueRef.current = false;
    lastEventSeqRef.current = 0;
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('room');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore history errors
    }
    setScreen('modeSelect');
  }, []);

  const handleCreateRoom = useCallback(
    (playerName: string) => {
      auctionAudio.unlock();
      setMpError(null);
      setMpConnecting(true);
      setGameMode('multiplayer');
      lastEventSeqRef.current = 0;
      const client = ensureMpClient();
      client.send({
        type: 'room:create',
        clientId: mpClientId,
        name: playerName,
        characterId: character.id,
      });
    },
    [character.id, ensureMpClient, mpClientId],
  );

  const handleJoinRoom = useCallback(
    (roomCode: string, playerName: string) => {
      auctionAudio.unlock();
      setMpError(null);
      setMpConnecting(true);
      setGameMode('multiplayer');
      lastEventSeqRef.current = 0;
      const client = ensureMpClient();
      client.send({
        type: 'room:join',
        roomCode,
        clientId: mpClientId,
        name: playerName,
        characterId: character.id,
      });
    },
    [character.id, ensureMpClient, mpClientId],
  );

  // ── OFFLINE: Confirm team & up to 4 retentions -> start fresh 225-player / 23-set auction ──
  const handleConfirmRetention = useCallback(
    (teamId: TeamId, userRetained: CricketPlayer[]) => {
      auctionAudio.unlock();
      const retainedByTeam: Partial<Record<TeamId, CricketPlayer[]>> = {};

      for (const t of TEAMS) {
        if (t.id === teamId) {
          retainedByTeam[t.id] = userRetained.slice(0, 4);
        } else {
          const options = RETAINABLE_BY_TEAM[t.id] ?? [];
          const count = 2 + Math.floor(Math.random() * 3);
          retainedByTeam[t.id] = options.slice(0, count);
        }
      }

      const freshTeams = createInitialTeamsState(retainedByTeam);
      const freshPool = buildOrderedShuffledPool();
      const firstLot = makeLotState(freshPool[0], 0);

      setPlayerTeamId(teamId);
      setTeams(freshTeams);
      setPool(freshPool);
      setSoldRecords([]);
      setLot(firstLot);
      setFixtures([]);
      setBracket(null);
      bracketRef.current = null;
      activeKoMatchRef.current = null;
      setPlayingXiByTeam({});
      setCaptainByTeam({});
      setViceCaptainByTeam({});
      setPlayingXiMode('auto');
      setShowPlayingXIModal(false);
      setActiveSledge(null);
      setCameraPreset('hall');

      teamsRef.current = freshTeams;
      playingXiByTeamRef.current = {};
      openedXiPromptForLeagueRef.current = false;
      poolRef.current = freshPool;
      soldRef.current = [];
      lotRef.current = firstLot;
      seedMapRef.current = makeSeedMap();
      lastAnnouncedSetRef.current = 0;
      nextAiBidAtRef.current = performance.now() + 550;
      lotLockRef.current = false;

      setScreen('auction');
      window.setTimeout(() => announceCurrentLot(freshPool[0]), 600);
    },
    [announceCurrentLot],
  );

  // OFFLINE: Move to next player or finish auction and open League
  const advanceToNextLot = useCallback(() => {
    const cur = lotRef.current;
    const allPlayers = poolRef.current;
    if (!cur) return;

    const nextIdx = cur.playerIndex + 1;
    if (nextIdx >= allPlayers.length) {
      const sched = generateLeagueSchedule();
      setFixtures(sched);
      const myTeamId = playerTeamIdRef.current;
      const autoIds = selectAutoPlayingXI(teamsRef.current[myTeamId]);
      const nextMap = { ...playingXiByTeamRef.current, [myTeamId]: autoIds };
      playingXiByTeamRef.current = nextMap;
      setPlayingXiByTeam(nextMap);
      setPlayingXiMode('auto');
      openedXiPromptForLeagueRef.current = true;
      setScreen('league');
      setShowPlayingXIModal(true);
      return;
    }

    const nextPlayer = allPlayers[nextIdx];
    const nextLot = makeLotState(nextPlayer, nextIdx);
    seedMapRef.current = makeSeedMap();
    lotRef.current = nextLot;
    lotLockRef.current = false;
    nextAiBidAtRef.current = performance.now() + 450;
    setLot(nextLot);
    announceCurrentLot(nextPlayer);
  }, [announceCurrentLot]);

  // OFFLINE: Apply a valid bid (user or AI)
  const applyOfflineBid = useCallback(
    (teamId: TeamId, amountLakhs: number) => {
      const cur = lotRef.current;
      if (!cur) return;
      if (cur.stage !== 'bidding' && cur.stage !== 'goingOnce' && cur.stage !== 'goingTwice') return;
      if (cur.leadingTeamId === teamId) return;

      const tState = teamsRef.current[teamId];
      if (!canTeamBid(tState, cur.player, amountLakhs)) return;

      const isOpening = cur.leadingTeamId === null;
      const next: AuctionLotState = {
        ...cur,
        currentBidLakhs: amountLakhs,
        leadingTeamId: teamId,
        stage: 'bidding',
        timerSeconds: BID_TIMER_SECONDS,
        timerMaxSeconds: BID_TIMER_SECONDS,
        lastBidderFlashTime: performance.now(),
        bidHistory: [...cur.bidHistory, { teamId, amountLakhs, timestamp: Date.now() }],
      };

      lotRef.current = next;
      nextAiBidAtRef.current = performance.now() + 350 + Math.random() * 450;
      setLot(next);

      auctionAudio.playBid(amountLakhs, teamId === playerTeamId);
      hallCtrlRef.current?.triggerBidFlash(teamId);
      hindiHost.announceBid(teamId, amountLakhs, isOpening);
    },
    [playerTeamId],
  );

  // User bid handler (routes to WebSocket server in multiplayer, local engine in offline)
  const handleUserBid = useCallback(
    (amountLakhs: number) => {
      auctionAudio.unlock();
      if (gameModeRef.current === 'multiplayer') {
        mpClientRef.current?.send({ type: 'auction:bid', amountLakhs });
      } else {
        applyOfflineBid(playerTeamId, amountLakhs);
      }
    },
    [applyOfflineBid, playerTeamId],
  );

  // User pass handler
  const handleUserPass = useCallback(() => {
    if (gameModeRef.current === 'multiplayer') {
      if (lotRef.current) setMpPassedLotIndex(lotRef.current.playerIndex);
      mpClientRef.current?.send({ type: 'auction:pass' });
      return;
    }
    const cur = lotRef.current;
    if (!cur) return;
    const next: AuctionLotState = {
      ...cur,
      playerPassed: true,
      timerSeconds: Math.min(cur.timerSeconds, 0.7),
    };
    lotRef.current = next;
    setLot(next);
  }, []);

  // Skip current player immediately: NEVER goes to our team; sells to another team at its highest value
  const handleSkipPlayer = useCallback(() => {
    if (gameModeRef.current === 'multiplayer') {
      mpClientRef.current?.send({ type: 'auction:skip' });
      return;
    }
    const cur = lotRef.current;
    if (!cur || lotLockRef.current) return;
    lotLockRef.current = true;

    const minFloor = Math.max(
      cur.player.basePriceLakhs,
      cur.leadingTeamId && cur.leadingTeamId !== playerTeamId ? cur.currentBidLakhs : 0,
    );
    const valMap = buildValuationMap(teamsRef.current, cur.player, seedMapRef.current);

    let winner: TeamId | null = null;
    let bestPrice = 0;

    // Pass 1: find rival team with highest fair valuation (must meet floor & remain affordable)
    for (const t of TEAMS) {
      if (t.id === playerTeamId) continue;
      const st = teamsRef.current[t.id];
      if (!st) continue;
      const affordableMax = Math.floor(st.purseLakhs / 5) * 5;
      const desired = Math.min(affordableMax, Math.max(0, valMap[t.id] ?? 0));
      if (desired >= minFloor && canTeamBid(st, cur.player, desired) && desired > bestPrice) {
        winner = t.id;
        bestPrice = desired;
      }
    }

    // Pass 2: if no rival's valuation met floor, still award to the highest-capable rival team
    if (!winner) {
      let fallbackScore = -1;
      for (const t of TEAMS) {
        if (t.id === playerTeamId) continue;
        const st = teamsRef.current[t.id];
        if (!st || !canTeamBid(st, cur.player, minFloor)) continue;
        const affordableMax = Math.floor(st.purseLakhs / 5) * 5;
        const price = Math.min(affordableMax, Math.max(minFloor, valMap[t.id] ?? 0));
        if (price > fallbackScore) {
          fallbackScore = price;
          winner = t.id;
          bestPrice = price;
        }
      }
    }

    if (winner && bestPrice > 0) {
      const nextTeams = { ...teamsRef.current };
      const wt = nextTeams[winner];
      nextTeams[winner] = {
        ...wt,
        purseLakhs: Math.max(0, wt.purseLakhs - bestPrice),
        squad: [...wt.squad, { player: cur.player, priceLakhs: bestPrice }],
      };
      teamsRef.current = nextTeams;
      setTeams(nextTeams);
      const soldLot: AuctionLotState = {
        ...cur,
        leadingTeamId: winner,
        currentBidLakhs: bestPrice,
        stage: 'sold',
        timerSeconds: POST_LOT_HOLD_SECONDS,
        timerMaxSeconds: POST_LOT_HOLD_SECONDS,
      };
      lotRef.current = soldLot;
      setLot(soldLot);
      setSoldRecords((prev) => [
        ...prev,
        { player: cur.player, winnerTeamId: winner, finalPriceLakhs: bestPrice },
      ]);
      hallCtrlRef.current?.triggerGavel(true);
      auctionAudio.playGavelSlam(true);
      hindiHost.announceSold(cur.player.name, winner, bestPrice);
    } else {
      const unsoldLot: AuctionLotState = {
        ...cur,
        leadingTeamId: null,
        stage: 'unsold',
        timerSeconds: POST_LOT_HOLD_SECONDS,
        timerMaxSeconds: POST_LOT_HOLD_SECONDS,
      };
      lotRef.current = unsoldLot;
      setLot(unsoldLot);
      setSoldRecords((prev) => [
        ...prev,
        { player: cur.player, winnerTeamId: null, finalPriceLakhs: 0 },
      ]);
      hallCtrlRef.current?.triggerGavel(false);
      auctionAudio.playGavelSlam(false);
      hindiHost.announceUnsold(cur.player.name);
    }

    window.setTimeout(() => advanceToNextLot(), 450);
  }, [advanceToNextLot, playerTeamId]);

  // Hindi Sledge handler (shared live with all friends in multiplayer!)
  const handleSledge = useCallback(
    (toTeamId: TeamId, lineId: string) => {
      auctionAudio.unlock();
      if (gameModeRef.current === 'multiplayer') {
        mpClientRef.current?.send({ type: 'sledge:send', toTeamId, lineId });
        return;
      }

      const chosen = SLEDGE_LINES.find((l) => l.id === lineId) ?? SLEDGE_LINES[0];
      const evt: SledgeEvent = {
        id: sledgeSeqRef.current++,
        fromTeamId: playerTeamId,
        toTeamId,
        text: chosen.text,
        isReply: false,
      };
      setActiveSledge(evt);
      hallCtrlRef.current?.triggerSledge(playerTeamId, toTeamId);
      hindiHost.speakSledge(playerTeamId, chosen.hindiSpeech, false);

      if (sledgeTimerRef.current) window.clearTimeout(sledgeTimerRef.current);
      if (replyTimerRef.current) window.clearTimeout(replyTimerRef.current);

      replyTimerRef.current = window.setTimeout(() => {
        const replyLine = pickRivalCounterSledge(chosen.text);
        const replyEvt: SledgeEvent = {
          id: sledgeSeqRef.current++,
          fromTeamId: toTeamId,
          toTeamId: playerTeamId,
          text: replyLine.text,
          isReply: true,
        };
        setActiveSledge(replyEvt);
        hallCtrlRef.current?.triggerSledge(toTeamId, playerTeamId);
        hindiHost.speakSledge(toTeamId, replyLine.hindiSpeech, true);

        sledgeTimerRef.current = window.setTimeout(() => {
          setActiveSledge(null);
        }, 3400);
      }, 2400);
    },
    [playerTeamId],
  );

  // OFFLINE ONLY: Main live auction countdown & AI bidding loop (150ms lightweight tick)
  useEffect(() => {
    if (screen !== 'auction' || gameMode === 'multiplayer') return;

    const timer = window.setInterval(() => {
      const cur = lotRef.current;
      if (!cur || lotLockRef.current) return;

      const now = performance.now();
      const dt = 0.15;

      const ratio = Math.max(0, Math.min(1, cur.timerSeconds / Math.max(0.1, cur.timerMaxSeconds)));
      hallCtrlRef.current?.setTimer(ratio, cur.stage);

      if (
        (cur.stage === 'bidding' || cur.stage === 'goingOnce' || cur.stage === 'goingTwice') &&
        now >= nextAiBidAtRef.current
      ) {
        const nextAmt = getNextBidAmount(
          cur.currentBidLakhs,
          cur.leadingTeamId,
          cur.player.basePriceLakhs,
        );
        const valMap = buildValuationMap(teamsRef.current, cur.player, seedMapRef.current);
        const aiBidder = pickNextAiBidder(
          teamsRef.current,
          playerTeamId,
          cur.leadingTeamId,
          cur.player,
          nextAmt,
          valMap,
        );
        if (aiBidder) {
          applyOfflineBid(aiBidder, nextAmt);
          return;
        }
        nextAiBidAtRef.current = now + 450;
      }

      const remaining = cur.timerSeconds - dt;
      if (remaining > 0) {
        const updated: AuctionLotState = { ...cur, timerSeconds: remaining };
        lotRef.current = updated;
        setLot(updated);
        return;
      }

      if (cur.stage === 'bidding') {
        if (!cur.leadingTeamId && cur.playerPassed) {
          const unsold: AuctionLotState = {
            ...cur,
            stage: 'unsold',
            timerSeconds: POST_LOT_HOLD_SECONDS,
            timerMaxSeconds: POST_LOT_HOLD_SECONDS,
          };
          lotRef.current = unsold;
          setLot(unsold);
          setSoldRecords((prev) => [
            ...prev,
            { player: cur.player, winnerTeamId: null, finalPriceLakhs: 0 },
          ]);
          hallCtrlRef.current?.triggerGavel(false);
          auctionAudio.playGavelSlam(false);
          hindiHost.announceUnsold(cur.player.name);
          return;
        }
        const g1: AuctionLotState = {
          ...cur,
          stage: 'goingOnce',
          timerSeconds: GOING_ONCE_SECONDS,
          timerMaxSeconds: GOING_ONCE_SECONDS,
        };
        lotRef.current = g1;
        setLot(g1);
        auctionAudio.playWarningTick(false);
        hindiHost.announceGoingOnce(cur.leadingTeamId, cur.currentBidLakhs);
      } else if (cur.stage === 'goingOnce') {
        const g2: AuctionLotState = {
          ...cur,
          stage: 'goingTwice',
          timerSeconds: GOING_TWICE_SECONDS,
          timerMaxSeconds: GOING_TWICE_SECONDS,
        };
        lotRef.current = g2;
        setLot(g2);
        auctionAudio.playWarningTick(true);
        hindiHost.announceGoingTwice(cur.leadingTeamId, cur.currentBidLakhs);
      } else if (cur.stage === 'goingTwice') {
        if (cur.leadingTeamId) {
          const winner = cur.leadingTeamId;
          const nextTeams = { ...teamsRef.current };
          const wt = nextTeams[winner];
          nextTeams[winner] = {
            ...wt,
            purseLakhs: Math.max(0, wt.purseLakhs - cur.currentBidLakhs),
            squad: [...wt.squad, { player: cur.player, priceLakhs: cur.currentBidLakhs }],
          };
          teamsRef.current = nextTeams;
          setTeams(nextTeams);
          setSoldRecords((prev) => [
            ...prev,
            { player: cur.player, winnerTeamId: winner, finalPriceLakhs: cur.currentBidLakhs },
          ]);
          const soldState: AuctionLotState = {
            ...cur,
            stage: 'sold',
            timerSeconds: POST_LOT_HOLD_SECONDS,
            timerMaxSeconds: POST_LOT_HOLD_SECONDS,
          };
          lotRef.current = soldState;
          setLot(soldState);
          hallCtrlRef.current?.triggerGavel(true);
          auctionAudio.playGavelSlam(true);
          hindiHost.announceSold(cur.player.name, winner, cur.currentBidLakhs);
        } else {
          setSoldRecords((prev) => [
            ...prev,
            { player: cur.player, winnerTeamId: null, finalPriceLakhs: 0 },
          ]);
          const unsoldState: AuctionLotState = {
            ...cur,
            stage: 'unsold',
            timerSeconds: POST_LOT_HOLD_SECONDS,
            timerMaxSeconds: POST_LOT_HOLD_SECONDS,
          };
          lotRef.current = unsoldState;
          setLot(unsoldState);
          hallCtrlRef.current?.triggerGavel(false);
          auctionAudio.playGavelSlam(false);
          hindiHost.announceUnsold(cur.player.name);
        }
      } else if (cur.stage === 'sold' || cur.stage === 'unsold') {
        advanceToNextLot();
      }
    }, 150);

    return () => window.clearInterval(timer);
  }, [screen, gameMode, playerTeamId, applyOfflineBid, advanceToNextLot]);

  // Enter League (host sends league:start in multiplayer; local fast-sim in offline)
  const handleStartLeague = useCallback(() => {
    hindiHost.stop();
    if (gameModeRef.current === 'multiplayer') {
      mpClientRef.current?.send({ type: 'league:start' });
      return;
    }

    const curIdx = lotRef.current?.playerIndex ?? 0;
    const allPlayers = poolRef.current;
    const nextTeams = { ...teamsRef.current };
    const newRecords: SoldRecord[] = [...soldRef.current];

    for (let i = curIdx; i < allPlayers.length; i++) {
      const p = allPlayers[i];
      if (newRecords.some((r) => r.player.id === p.id)) continue;

      const seeds = makeSeedMap();
      const valMap = buildValuationMap(nextTeams, p, seeds);
      let bestTeam: TeamId | null = null;
      let bestBid = 0;

      for (const t of TEAMS) {
        const cap = valMap[t.id] ?? 0;
        if (cap >= p.basePriceLakhs && canTeamBid(nextTeams[t.id], p, cap) && cap > bestBid) {
          bestBid = cap;
          bestTeam = t.id;
        }
      }

      if (bestTeam) {
        const finalPrice = Math.max(
          p.basePriceLakhs,
          Math.min(nextTeams[bestTeam].purseLakhs, Math.round((bestBid * 0.85) / 5) * 5),
        );
        const bt = nextTeams[bestTeam];
        nextTeams[bestTeam] = {
          ...bt,
          purseLakhs: Math.max(0, bt.purseLakhs - finalPrice),
          squad: [...bt.squad, { player: p, priceLakhs: finalPrice }],
        };
        newRecords.push({ player: p, winnerTeamId: bestTeam, finalPriceLakhs: finalPrice });
      } else {
        newRecords.push({ player: p, winnerTeamId: null, finalPriceLakhs: 0 });
      }
    }

    teamsRef.current = nextTeams;
    soldRef.current = newRecords;
    setTeams(nextTeams);
    setSoldRecords(newRecords);

    if (fixtures.length === 0) {
      setFixtures(generateLeagueSchedule());
    }
    const myTeamId = playerTeamIdRef.current;
    const existing = sanitizePlayingXI(nextTeams[myTeamId], playingXiByTeamRef.current[myTeamId]);
    if (existing.length === 0) {
      const autoIds = selectAutoPlayingXI(nextTeams[myTeamId]);
      const nextMap = { ...playingXiByTeamRef.current, [myTeamId]: autoIds };
      playingXiByTeamRef.current = nextMap;
      setPlayingXiByTeam(nextMap);
      setPlayingXiMode('auto');
    }
    openedXiPromptForLeagueRef.current = true;
    setScreen('league');
    setShowPlayingXIModal(true);
  }, [fixtures.length]);

  const standings = useMemo(() => computeStandings(fixtures), [fixtures]);

  // Build Top-4 Page Playoff bracket automatically once all 14 league games finish
  useEffect(() => {
    if (fixtures.length === 0) return;
    const myUnplayed = fixtures.some(
      (f) => !f.played && (f.homeTeamId === playerTeamId || f.awayTeamId === playerTeamId),
    );
    if (myUnplayed) return;
    if (bracketRef.current) return;

    // Ensure all remaining AI league matches are simulated first so final standings are exact
    const hasAiUnplayed = fixtures.some((f) => !f.played);
    if (hasAiUnplayed && gameModeRef.current === 'offline') {
      const finalized = fixtures.map((f) =>
        f.played
          ? f
          : simulateFixtureResult(
              f,
              teamsRef.current,
              playingXiByTeamRef.current,
              [playerTeamIdRef.current],
            ),
      );
      setFixtures(finalized);
      const nextBracket = buildKnockoutBracket(computeStandings(finalized));
      bracketRef.current = nextBracket;
      setBracket(nextBracket);
      return;
    }

    const nextBracket = buildKnockoutBracket(computeStandings(fixtures));
    bracketRef.current = nextBracket;
    setBracket(nextBracket);
  }, [fixtures, playerTeamId]);

  const handlePlayKnockoutMatch = useCallback(
    (koMatch: KnockoutMatch) => {
      if (!koMatch.homeTeamId || !koMatch.awayTeamId) return;
      let xiMap = playingXiByTeamRef.current;
      const myClean = sanitizePlayingXI(teamsRef.current[playerTeamId], xiMap[playerTeamId]);
      if (myClean.length === 0) {
        const autoIds = selectAutoPlayingXI(teamsRef.current[playerTeamId]);
        xiMap = { ...xiMap, [playerTeamId]: autoIds };
        playingXiByTeamRef.current = xiMap;
        setPlayingXiByTeam(xiMap);
        setPlayingXiMode('auto');
      }

      const humanIds: TeamId[] =
        gameModeRef.current === 'multiplayer' && mpSnapshot
          ? mpSnapshot.members.map((m) => m.teamId).filter((id): id is TeamId => Boolean(id))
          : [playerTeamId];

      const pseudoFixture: LeagueFixture = {
        id: koMatch.id,
        round:
          koMatch.stage === 'qualifier1' || koMatch.stage === 'eliminator'
            ? 15
            : koMatch.stage === 'qualifier2'
              ? 16
              : 17,
        homeTeamId: koMatch.homeTeamId,
        awayTeamId: koMatch.awayTeamId,
        played: false,
      };
      activeKoMatchRef.current = koMatch;
      auctionAudio.unlock();
      const plan = createLiveMatchPlan(pseudoFixture, teamsRef.current, xiMap, humanIds);
      setActivePlan(plan);
      setMatchBeatIndex(0);
      setMatchElapsed(0);
      setMatchPaused(false);
      setMatchFinished(false);
      setScreen('match');
    },
    [playerTeamId, mpSnapshot],
  );

  const handleSimulateKnockoutRound = useCallback(() => {
    const cur = bracketRef.current;
    if (!cur || cur.stage === 'complete') return;
    const humanIds: TeamId[] =
      gameModeRef.current === 'multiplayer' && mpSnapshot
        ? mpSnapshot.members.map((m) => m.teamId).filter((id): id is TeamId => Boolean(id))
        : [playerTeamIdRef.current];
    const next = simulateKnockoutRound(
      cur,
      teamsRef.current,
      playingXiByTeamRef.current,
      humanIds,
    );
    bracketRef.current = next;
    setBracket(next);
  }, [mpSnapshot]);

  // Launch my team's next 1-minute live stadium match
  const handlePlayNextMatch = useCallback(() => {
    const nextFixture = fixtures
      .filter((f) => !f.played && (f.homeTeamId === playerTeamId || f.awayTeamId === playerTeamId))
      .sort((a, b) => a.round - b.round)[0];
    if (!nextFixture) return;

    activeKoMatchRef.current = null;
    let xiMap = playingXiByTeamRef.current;
    const myClean = sanitizePlayingXI(teamsRef.current[playerTeamId], xiMap[playerTeamId]);
    if (myClean.length === 0) {
      const autoIds = selectAutoPlayingXI(teamsRef.current[playerTeamId]);
      xiMap = { ...xiMap, [playerTeamId]: autoIds };
      playingXiByTeamRef.current = xiMap;
      setPlayingXiByTeam(xiMap);
      setPlayingXiMode('auto');
    }

    const humanIds: TeamId[] =
      gameModeRef.current === 'multiplayer' && mpSnapshot
        ? mpSnapshot.members.map((m) => m.teamId).filter((id): id is TeamId => Boolean(id))
        : [playerTeamId];

    auctionAudio.unlock();
    const plan = createLiveMatchPlan(nextFixture, teamsRef.current, xiMap, humanIds);
    setActivePlan(plan);
    setMatchBeatIndex(0);
    setMatchElapsed(0);
    setMatchPaused(false);
    setMatchFinished(false);
    setScreen('match');
  }, [fixtures, playerTeamId, mpSnapshot]);

  // Commit finished match result (knockout bracket OR league round)
  const commitPlanAndRound = useCallback(
    (plan: LiveMatchPlan) => {
      const koMatch = activeKoMatchRef.current;
      if (koMatch && bracketRef.current) {
        const loser =
          plan.winnerTeamId === koMatch.homeTeamId
            ? koMatch.awayTeamId ?? undefined
            : koMatch.homeTeamId ?? undefined;
        const completed: KnockoutMatch = {
          ...koMatch,
          played: true,
          firstInnings: plan.firstInnings,
          secondInnings: plan.secondInnings,
          winnerTeamId: plan.winnerTeamId,
          loserTeamId: loser,
          marginText: plan.marginText,
        };
        const nextBracket = advanceBracketAfterMatch(
          bracketRef.current,
          completed,
          teamsRef.current,
          playingXiByTeamRef.current,
          [playerTeamIdRef.current],
        );
        activeKoMatchRef.current = null;
        bracketRef.current = nextBracket;
        setBracket(nextBracket);
        return;
      }

      if (gameModeRef.current === 'multiplayer') {
        const orig = fixturesRef.current.find((f) => f.id === plan.fixtureId);
        const fixtureResult: LeagueFixture = {
          id: plan.fixtureId,
          round: plan.round,
          homeTeamId: orig?.homeTeamId ?? plan.firstBattingTeamId,
          awayTeamId: orig?.awayTeamId ?? plan.secondBattingTeamId,
          played: true,
          firstInnings: plan.firstInnings,
          secondInnings: plan.secondInnings,
          winnerTeamId: plan.winnerTeamId,
          marginText: plan.marginText,
        };
        mpClientRef.current?.send({ type: 'league:reportMatch', fixture: fixtureResult });
        setFixtures((prev) =>
          prev.map((f) =>
            f.id === plan.fixtureId
              ? { ...f, ...fixtureResult, homeTeamId: f.homeTeamId, awayTeamId: f.awayTeamId }
              : f,
          ),
        );
        return;
      }

      setFixtures((prev) =>
        prev.map((f) => {
          if (f.id === plan.fixtureId) {
            return {
              ...f,
              played: true,
              firstInnings: plan.firstInnings,
              secondInnings: plan.secondInnings,
              winnerTeamId: plan.winnerTeamId,
              marginText: plan.marginText,
            };
          }
          if (f.round === plan.round && !f.played) {
            return simulateFixtureResult(
              f,
              teamsRef.current,
              playingXiByTeamRef.current,
              [playerTeamIdRef.current],
            );
          }
          return f;
        }),
      );
    },
    [],
  );

  // Drive fast 1-minute stadium match beats + crowd reactions + fireworks
  useEffect(() => {
    if (screen !== 'match' || !activePlan || matchPaused || matchFinished) return;

    const totalBeats = Math.max(1, activePlan.beats.length);
    const beatIntervalMs = Math.max(
      900,
      Math.round((MATCH_DURATION_SECONDS * 1000) / totalBeats),
    );

    const triggerBeat = (idx: number) => {
      const beat = activePlan.beats[idx];
      if (!beat) return;
      if (beat.headlineEvent === '4' || beat.headlineEvent === '6' || beat.headlineEvent === 'W') {
        stadiumCtrlRef.current?.triggerEvent(beat.headlineEvent, beat.commentary);
        auctionAudio.playCrowdCheer(beat.headlineEvent);
      } else {
        stadiumCtrlRef.current?.triggerEvent(beat.headlineEvent);
      }
    };

    let localIdx = matchBeatIndex;
    if (localIdx === 0 && matchElapsed === 0) {
      triggerBeat(0);
    }

    const timer = window.setInterval(() => {
      setMatchElapsed((prev) => Math.min(MATCH_DURATION_SECONDS, prev + beatIntervalMs / 1000));
      localIdx += 1;
      if (localIdx >= totalBeats) {
        window.clearInterval(timer);
        setMatchFinished(true);
        commitPlanAndRound(activePlan);
        return;
      }
      setMatchBeatIndex(localIdx);
      triggerBeat(localIdx);
    }, beatIntervalMs);

    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, activePlan, matchPaused, matchFinished, commitPlanAndRound]);

  const handleFinishMatchNow = useCallback(() => {
    if (!activePlan || matchFinished) return;
    setMatchBeatIndex(Math.max(0, activePlan.beats.length - 1));
    setMatchElapsed(MATCH_DURATION_SECONDS);
    setMatchFinished(true);
    commitPlanAndRound(activePlan);
  }, [activePlan, matchFinished, commitPlanAndRound]);

  const handleSimulateRemaining = useCallback(() => {
    if (gameModeRef.current === 'multiplayer') {
      mpClientRef.current?.send({ type: 'league:simulateRemaining' });
      return;
    }
    setFixtures((prev) =>
      prev.map((f) =>
        f.played
          ? f
          : simulateFixtureResult(
              f,
              teamsRef.current,
              playingXiByTeamRef.current,
              [playerTeamIdRef.current],
            ),
      ),
    );
  }, []);

  const handleConfirmPlayingXI = useCallback(
    (
      selectedIds: string[],
      mode: 'auto' | 'manual',
      captainId: string | null,
      viceCaptainId: string | null,
    ) => {
      const myTeamId = playerTeamIdRef.current;
      const clean = sanitizePlayingXI(teamsRef.current[myTeamId], selectedIds);
      const cleanSet = new Set(clean);
      const validC = captainId && cleanSet.has(captainId) ? captainId : null;
      const validVC =
        viceCaptainId && cleanSet.has(viceCaptainId) && viceCaptainId !== validC
          ? viceCaptainId
          : null;
      const nextMap = { ...playingXiByTeamRef.current, [myTeamId]: clean };
      playingXiByTeamRef.current = nextMap;
      setPlayingXiByTeam(nextMap);
      setCaptainByTeam((prev) => ({ ...prev, [myTeamId]: validC }));
      setViceCaptainByTeam((prev) => ({ ...prev, [myTeamId]: validVC }));
      setPlayingXiMode(mode);
      setShowPlayingXIModal(false);
    },
    [],
  );

  const handleNewGame = useCallback(() => {
    if (gameModeRef.current === 'multiplayer') {
      leaveMultiplayer();
      return;
    }
    hindiHost.stop();
    setFixtures([]);
    setBracket(null);
    bracketRef.current = null;
    activeKoMatchRef.current = null;
    setPlayingXiByTeam({});
    setCaptainByTeam({});
    setViceCaptainByTeam({});
    setPlayingXiMode('auto');
    setShowPlayingXIModal(false);
    playingXiByTeamRef.current = {};
    openedXiPromptForLeagueRef.current = false;
    setActivePlan(null);
    setLot(null);
    setSoldRecords([]);
    setScreen('modeSelect');
  }, [leaveMultiplayer]);

  const isMpHost = gameMode === 'offline' || (mpSnapshot?.hostClientId === mpClientId);
  const displayLot: AuctionLotState | null =
    lot && gameMode === 'multiplayer'
      ? { ...lot, playerPassed: mpPassedLotIndex === lot.playerIndex }
      : lot;

  const roomLabel =
    gameMode === 'multiplayer' && mpSnapshot
      ? `Room ${mpSnapshot.roomCode} · ${mpSnapshot.members.filter((m) => m.connected).length} Live`
      : 'Offline Mode';

  const currentBeat: MatchOverBeat | null =
    activePlan && activePlan.beats[matchBeatIndex] ? activePlan.beats[matchBeatIndex] : null;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#060b16]">
      {screen === 'intro' && (
        <StudioIntroScreen onComplete={() => setScreen('modeSelect')} />
      )}

      {screen === 'modeSelect' && (
        <div className="h-full w-full overflow-y-auto">
          <ModeSelectScreen
            defaultName={character.name.split(' ')[0]}
            errorMessage={mpError}
            isConnecting={mpConnecting}
            onStartOffline={() => {
              auctionAudio.unlock();
              setMpConnecting(false);
              setGameMode('offline');
              setMpError(null);
              setScreen('character');
            }}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={handleJoinRoom}
          />
        </div>
      )}

      {screen === 'lobby' && mpSnapshot && (
        <div className="h-full w-full overflow-y-auto">
          <MultiplayerLobbyScreen
            snapshot={mpSnapshot}
            yourClientId={mpClientId}
            connected={mpConnected}
            onUpdateMember={(patch) => {
              mpClientRef.current?.send({ type: 'room:updateMember', ...patch });
            }}
            onStartAuction={() => {
              auctionAudio.unlock();
              mpClientRef.current?.send({ type: 'auction:start' });
            }}
            onLeave={leaveMultiplayer}
          />
        </div>
      )}

      {screen === 'character' && (
        <div className="h-full w-full overflow-y-auto">
          <CharacterSelectScreen
            selectedCharacterId={character.id}
            onSelect={(char) => {
              auctionAudio.unlock();
              setCharacter(char);
              setScreen('teamRetention');
            }}
          />
        </div>
      )}

      {screen === 'teamRetention' && (
        <div className="h-full w-full overflow-y-auto">
          <TeamRetentionScreen
            character={character}
            initialTeamId={playerTeamId}
            onBack={() => setScreen('character')}
            onConfirm={handleConfirmRetention}
          />
        </div>
      )}

      {screen === 'auction' && displayLot && (
        <>
          <div ref={hallContainerRef} className="fixed inset-0 h-full w-full touch-none" />
          <AuctionHUD
            playerTeamId={playerTeamId}
            teams={teams}
            lot={displayLot}
            totalPlayers={gameMode === 'multiplayer' ? mpSnapshot?.totalPlayers ?? 225 : pool.length}
            totalSets={AUCTION_SETS.length}
            soldRecords={soldRecords}
            cameraPreset={cameraPreset}
            qualityPreset={qualityPreset}
            muted={muted}
            hostEnabled={hostEnabled}
            refreshLocked={refreshLocked}
            hostCaption={hostCaption}
            activeSledge={activeSledge}
            roomLabel={roomLabel}
            canControlFlow={isMpHost}
            onBid={handleUserBid}
            onPass={handleUserPass}
            onSkipPlayer={handleSkipPlayer}
            onSledge={handleSledge}
            onChangeCamera={handleChangeCamera}
            onChangeQuality={handleChangeQuality}
            onToggleHost={handleToggleHost}
            onToggleMute={handleToggleMute}
            onToggleRefreshLock={handleToggleRefreshLock}
            onStartLeague={handleStartLeague}
            onExitToSelect={() => {
              if (gameMode === 'multiplayer') leaveMultiplayer();
              else {
                hindiHost.stop();
                setScreen('modeSelect');
              }
            }}
          />
        </>
      )}

      {screen === 'league' && (() => {
        const myTeamState = teams[playerTeamId];
        const myPlayingXi = sanitizePlayingXI(myTeamState, playingXiByTeam[playerTeamId]);
        const targetCount = Math.min(MAX_PLAYING_XI, myTeamState.squad.length);
        const rawC = captainByTeam[playerTeamId] ?? null;
        const rawVC = viceCaptainByTeam[playerTeamId] ?? null;
        const xiSet = new Set(myPlayingXi);
        const chosenCId = rawC && xiSet.has(rawC) ? rawC : null;
        const chosenVCId = rawVC && xiSet.has(rawVC) && rawVC !== chosenCId ? rawVC : null;
        const chosenCName = chosenCId
          ? myTeamState.squad.find((b) => b.player.id === chosenCId)?.player.name ?? null
          : null;
        const chosenVCName = chosenVCId
          ? myTeamState.squad.find((b) => b.player.id === chosenVCId)?.player.name ?? null
          : null;
        return (
          <div className="h-full w-full overflow-y-auto">
            <LeagueScreen
              playerTeamId={playerTeamId}
              fixtures={fixtures}
              standings={standings}
              bracket={bracket}
              playingXiCount={myPlayingXi.length}
              playingXiTarget={targetCount}
              playingXiMode={playingXiMode}
              captainName={chosenCName}
              viceCaptainName={chosenVCName}
              onOpenPlayingXI={() => setShowPlayingXIModal(true)}
              onPlayNextMatch={handlePlayNextMatch}
              onPlayKnockoutMatch={handlePlayKnockoutMatch}
              onSimulateKnockoutRound={handleSimulateKnockoutRound}
              onSimulateRemaining={handleSimulateRemaining}
              onStartTrophyCeremony={() => {
                auctionAudio.unlock();
                setCeremonyPhase('walk');
                setScreen('ceremony');
              }}
              onBackToAuction={() => {
                if (gameMode === 'multiplayer') {
                  leaveMultiplayer();
                } else if (lotRef.current) {
                  setScreen('auction');
                } else {
                  setScreen('teamRetention');
                }
              }}
              onNewGame={handleNewGame}
            />
            {showPlayingXIModal && (
              <PlayingXIModal
                teamId={playerTeamId}
                teamState={myTeamState}
                initialSelectedIds={myPlayingXi}
                initialMode={playingXiMode}
                initialCaptainId={chosenCId}
                initialViceCaptainId={chosenVCId}
                confirmLabel="Save & Go to League"
                onConfirm={handleConfirmPlayingXI}
                onClose={() => setShowPlayingXIModal(false)}
              />
            )}
          </div>
        );
      })()}

      {screen === 'ceremony' && (() => {
        const myTeamState = teams[playerTeamId];
        const myXi = sanitizePlayingXI(myTeamState, playingXiByTeam[playerTeamId]);
        const chosenCaptainId = captainByTeam[playerTeamId] ?? null;
        const chosenCaptainName =
          chosenCaptainId && myXi.includes(chosenCaptainId)
            ? myTeamState.squad.find((b) => b.player.id === chosenCaptainId)?.player.name ?? null
            : null;
        const bestPlayer =
          chosenCaptainName ??
          (myXi.length > 0
            ? myTeamState.squad
                .filter((b) => myXi.includes(b.player.id))
                .sort((a, b) => b.player.rating - a.player.rating)[0]?.player.name
            : null) ??
          [...myTeamState.squad].sort((a, b) => b.player.rating - a.player.rating)[0]?.player.name ??
          TEAM_MAP[playerTeamId].managerName;
        return (
          <>
            <div ref={ceremonyContainerRef} className="fixed inset-0 h-full w-full touch-none" />
            <TrophyCeremonyOverlay
              teamId={playerTeamId}
              captainName={bestPlayer}
              phase={ceremonyPhase}
              muted={muted}
              onJumpToPhase={(p) => {
                ceremonyCtrlRef.current?.jumpToPhase(p);
                if (p === 'celebrate') auctionAudio.playTrophyFanfare();
              }}
              onReplay={() => {
                ceremonyCtrlRef.current?.replay();
                auctionAudio.playTrophyFanfare();
              }}
              onToggleMute={handleToggleMute}
              onBackToLeague={() => setScreen('league')}
              onNewSeason={handleNewGame}
            />
          </>
        );
      })()}

      {screen === 'match' && activePlan && (
        <>
          <div ref={stadiumContainerRef} className="fixed inset-0 h-full w-full touch-none" />
          <MatchOverlay
            plan={activePlan}
            playerTeamId={playerTeamId}
            currentBeat={currentBeat}
            elapsedSeconds={matchElapsed}
            totalDurationSeconds={MATCH_DURATION_SECONDS}
            paused={matchPaused}
            muted={muted}
            refreshLocked={refreshLocked}
            qualityPreset={qualityPreset}
            timeOfDay={stadiumTimeOfDay}
            weather={stadiumWeather}
            finished={matchFinished}
            onTogglePause={() => setMatchPaused((v) => !v)}
            onToggleMute={handleToggleMute}
            onToggleRefreshLock={handleToggleRefreshLock}
            onChangeQuality={handleChangeQuality}
            onCycleTimeOfDay={handleCycleTimeOfDay}
            onCycleWeather={handleCycleWeather}
            onFinishNow={handleFinishMatchNow}
            onBackToLeague={() => setScreen('league')}
          />
        </>
      )}
      {screen !== 'intro' && screen !== 'auction' && screen !== 'match' && screen !== 'ceremony' && (
        <RefreshLockButton
          locked={refreshLocked}
          onToggle={handleToggleRefreshLock}
          variant="floating"
        />
      )}
      <RefreshLockToast notice={refreshLockNotice} />
      <OfflineIndicator />
    </div>
  );
}

export default App;
