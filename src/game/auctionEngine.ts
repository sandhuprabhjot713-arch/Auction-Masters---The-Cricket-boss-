import {
  MAX_OVERSEAS,
  MAX_SQUAD_SIZE,
  MIN_SQUAD_SIZE,
  STARTING_PURSE_LAKHS,
  TEAM_MAP,
  TEAMS,
} from './teams';
import type {
  CricketPlayer,
  PlayerRole,
  SoldRecord,
  TeamId,
  TeamState,
} from './types';

export function formatPrice(lakhs: number): string {
  if (lakhs >= 100) {
    const cr = lakhs / 100;
    return `₹${cr.toFixed(cr % 1 === 0 ? 1 : 2)} Cr`;
  }
  return `₹${lakhs} L`;
}

export function formatPriceShort(lakhs: number): string {
  if (lakhs >= 100) {
    return `₹${(lakhs / 100).toFixed(2)}Cr`;
  }
  return `₹${lakhs}L`;
}

/** Authentic incremental ladder in integer lakhs */
export function getNextBidIncrement(currentLakhs: number): number {
  if (currentLakhs < 100) return 5;
  if (currentLakhs < 200) return 10;
  if (currentLakhs < 500) return 20;
  if (currentLakhs < 1000) return 25;
  return 50;
}

export function getNextBidAmount(
  currentLakhs: number,
  leadingTeamId: TeamId | null,
  basePriceLakhs: number,
): number {
  if (!leadingTeamId) return basePriceLakhs;
  return currentLakhs + getNextBidIncrement(currentLakhs);
}

export function getJumpBidAmount(
  currentLakhs: number,
  leadingTeamId: TeamId | null,
  basePriceLakhs: number,
): number {
  if (!leadingTeamId) return basePriceLakhs + 50;
  if (currentLakhs < 300) return currentLakhs + 50;
  if (currentLakhs < 800) return currentLakhs + 100;
  return currentLakhs + 150;
}

export function createInitialTeamsState(
  retainedSelections?: Partial<Record<TeamId, CricketPlayer[]>>,
): Record<TeamId, TeamState> {
  const state = {} as Record<TeamId, TeamState>;
  for (const team of TEAMS) {
    const retained = (retainedSelections?.[team.id] ?? []).slice(0, 4);
    const totalDeducted = retained.reduce(
      (sum, p) => sum + (p.retentionPriceLakhs ?? p.basePriceLakhs),
      0,
    );
    state[team.id] = {
      teamId: team.id,
      purseLakhs: Math.max(0, STARTING_PURSE_LAKHS - totalDeducted),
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

export function getOverseasCount(teamState: TeamState): number {
  return teamState.squad.filter((b) => b.player.isOverseas).length;
}

export function getRoleCounts(teamState: TeamState): Record<PlayerRole, number> {
  const counts: Record<PlayerRole, number> = {
    Batter: 0,
    Bowler: 0,
    'All-Rounder': 0,
    Wicketkeeper: 0,
  };
  for (const item of teamState.squad) {
    counts[item.player.role] += 1;
  }
  return counts;
}

/**
 * Real purse rule: never force teams to reserve hidden money or force buys.
 * Teams can bid strictly up to their remaining purse balance.
 */
export function canTeamBid(
  teamState: TeamState,
  player: CricketPlayer,
  bidAmountLakhs: number,
): boolean {
  if (teamState.squad.length >= MAX_SQUAD_SIZE) return false;
  if (player.isOverseas && getOverseasCount(teamState) >= MAX_OVERSEAS) {
    return false;
  }
  if (bidAmountLakhs > teamState.purseLakhs) return false;
  return true;
}

/**
 * Estimates what an AI franchise considers a player's fair max price in lakhs.
 * Returns 0 when a team genuinely chooses NOT to bid (letting low-interest players go UNSOLD).
 */
export function estimateAiValuation(
  teamId: TeamId,
  teamState: TeamState,
  player: CricketPlayer,
  seedBias: number,
): number {
  const team = TEAM_MAP[teamId];
  const r = player.rating;

  // Realistic valuation curve — players below ~78 rating can frequently go UNSOLD
  let baseVal = 0;
  if (r >= 93) baseVal = 1750 + (r - 93) * 380;
  else if (r >= 90) baseVal = 1150 + (r - 90) * 210;
  else if (r >= 87) baseVal = 680 + (r - 87) * 160;
  else if (r >= 84) baseVal = 340 + (r - 84) * 110;
  else if (r >= 80) baseVal = 115 + (r - 80) * 52;
  else if (r >= 77) baseVal = 25 + (r - 77) * 22;
  else baseVal = 10;

  if (!player.isOverseas && r >= 85) baseVal *= 1.15;
  if (player.setNumber <= 1 || player.setNumber === 11 || player.setNumber === 22 || player.setNumber === 27) {
    baseVal *= 1.12;
  }

  const counts = getRoleCounts(teamState);
  let needFactor = 1.0;
  if (player.role === 'Wicketkeeper' && counts.Wicketkeeper === 0) needFactor = 1.32;
  else if (player.role === 'Wicketkeeper' && counts.Wicketkeeper >= 3) needFactor = 0.45;
  else if (player.role === 'Bowler' && counts.Bowler < 4) needFactor = 1.22;
  else if (player.role === 'Bowler' && counts.Bowler >= 8) needFactor = 0.42;
  else if (player.role === 'Batter' && counts.Batter < 4) needFactor = 1.2;
  else if (player.role === 'Batter' && counts.Batter >= 8) needFactor = 0.42;
  else if (player.role === 'All-Rounder' && counts['All-Rounder'] < 3) needFactor = 1.22;

  // Purse pacing relative to remaining squad slots
  const slotsLeft = Math.max(1, MIN_SQUAD_SIZE - teamState.squad.length);
  const purseHealth = Math.min(1.2, Math.max(0.45, teamState.purseLakhs / (slotsLeft * 620)));

  const roleBias = team.strengthBias[player.role] ?? 1.0;
  const maxBid = baseVal * roleBias * team.aggression * needFactor * purseHealth * seedBias;
  const rounded = Math.round(maxBid / 5) * 5;

  // Never force a bid below base price — let unwanted players go UNSOLD naturally!
  if (rounded < player.basePriceLakhs) return 0;
  return rounded;
}

/**
 * Picks an AI team willing to place the next bid, or null if all pass (UNSOLD when no bids).
 */
export function pickNextAiBidder(
  teams: Record<TeamId, TeamState>,
  playerTeamId: TeamId,
  leadingTeamId: TeamId | null,
  player: CricketPlayer,
  nextBidLakhs: number,
  valuationMap: Record<TeamId, number>,
): TeamId | null {
  const candidates: Array<{ teamId: TeamId; weight: number }> = [];

  for (const team of TEAMS) {
    if (team.id === playerTeamId) continue;
    if (team.id === leadingTeamId) continue;
    const state = teams[team.id];
    if (!canTeamBid(state, player, nextBidLakhs)) continue;
    const maxVal = valuationMap[team.id] ?? 0;
    if (maxVal >= nextBidLakhs) {
      const headroom = maxVal - nextBidLakhs;
      candidates.push({
        teamId: team.id,
        weight: Math.max(0.15, headroom / 200) * (0.6 + Math.random() * 0.8),
      });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.weight - a.weight);
  return candidates[0].teamId;
}

export function computeSquadStrength(teamState: TeamState): number {
  if (teamState.squad.length === 0) return 0;
  const sorted = [...teamState.squad].sort((a, b) => b.player.rating - a.player.rating);
  const topXI = sorted.slice(0, 11);
  const avgTop = topXI.reduce((sum, p) => sum + p.player.rating, 0) / topXI.length;
  const counts = getRoleCounts(teamState);
  let balanceBonus = 0;
  if (counts.Wicketkeeper >= 1) balanceBonus += 2.5;
  if (counts.Bowler >= 3) balanceBonus += 2.5;
  if (counts.Batter >= 3) balanceBonus += 2;
  if (counts['All-Rounder'] >= 2) balanceBonus += 2;
  const depthBonus = Math.min(3, Math.max(0, (teamState.squad.length - 10) * 0.5));
  return Math.min(99, Math.round(avgTop - 6 + balanceBonus + depthBonus));
}

export function getAuctionHighlights(records: SoldRecord[]) {
  const sold = records.filter((r) => r.winnerTeamId !== null);
  let biggestSigning: SoldRecord | null = null;

  for (const rec of sold) {
    if (!biggestSigning || rec.finalPriceLakhs > biggestSigning.finalPriceLakhs) {
      biggestSigning = rec;
    }
  }

  return {
    totalSold: sold.length,
    totalUnsold: records.length - sold.length,
    totalSpendLakhs: sold.reduce((s, r) => s + r.finalPriceLakhs, 0),
    biggestSigning,
  };
}
