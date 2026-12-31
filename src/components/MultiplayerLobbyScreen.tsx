import { useState } from 'react';
import { ArrowLeft, Check, Copy, Crown, Link2, Play, Share2, Users } from 'lucide-react';
import { formatPrice } from '../game/auctionEngine';
import { PLAYABLE_CHARACTERS } from '../game/characters';
import { getInviteUrl } from '../game/multiplayerClient';
import type { RoomSnapshot } from '../game/multiplayerTypes';
import { RETAINABLE_BY_TEAM } from '../game/players';
import { STARTING_PURSE_LAKHS, TEAMS } from '../game/teams';
import type { TeamId } from '../game/types';
import { CharacterAvatar } from './CharacterAvatar';

interface MultiplayerLobbyScreenProps {
  snapshot: RoomSnapshot;
  yourClientId: string;
  connected: boolean;
  onUpdateMember: (patch: {
    characterId?: string;
    teamId?: TeamId;
    retainedIds?: string[];
  }) => void;
  onStartAuction: () => void;
  onLeave: () => void;
}

export function MultiplayerLobbyScreen({
  snapshot,
  yourClientId,
  connected,
  onUpdateMember,
  onStartAuction,
  onLeave,
}: MultiplayerLobbyScreenProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const me = snapshot.members.find((m) => m.clientId === yourClientId);
  const isHost = snapshot.hostClientId === yourClientId;
  const myTeamId = me?.teamId ?? null;
  const retainOptions = myTeamId ? RETAINABLE_BY_TEAM[myTeamId] ?? [] : [];
  const retainedIds = me?.retainedIds ?? [];
  const spentLakhs = retainOptions
    .filter((p) => retainedIds.includes(p.id))
    .reduce((sum, p) => sum + (p.retentionPriceLakhs ?? p.basePriceLakhs), 0);
  const remainingPurse = Math.max(0, STARTING_PURSE_LAKHS - spentLakhs);

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(snapshot.roomCode).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(getInviteUrl(snapshot.roomCode)).catch(() => {});
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleShareInvite = async () => {
    const inviteUrl = getInviteUrl(snapshot.roomCode);
    const shareData = {
      title: 'Auction Masters – Join My Room',
      text: `Join my live T20 auction room (${snapshot.roomCode}) in Auction Masters!`,
      url: inviteUrl,
    };
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share(shareData);
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    handleCopyLink();
  };

  const toggleRetention = (playerId: string) => {
    if (retainedIds.includes(playerId)) {
      onUpdateMember({ retainedIds: retainedIds.filter((id) => id !== playerId) });
    } else if (retainedIds.length < 4) {
      onUpdateMember({ retainedIds: [...retainedIds, playerId] });
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#070B14] text-slate-100">
      {/* Top Bar */}
      <header className="w-full border-b border-white/10 bg-[#090f1d]">
        <div className="max-w-[1200px] mx-auto px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onLeave}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-300 hover:border-white/30 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                <Users className="h-3.5 w-3.5" />
                <span>Multiplayer Room · {connected ? 'Live' : 'Reconnecting'}</span>
              </div>
              <h1 className="font-['Barlow_Condensed'] text-3xl font-bold tracking-wider text-white">
                {snapshot.roomCode}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleShareInvite}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-[#041410] hover:bg-emerald-400 transition-colors"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>Share Invite</span>
            </button>
            <button
              type="button"
              onClick={handleCopyCode}
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-amber-400/50"
            >
              {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedCode ? 'Code Copied' : 'Copy Code'}</span>
            </button>
            <button
              type="button"
              onClick={handleCopyLink}
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-amber-400/50"
            >
              {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Link2 className="h-3.5 w-3.5" />}
              <span>{copiedLink ? 'Link Copied' : 'Copy Link'}</span>
            </button>

            {isHost ? (
              <button
                type="button"
                disabled={!myTeamId}
                onClick={onStartAuction}
                className="flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs sm:text-sm font-bold text-[#0b101b] hover:bg-amber-400 disabled:opacity-40 transition-colors"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Start Live Auction</span>
              </button>
            ) : (
              <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-amber-200">
                Waiting for host to start…
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-[1200px] mx-auto px-5 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: All 10 Franchise Seats */}
        <section className="lg:col-span-7">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-['Barlow_Condensed'] text-2xl font-bold text-white">
              Claim Your Team
            </h2>
            <span className="text-xs text-slate-400 tabular-nums">
              {snapshot.members.length}/10 Friends Joined · AI fills open seats
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {TEAMS.map((team) => {
              const owner = snapshot.members.find((m) => m.teamId === team.id);
              const isMine = owner?.clientId === yourClientId;
              const isTakenByFriend = Boolean(owner && !isMine);
              return (
                <button
                  key={team.id}
                  type="button"
                  disabled={isTakenByFriend}
                  onClick={() => onUpdateMember({ teamId: team.id })}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-colors ${
                    isMine
                      ? 'border-amber-400 bg-amber-500/15'
                      : isTakenByFriend
                        ? 'border-emerald-400/35 bg-emerald-950/25 cursor-not-allowed opacity-90'
                        : 'border-white/10 bg-[#0b1222] hover:border-white/30'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="h-10 w-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: team.primaryColor }}
                    />
                    <div className="min-w-0">
                      <div className="font-['Barlow_Condensed'] text-xl font-bold text-white truncate">
                        {team.name}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {team.city} · Coach: {team.managerName}
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    {owner ? (
                      <div className="flex items-center gap-1 text-xs font-bold text-emerald-300">
                        {owner.isHost && <Crown className="h-3.5 w-3.5 text-amber-400" />}
                        <span>{isMine ? 'You' : owner.name}</span>
                      </div>
                    ) : (
                      <span className="text-[11px] font-semibold text-slate-500">AI Seat</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: Your Character & Pre-Auction Retentions (Up to 4) */}
        <section className="lg:col-span-5 flex flex-col gap-5">
          {/* Character Picker */}
          <div className="rounded-2xl border border-white/10 bg-[#0b1222] p-4">
            <h2 className="font-['Barlow_Condensed'] text-xl font-bold text-white mb-3">
              Your Character (4F · 5M)
            </h2>
            <div className="grid grid-cols-3 gap-2">
              {PLAYABLE_CHARACTERS.map((char) => {
                const selected = me?.characterId === char.id;
                return (
                  <button
                    key={char.id}
                    type="button"
                    onClick={() => onUpdateMember({ characterId: char.id })}
                    className={`flex flex-col items-center rounded-xl border p-2 text-center transition-colors ${
                      selected
                        ? 'border-amber-400 bg-amber-500/15'
                        : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                    }`}
                  >
                    <div className="h-12 w-12 overflow-hidden rounded-full border border-white/10">
                      <CharacterAvatar character={char} className="h-12 w-12" />
                    </div>
                    <span className="mt-1 text-[11px] font-semibold text-slate-100 truncate w-full">
                      {char.name.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Retentions */}
          <div className="rounded-2xl border border-white/10 bg-[#0b1222] p-4">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="font-['Barlow_Condensed'] text-xl font-bold text-white">
                  Retain Players ({retainedIds.length}/4)
                </h2>
                <div className="text-xs text-slate-400 tabular-nums">
                  Starting Purse: <span className="text-amber-300 font-bold">{formatPrice(remainingPurse)}</span>
                </div>
              </div>
              <span className="text-xs font-semibold text-slate-400">{myTeamId ?? '—'}</span>
            </div>

            <div className="flex flex-col gap-2">
              {retainOptions.map((p) => {
                const picked = retainedIds.includes(p.id);
                const price = p.retentionPriceLakhs ?? p.basePriceLakhs;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleRetention(p.id)}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      picked
                        ? 'border-emerald-400/60 bg-emerald-500/15'
                        : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">{p.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {p.role} · OVR {p.rating}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
                        {formatPrice(price)}
                      </span>
                      <div
                        className={`flex h-5 w-5 items-center justify-center rounded border ${
                          picked
                            ? 'border-emerald-400 bg-emerald-500 text-[#051a12]'
                            : 'border-white/25'
                        }`}
                      >
                        {picked && <Check className="h-3.5 w-3.5" />}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
