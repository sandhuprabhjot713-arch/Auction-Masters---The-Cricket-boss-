import { TEAM_MAP, TEAMS } from './teams';
import type {
  InningsSummary,
  KnockoutBracket,
  KnockoutMatch,
  LeagueFixture,
  LeagueStanding,
  LiveMatchPlan,
  MatchEventKind,
  MatchOverBeat,
  PlayerTournamentStatus,
  TeamId,
  TeamState,
} from './types';

export const QUALIFY_TOP_N = 4;
export const MATCHES_PER_TEAM = 14;
export const OVERS_PER_INNINGS = 20;
export const MATCH_DURATION_SECONDS = 60; // Fast 1-minute live stadium match
export const MAX_PLAYING_XI = 11;
export const MAX_OVERSEAS_IN_XI = 4;

interface TeamStrength {
  bat: number; // ~68..96
  bowl: number; // ~68..96
}

export interface PlayingXIStats {
  count: number;
  targetCount: number;
  overseas: number;
  bat: number;
  bowl: number;
  roleCounts: {
    Batter: number;
    Wicketkeeper: number;
    'All-Rounder': number;
    Bowler: number;
  };
}

const ROLE_ORDER: Record<TeamState['squad'][number]['player']['role'], number> = {
  Batter: 0,
  Wicketkeeper: 1,
  'All-Rounder': 2,
  Bowler: 3,
};

export function sanitizePlayingXI(teamState: TeamState, selectedIds?: string[]): string[] {
  if (!selectedIds || selectedIds.length === 0) return [];
  const validIds = new Set(teamState.squad.map((b) => b.player.id));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of selectedIds) {
    if (!validIds.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= MAX_PLAYING_XI) break;
  }
  return out;
}

/**
 * Picks a balanced best Playing XI (up to 11 players) from the team's squad,
 * prioritizing 1 WK, 3 Batters, 2 All-Rounders, 3 Bowlers, then best remaining,
 * while honoring the max 4 overseas limit whenever possible.
 */
export function selectAutoPlayingXI(
  teamState: TeamState,
  lockedIds: string[] = [],
): string[] {
  const squad = teamState.squad;
  const targetCount = Math.min(MAX_PLAYING_XI, squad.length);
  if (targetCount === 0) return [];

  const sorted = [...squad].sort((a, b) => b.player.rating - a.player.rating);
  const pickedIds = new Set<string>();
  let overseasCount = 0;

  const tryPick = (entry: TeamState['squad'][number], enforceOverseasCap: boolean) => {
    if (pickedIds.size >= targetCount) return false;
    if (pickedIds.has(entry.player.id)) return false;
    if (enforceOverseasCap && entry.player.isOverseas && overseasCount >= MAX_OVERSEAS_IN_XI) {
      return false;
    }
    pickedIds.add(entry.player.id);
    if (entry.player.isOverseas) overseasCount += 1;
    return true;
  };

  // Preserve any explicitly locked players first (used by Auto-Fill Remaining)
  for (const id of lockedIds) {
    const match = squad.find((b) => b.player.id === id);
    if (match) tryPick(match, false);
  }

  // Ensure balanced core roles under the 4-overseas cap
  const quotas: Array<[TeamState['squad'][number]['player']['role'], number]> = [
    ['Wicketkeeper', 1],
    ['Batter', 3],
    ['All-Rounder', 2],
    ['Bowler', 3],
  ];

  for (const [role, minCount] of quotas) {
    let have = 0;
    for (const id of pickedIds) {
      const p = squad.find((b) => b.player.id === id);
      if (p?.player.role === role) have += 1;
    }
    for (const entry of sorted) {
      if (have >= minCount || pickedIds.size >= targetCount) break;
      if (entry.player.role === role && tryPick(entry, true)) {
        have += 1;
      }
    }
  }

  // Fill remaining spots with highest-rated players respecting max 4 overseas
  for (const entry of sorted) {
    if (pickedIds.size >= targetCount) break;
    tryPick(entry, true);
  }

  // Fallback only if squad cannot reach targetCount under the 4-overseas limit
  for (const entry of sorted) {
    if (pickedIds.size >= targetCount) break;
    tryPick(entry, false);
  }

  return squad
    .filter((b) => pickedIds.has(b.player.id))
    .sort((a, b) => {
      const roleDiff = ROLE_ORDER[a.player.role] - ROLE_ORDER[b.player.role];
      if (roleDiff !== 0) return roleDiff;
      return b.player.rating - a.player.rating;
    })
    .map((b) => b.player.id);
}

export function getPlayingXIStats(
  teamState: TeamState,
  selectedIds: string[],
): PlayingXIStats {
  const cleanIds = new Set(sanitizePlayingXI(teamState, selectedIds));
  const chosen = teamState.squad.filter((b) => cleanIds.has(b.player.id));
  const roleCounts = {
    Batter: 0,
    Wicketkeeper: 0,
    'All-Rounder': 0,
    Bowler: 0,
  };
  let overseas = 0;

  for (const entry of chosen) {
    roleCounts[entry.player.role] += 1;
    if (entry.player.isOverseas) overseas += 1;
  }

  const batters = chosen
    .filter((b) => b.player.role === 'Batter' || b.player.role === 'Wicketkeeper' || b.player.role === 'All-Rounder')
    .map((b) => b.player.rating)
    .sort((a, b) => b - a)
    .slice(0, 7);
  const bowlers = chosen
    .filter((b) => b.player.role === 'Bowler' || b.player.role === 'All-Rounder')
    .map((b) => b.player.rating)
    .sort((a, b) => b - a)
    .slice(0, 5);

  const avg = (arr: number[], fallback: number) =>
    arr.length ? Math.round(arr.reduce((s, v) => s + v, 0) / arr.length) : fallback;

  return {
    count: chosen.length,
    targetCount: Math.min(MAX_PLAYING_XI, teamState.squad.length),
    overseas,
    bat: chosen.length ? avg(batters, 68) : 0,
    bowl: chosen.length ? avg(bowlers, 68) : 0,
    roleCounts,
  };
}

function getTeamStrength(teamState: TeamState, playingXiIds?: string[]): TeamStrength {
  if (teamState.squad.length === 0) {
    return { bat: 70, bowl: 70 };
  }
  const cleanIds = sanitizePlayingXI(teamState, playingXiIds);
  const activeSquad =
    cleanIds.length > 0
      ? teamState.squad.filter((b) => cleanIds.includes(b.player.id))
      : teamState.squad;

  const batters = activeSquad
    .filter((b) => b.player.role === 'Batter' || b.player.role === 'Wicketkeeper' || b.player.role === 'All-Rounder')
    .map((b) => b.player.rating)
    .sort((a, b) => b - a)
    .slice(0, 7);
  const bowlers = activeSquad
    .filter((b) => b.player.role === 'Bowler' || b.player.role === 'All-Rounder')
    .map((b) => b.player.rating)
    .sort((a, b) => b - a)
    .slice(0, 5);

  const avg = (arr: number[], fallback: number) =>
    arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : fallback;

  return {
    bat: avg(batters, 72),
    bowl: avg(bowlers, 72),
  };
}

/**
 * Generates an exact balanced schedule where all 10 teams play EXACTLY 14 matches each
 * (14 rounds × 5 matches = 70 total matches).
 */
export function generateLeagueSchedule(): LeagueFixture[] {
  const ids = TEAMS.map((t) => t.id);
  const n = ids.length; // 10
  const circle = [...ids];
  const baseRounds: Array<Array<[TeamId, TeamId]>> = [];

  for (let r = 0; r < n - 1; r++) {
    const pairs: Array<[TeamId, TeamId]> = [];
    for (let i = 0; i < n / 2; i++) {
      const a = circle[i];
      const b = circle[n - 1 - i];
      pairs.push(r % 2 === 0 ? [a, b] : [b, a]);
    }
    baseRounds.push(pairs);
    // Rotate circle keeping index 0 fixed
    const last = circle.pop()!;
    circle.splice(1, 0, last);
  }

  // First 9 rounds (every pair plays once) + 5 reversed return rounds = 14 matches per team!
  const allRounds: Array<Array<[TeamId, TeamId]>> = [
    ...baseRounds,
    ...baseRounds.slice(0, 5).map((roundPairs) =>
      roundPairs.map(([h, a]) => [a, h] as [TeamId, TeamId]),
    ),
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

function simulateOver(
  batRating: number,
  bowlRating: number,
  wicketsLost: number,
  overNumber: number,
  targetRemaining?: number,
): {
  runs: number;
  wickets: number;
  fours: number;
  sixes: number;
  headline: MatchEventKind;
} {
  const diff = (batRating - bowlRating) * 0.14;
  const phaseBoost = overNumber <= 6 ? 1.15 : overNumber >= 16 ? 2.4 : 0.25;
  const wicketDrag = wicketsLost >= 7 ? -2.2 : wicketsLost >= 5 ? -0.9 : 0;
  const chaseUrgency =
    targetRemaining !== undefined && overNumber >= 13 && targetRemaining > (21 - overNumber) * 9
      ? 1.6
      : 0;

  let runs = 0;
  let wickets = 0;
  let fours = 0;
  let sixes = 0;

  for (let b = 0; b < 6; b++) {
    if (wicketsLost + wickets >= 10) break;
    const r = Math.random() * 100;
    const sixChance = Math.max(2, Math.min(18, 6.2 + diff * 0.9 + phaseBoost * 1.9 + chaseUrgency));
    const fourChance = Math.max(6, Math.min(24, 12.5 + diff * 1.0 + phaseBoost * 1.4));
    const wicketChance = Math.max(2.2, Math.min(11.5, 4.6 - diff * 0.65 + (overNumber >= 17 ? 1.6 : 0) + chaseUrgency * 0.6));

    if (r < wicketChance) {
      wickets += 1;
    } else if (r < wicketChance + sixChance) {
      runs += 6;
      sixes += 1;
    } else if (r < wicketChance + sixChance + fourChance) {
      runs += 4;
      fours += 1;
    } else if (r < 68) {
      runs += Math.random() < 0.35 ? 2 : 1;
    } else if (r < 72 && wicketDrag === 0) {
      runs += 3;
    }
  }

  // Ensure every over stays lively and faithful to T20 rhythm
  const headline: MatchEventKind =
    wickets > 0 ? 'W' : sixes > 0 ? '6' : fours > 0 ? '4' : runs >= 3 ? 'run' : 'dot';

  return { runs, wickets, fours, sixes, headline };
}

function buildInnings(
  battingTeamId: TeamId,
  batStr: number,
  bowlStr: number,
  inningsNum: 1 | 2,
  target?: number,
): { summary: InningsSummary; beats: MatchOverBeat[] } {
  let totalRuns = 0;
  let totalWickets = 0;
  let fours = 0;
  let sixes = 0;
  let oversCompleted = 0;
  const beats: MatchOverBeat[] = [];

  for (let ov = 1; ov <= OVERS_PER_INNINGS; ov++) {
    const remaining = target !== undefined ? target - totalRuns : undefined;
    const res = simulateOver(batStr, bowlStr, totalWickets, ov, remaining);
    totalRuns += res.runs;
    totalWickets = Math.min(10, totalWickets + res.wickets);
    fours += res.fours;
    sixes += res.sixes;
    oversCompleted = ov;

    let commentary = `${res.runs} run over`;
    if (res.headline === '6') commentary = `Huge SIX! ${res.runs} off over ${ov}`;
    else if (res.headline === '4') commentary = `Crisp FOUR! ${res.runs} off over ${ov}`;
    else if (res.headline === 'W') commentary = `WICKET! ${res.runs} run, ${res.wickets} wkt in over ${ov}`;

    beats.push({
      innings: inningsNum,
      overNumber: ov,
      battingTeamId,
      runsThisOver: res.runs,
      wicketsThisOver: res.wickets,
      foursThisOver: res.fours,
      sixesThisOver: res.sixes,
      totalRuns,
      totalWickets,
      headlineEvent: res.headline,
      commentary,
    });

    if (totalWickets >= 10) break;
    if (target !== undefined && totalRuns >= target) break;
  }

  return {
    summary: {
      battingTeamId,
      runs: totalRuns,
      wickets: totalWickets,
      overs: oversCompleted,
      balls: oversCompleted * 6,
      fours,
      sixes,
    },
    beats,
  };
}

export function createLiveMatchPlan(
  fixture: LeagueFixture,
  teams: Record<TeamId, TeamState>,
  playingXiByTeam?: Partial<Record<TeamId, string[]>>,
  humanTeamIds?: TeamId[],
): LiveMatchPlan {
  const batFirst = Math.random() >= 0.5 ? fixture.homeTeamId : fixture.awayTeamId;
  const batSecond = batFirst === fixture.homeTeamId ? fixture.awayTeamId : fixture.homeTeamId;

  const isHuman = (id: TeamId) => humanTeamIds?.includes(id) ?? false;
  const s1Raw = getTeamStrength(teams[batFirst], playingXiByTeam?.[batFirst]);
  const s2Raw = getTeamStrength(teams[batSecond], playingXiByTeam?.[batSecond]);

  // Subtle realistic captaincy edge so players stay competitive without rigging results
  const s1: TeamStrength = isHuman(batFirst)
    ? { bat: s1Raw.bat + 1.5, bowl: s1Raw.bowl + 1.2 }
    : s1Raw;
  const s2: TeamStrength = isHuman(batSecond)
    ? { bat: s2Raw.bat + 1.5, bowl: s2Raw.bowl + 1.2 }
    : s2Raw;

  const inn1 = buildInnings(batFirst, s1.bat, s2.bowl, 1);
  const target = inn1.summary.runs + 1;
  const inn2 = buildInnings(batSecond, s2.bat, s1.bowl, 2, target);

  let winnerTeamId: TeamId;
  let marginText: string;

  if (inn2.summary.runs >= target) {
    winnerTeamId = batSecond;
    const wktsLeft = Math.max(1, 10 - inn2.summary.wickets);
    marginText = `${TEAM_MAP[batSecond].shortName} won by ${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'}`;
  } else if (inn1.summary.runs > inn2.summary.runs) {
    winnerTeamId = batFirst;
    const runDiff = inn1.summary.runs - inn2.summary.runs;
    marginText = `${TEAM_MAP[batFirst].shortName} won by ${runDiff} run${runDiff === 1 ? '' : 's'}`;
  } else {
    // Super Over tiebreaker so every league match yields a decisive 2 points
    winnerTeamId = s1.bat + Math.random() * 12 >= s2.bat + Math.random() * 12 ? batFirst : batSecond;
    marginText = `${TEAM_MAP[winnerTeamId].shortName} won via Super Over`;
  }

  const beats = [...inn1.beats, ...inn2.beats];
  if (beats.length > 0) {
    beats[beats.length - 1].isFinalOverOfMatch = true;
  }

  return {
    fixtureId: fixture.id,
    round: fixture.round,
    firstBattingTeamId: batFirst,
    secondBattingTeamId: batSecond,
    target,
    beats,
    firstInnings: inn1.summary,
    secondInnings: inn2.summary,
    winnerTeamId,
    marginText,
  };
}

export function simulateFixtureResult(
  fixture: LeagueFixture,
  teams: Record<TeamId, TeamState>,
  playingXiByTeam?: Partial<Record<TeamId, string[]>>,
  humanTeamIds?: TeamId[],
): LeagueFixture {
  const plan = createLiveMatchPlan(fixture, teams, playingXiByTeam, humanTeamIds);
  return {
    ...fixture,
    played: true,
    firstInnings: plan.firstInnings,
    secondInnings: plan.secondInnings,
    winnerTeamId: plan.winnerTeamId,
    marginText: plan.marginText,
  };
}

export function computeStandings(fixtures: LeagueFixture[]): LeagueStanding[] {
  const map = new Map<TeamId, LeagueStanding>();
  for (const t of TEAMS) {
    map.set(t.id, {
      teamId: t.id,
      played: 0,
      won: 0,
      lost: 0,
      points: 0,
      runsFor: 0,
      oversFor: 0,
      runsAgainst: 0,
      oversAgainst: 0,
      nrr: 0,
      qualified: false,
    });
  }

  for (const f of fixtures) {
    if (!f.played || !f.firstInnings || !f.secondInnings || !f.winnerTeamId) continue;
    const i1 = f.firstInnings;
    const i2 = f.secondInnings;
    const st1 = map.get(i1.battingTeamId)!;
    const st2 = map.get(i2.battingTeamId)!;

    st1.played += 1;
    st2.played += 1;

    const i1Overs = i1.wickets >= 10 ? OVERS_PER_INNINGS : Math.max(1, i1.overs);
    const i2Overs = i2.wickets >= 10 ? OVERS_PER_INNINGS : Math.max(1, i2.overs);

    st1.runsFor += i1.runs;
    st1.oversFor += i1Overs;
    st1.runsAgainst += i2.runs;
    st1.oversAgainst += i2Overs;

    st2.runsFor += i2.runs;
    st2.oversFor += i2Overs;
    st2.runsAgainst += i1.runs;
    st2.oversAgainst += i1Overs;

    if (f.winnerTeamId === st1.teamId) {
      st1.won += 1;
      st1.points += 2;
      st2.lost += 1;
    } else {
      st2.won += 1;
      st2.points += 2;
      st1.lost += 1;
    }
  }

  const list = Array.from(map.values()).map((st) => {
    const rrFor = st.oversFor > 0 ? st.runsFor / st.oversFor : 0;
    const rrAgainst = st.oversAgainst > 0 ? st.runsAgainst / st.oversAgainst : 0;
    return {
      ...st,
      nrr: Number((rrFor - rrAgainst).toFixed(3)),
      qualified: false,
    };
  });

  list.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.nrr !== a.nrr) return b.nrr - a.nrr;
    return b.won - a.won;
  });

  // Classic Top-4 Page Playoff rule: Top 4 teams on Points Table (with NRR tiebreaker) qualify
  return list.map((st, idx) => ({
    ...st,
    qualified: st.played > 0 && idx < QUALIFY_TOP_N,
  }));
}

// ── PREMIER T20 PLAYOFFS ENGINE (Qualifier 1, Eliminator, Qualifier 2, Final) ──

function makePlayoffMatch(
  id: string,
  stage: KnockoutMatch['stage'],
  label: string,
  homeTeamId: TeamId | null,
  awayTeamId: TeamId | null,
  homeSeed?: number,
  awaySeed?: number,
): KnockoutMatch {
  return {
    id,
    stage,
    label,
    homeTeamId,
    awayTeamId,
    homeSeed,
    awaySeed,
    played: false,
  };
}

/**
 * Builds the 4-team Page Playoff bracket from Top 4 standings:
 * - Qualifier 1: #1 vs #2 (Winner → Final, Loser → Qualifier 2)
 * - Eliminator:  #3 vs #4 (Winner → Qualifier 2, Loser → Eliminated)
 * - Qualifier 2: Loser Q1 vs Winner Eliminator (Winner → Final)
 * - Final:       Winner Q1 vs Winner Q2 (Winner → PTL Champion)
 */
export function buildKnockoutBracket(standings: LeagueStanding[]): KnockoutBracket {
  const top4 = standings.slice(0, QUALIFY_TOP_N).map((s) => s.teamId);
  return {
    stage: 'playoffs1',
    qualifiedTeamIds: top4,
    qualifier1: makePlayoffMatch('ptl_q1', 'qualifier1', 'Qualifier 1', top4[0] ?? null, top4[1] ?? null, 1, 2),
    eliminator: makePlayoffMatch('ptl_elim', 'eliminator', 'Eliminator', top4[2] ?? null, top4[3] ?? null, 3, 4),
    qualifier2: makePlayoffMatch('ptl_q2', 'qualifier2', 'Qualifier 2', null, null),
    finalMatch: makePlayoffMatch('ptl_final', 'final', 'PTL Final', null, null),
    championTeamId: null,
    runnerUpTeamId: null,
  };
}

function simulateSingleKnockoutMatch(
  match: KnockoutMatch,
  teams: Record<TeamId, TeamState>,
  playingXiByTeam?: Partial<Record<TeamId, string[]>>,
  humanTeamIds?: TeamId[],
): KnockoutMatch {
  if (match.played || !match.homeTeamId || !match.awayTeamId) {
    return match;
  }
  const pseudoFixture: LeagueFixture = {
    id: match.id,
    round:
      match.stage === 'qualifier1' || match.stage === 'eliminator'
        ? 15
        : match.stage === 'qualifier2'
          ? 16
          : 17,
    homeTeamId: match.homeTeamId,
    awayTeamId: match.awayTeamId,
    played: false,
  };
  const plan = createLiveMatchPlan(pseudoFixture, teams, playingXiByTeam, humanTeamIds);
  const loser = plan.winnerTeamId === match.homeTeamId ? match.awayTeamId : match.homeTeamId;
  return {
    ...match,
    played: true,
    firstInnings: plan.firstInnings,
    secondInnings: plan.secondInnings,
    winnerTeamId: plan.winnerTeamId,
    loserTeamId: loser,
    marginText: plan.marginText,
  };
}

export function findPlayerKnockoutMatch(
  bracket: KnockoutBracket | null,
  teamId: TeamId,
): KnockoutMatch | null {
  if (!bracket || bracket.stage === 'complete') return null;

  if (bracket.stage === 'playoffs1') {
    const candidates = [bracket.qualifier1, bracket.eliminator];
    return (
      candidates.find(
        (m) => !m.played && (m.homeTeamId === teamId || m.awayTeamId === teamId),
      ) ?? null
    );
  }
  if (bracket.stage === 'qualifier2' && bracket.qualifier2 && !bracket.qualifier2.played) {
    if (bracket.qualifier2.homeTeamId === teamId || bracket.qualifier2.awayTeamId === teamId) {
      return bracket.qualifier2;
    }
    return null;
  }
  if (bracket.stage === 'final' && bracket.finalMatch && !bracket.finalMatch.played) {
    if (bracket.finalMatch.homeTeamId === teamId || bracket.finalMatch.awayTeamId === teamId) {
      return bracket.finalMatch;
    }
    return null;
  }
  return null;
}

function propagatePlayoffSeeds(bracket: KnockoutBracket): KnockoutBracket {
  const seedOf = (id: TeamId | null | undefined) =>
    id ? bracket.qualifiedTeamIds.indexOf(id) + 1 || undefined : undefined;

  let { qualifier1, eliminator, qualifier2, finalMatch, stage, championTeamId, runnerUpTeamId } =
    bracket;

  if (stage === 'playoffs1' && qualifier1.played && eliminator.played) {
    const q1Winner = qualifier1.winnerTeamId ?? null;
    const q1Loser = qualifier1.loserTeamId ?? null;
    const elimWinner = eliminator.winnerTeamId ?? null;

    qualifier2 = makePlayoffMatch(
      'ptl_q2',
      'qualifier2',
      'Qualifier 2',
      q1Loser,
      elimWinner,
      seedOf(q1Loser),
      seedOf(elimWinner),
    );
    finalMatch = makePlayoffMatch(
      'ptl_final',
      'final',
      'PTL Final',
      q1Winner,
      null,
      seedOf(q1Winner),
      undefined,
    );
    stage = 'qualifier2';
  }

  if (stage === 'qualifier2' && qualifier2?.played && qualifier2.winnerTeamId) {
    const q1Winner = qualifier1.winnerTeamId ?? null;
    const q2Winner = qualifier2.winnerTeamId;
    finalMatch = makePlayoffMatch(
      'ptl_final',
      'final',
      'PTL Final',
      q1Winner,
      q2Winner,
      seedOf(q1Winner),
      seedOf(q2Winner),
    );
    stage = 'final';
  }

  if (stage === 'final' && finalMatch?.played && finalMatch.winnerTeamId) {
    championTeamId = finalMatch.winnerTeamId;
    runnerUpTeamId =
      finalMatch.loserTeamId ??
      (finalMatch.winnerTeamId === finalMatch.homeTeamId
        ? finalMatch.awayTeamId
        : finalMatch.homeTeamId) ??
      null;
    stage = 'complete';
  }

  return {
    ...bracket,
    stage,
    qualifier1,
    eliminator,
    qualifier2,
    finalMatch,
    championTeamId,
    runnerUpTeamId,
  };
}

export function advanceBracketAfterMatch(
  bracket: KnockoutBracket,
  completedMatch: KnockoutMatch,
  teams: Record<TeamId, TeamState>,
  playingXiByTeam?: Partial<Record<TeamId, string[]>>,
  humanTeamIds?: TeamId[],
): KnockoutBracket {
  let next: KnockoutBracket = {
    ...bracket,
    qualifier1: bracket.qualifier1.id === completedMatch.id ? completedMatch : bracket.qualifier1,
    eliminator: bracket.eliminator.id === completedMatch.id ? completedMatch : bracket.eliminator,
    qualifier2:
      bracket.qualifier2?.id === completedMatch.id ? completedMatch : bracket.qualifier2,
    finalMatch:
      bracket.finalMatch?.id === completedMatch.id ? completedMatch : bracket.finalMatch,
  };

  // Auto-simulate parallel AI playoff match in Round 1 (e.g., Eliminator when user played Q1)
  if (next.stage === 'playoffs1') {
    if (!next.qualifier1.played) {
      next.qualifier1 = simulateSingleKnockoutMatch(
        next.qualifier1,
        teams,
        playingXiByTeam,
        humanTeamIds,
      );
    }
    if (!next.eliminator.played) {
      next.eliminator = simulateSingleKnockoutMatch(
        next.eliminator,
        teams,
        playingXiByTeam,
        humanTeamIds,
      );
    }
  }

  return propagatePlayoffSeeds(next);
}

export function simulateKnockoutRound(
  bracket: KnockoutBracket,
  teams: Record<TeamId, TeamState>,
  playingXiByTeam?: Partial<Record<TeamId, string[]>>,
  humanTeamIds?: TeamId[],
): KnockoutBracket {
  if (bracket.stage === 'complete') return bracket;
  let next: KnockoutBracket = { ...bracket };

  if (next.stage === 'playoffs1') {
    if (!next.qualifier1.played) {
      next.qualifier1 = simulateSingleKnockoutMatch(
        next.qualifier1,
        teams,
        playingXiByTeam,
        humanTeamIds,
      );
    }
    if (!next.eliminator.played) {
      next.eliminator = simulateSingleKnockoutMatch(
        next.eliminator,
        teams,
        playingXiByTeam,
        humanTeamIds,
      );
    }
  } else if (next.stage === 'qualifier2' && next.qualifier2 && !next.qualifier2.played) {
    next.qualifier2 = simulateSingleKnockoutMatch(
      next.qualifier2,
      teams,
      playingXiByTeam,
      humanTeamIds,
    );
  } else if (next.stage === 'final' && next.finalMatch && !next.finalMatch.played) {
    next.finalMatch = simulateSingleKnockoutMatch(
      next.finalMatch,
      teams,
      playingXiByTeam,
      humanTeamIds,
    );
  }

  return propagatePlayoffSeeds(next);
}

export function getPlayerTournamentStatus(
  teamId: TeamId,
  standings: LeagueStanding[],
  leagueComplete: boolean,
  bracket: KnockoutBracket | null,
): {
  status: PlayerTournamentStatus;
  label: string;
  tone: 'gold' | 'emerald' | 'sky' | 'rose' | 'slate';
} {
  const rank = standings.findIndex((s) => s.teamId === teamId) + 1;
  const myPts = standings.find((s) => s.teamId === teamId)?.points ?? 0;

  if (!leagueComplete || !bracket) {
    if (rank > 0 && rank <= QUALIFY_TOP_N) {
      return {
        status: 'Qualified (Top 4)',
        label: `In Top 4 (#${rank} · ${myPts} pts)`,
        tone: 'emerald',
      };
    }
    return {
      status: 'In League',
      label: `League (#${rank || '—'} · ${myPts} pts)`,
      tone: 'sky',
    };
  }

  if (bracket.championTeamId === teamId) {
    return { status: 'PTL Champion', label: 'PTL Champion!', tone: 'gold' };
  }
  if (!bracket.qualifiedTeamIds.includes(teamId)) {
    return {
      status: 'Eliminated',
      label: `Finished #${rank || '—'} (Missed Top 4)`,
      tone: 'rose',
    };
  }
  if (bracket.runnerUpTeamId === teamId) {
    return { status: 'Runner-Up', label: 'Runner-Up (Lost Final)', tone: 'rose' };
  }
  if (bracket.qualifier2?.played && bracket.qualifier2.loserTeamId === teamId) {
    return { status: 'Eliminated in Q2', label: 'Eliminated in Qualifier 2', tone: 'rose' };
  }
  if (bracket.eliminator.played && bracket.eliminator.loserTeamId === teamId) {
    return { status: 'Eliminated in Eliminator', label: 'Eliminated in Eliminator', tone: 'rose' };
  }

  if (bracket.stage === 'playoffs1') {
    if (bracket.qualifier1.homeTeamId === teamId || bracket.qualifier1.awayTeamId === teamId) {
      return { status: 'In Qualifier 1', label: 'Playing Qualifier 1 (#1 vs #2)', tone: 'gold' };
    }
    return { status: 'In Eliminator', label: 'Playing Eliminator (#3 vs #4)', tone: 'gold' };
  }
  if (bracket.stage === 'qualifier2') {
    if (bracket.qualifier1.winnerTeamId === teamId) {
      return { status: 'In Final', label: 'Through to PTL Final!', tone: 'emerald' };
    }
    return { status: 'In Qualifier 2', label: 'Playing Qualifier 2', tone: 'gold' };
  }
  if (bracket.stage === 'final') {
    return { status: 'In Final', label: 'PTL Finalist!', tone: 'gold' };
  }

  return { status: 'Eliminated', label: 'Eliminated', tone: 'rose' };
}
