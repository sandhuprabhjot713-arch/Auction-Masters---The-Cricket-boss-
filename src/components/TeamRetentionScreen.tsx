import { useState } from 'react';
import { ArrowLeft, Check, ChevronRight } from 'lucide-react';
import { formatPrice } from '../game/auctionEngine';
import { RETAINABLE_BY_TEAM } from '../game/players';
import { STARTING_PURSE_LAKHS, TEAMS } from '../game/teams';
import type { CricketPlayer, PlayableCharacter, TeamId } from '../game/types';

interface TeamRetentionScreenProps {
  character: PlayableCharacter;
  initialTeamId: TeamId;
  onBack: () => void;
  onConfirm: (teamId: TeamId, retainedPlayers: CricketPlayer[]) => void;
}

export function TeamRetentionScreen({
  character,
  initialTeamId,
  onBack,
  onConfirm,
}: TeamRetentionScreenProps) {
  const [selectedTeamId, setSelectedTeamId] = useState<TeamId>(initialTeamId);
  const [retainedMap, setRetainedMap] = useState<Record<TeamId, string[]>>(() => {
    const map = {} as Record<TeamId, string[]>;
    for (const t of TEAMS) {
      // Pre-select up to 2 flagship stars by default (user can toggle 0 to 4)
      map[t.id] = RETAINABLE_BY_TEAM[t.id].slice(0, 2).map((p) => p.id);
    }
    return map;
  });

  const activeTeam = TEAMS.find((t) => t.id === selectedTeamId) ?? TEAMS[0];
  const stars = RETAINABLE_BY_TEAM[selectedTeamId];
  const selectedIds = retainedMap[selectedTeamId] ?? [];

  const retainedPlayers = stars.filter((p) => selectedIds.includes(p.id));
  const totalDeducted = retainedPlayers.reduce(
    (sum, p) => sum + (p.retentionPriceLakhs ?? 0),
    0,
  );
  const purseRemaining = Math.max(0, STARTING_PURSE_LAKHS - totalDeducted);

  const toggleRetain = (playerId: string) => {
    setRetainedMap((prev) => {
      const current = prev[selectedTeamId] ?? [];
      if (current.includes(playerId)) {
        return { ...prev, [selectedTeamId]: current.filter((id) => id !== playerId) };
      }
      if (current.length >= 4) return prev;
      return { ...prev, [selectedTeamId]: [...current, playerId] };
    });
  };

  return (
    <div className="min-h-screen w-full bg-[#070B14] text-slate-100 flex flex-col">
      <header className="w-full max-w-[1200px] mx-auto px-6 py-5 flex items-center justify-between gap-4 border-b border-white/10">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <div className="font-['Barlow_Condensed'] text-2xl font-bold tracking-wide text-slate-50 whitespace-nowrap shrink-0">
          Teams &amp; Retention
        </div>
        <div className="text-xs text-slate-400 whitespace-nowrap shrink-0">
          Lead: {character.name}
        </div>
      </header>

      <main className="w-full max-w-[1200px] mx-auto px-6 py-7 flex-1 flex flex-col gap-7">
        {/* 10 Teams Selector */}
        <section>
          <h2 className="font-['Barlow_Condensed'] text-2xl font-bold text-slate-50">
            Select Your Team (10 Teams · ₹120 Cr Purse)
          </h2>
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
            {TEAMS.map((t) => {
              const active = t.id === selectedTeamId;
              return (
                <button
                  key={t.id}
                  onClick={() => setSelectedTeamId(t.id)}
                  className={`p-3 rounded-xl text-left transition-all border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${
                    active
                      ? 'bg-[#141E35] border-[#D4AF37]'
                      : 'bg-[#0C1322] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-3 h-7 rounded-sm shrink-0"
                      style={{ backgroundColor: t.primaryColor }}
                    />
                    <div className="min-w-0">
                      <div className="font-['Barlow_Condensed'] text-lg font-bold text-slate-50 leading-none">
                        {t.shortName}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-400 truncate">
                        {t.city}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Retain up to 4 players */}
        <section className="flex-1">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-4 border-b border-white/10">
            <div>
              <h2 className="font-['Barlow_Condensed'] text-3xl font-bold text-slate-50">
                {activeTeam.name} — Retain Up to 4 Players
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Retention prices are deducted from your ₹120 Cr purse. Retained players are not in the 225-player auction pool.
              </p>
            </div>
            <div className="text-right font-['JetBrains_Mono'] tabular-nums">
              <div className="text-xs text-slate-400">
                Retained {selectedIds.length}/4 · Deducted {formatPrice(totalDeducted)}
              </div>
              <div className="text-xl font-bold text-[#FACC15]">
                Purse Left: {formatPrice(purseRemaining)}
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {stars.map((p) => {
              const isKept = selectedIds.includes(p.id);
              const price = p.retentionPriceLakhs ?? 0;
              return (
                <button
                  key={p.id}
                  onClick={() => toggleRetain(p.id)}
                  className={`p-4 rounded-xl text-left transition-all border flex flex-col justify-between gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${
                    isKept
                      ? 'bg-[#15213B] border-[#D4AF37]'
                      : 'bg-[#0C1322] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-semibold text-base text-slate-50">{p.name}</div>
                      <div
                        className={`w-6 h-6 rounded-md flex items-center justify-center border shrink-0 ${
                          isKept
                            ? 'bg-[#D4AF37] border-[#D4AF37] text-[#070B14]'
                            : 'border-white/25 text-transparent'
                        }`}
                      >
                        <Check className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      {p.role} · {p.country} · OVR {p.rating}
                    </div>
                  </div>
                  <div className="pt-3 border-t border-white/10 flex items-center justify-between">
                    <span className="text-xs text-slate-400">
                      {isKept ? 'Retained' : 'Tap to retain'}
                    </span>
                    <span className="font-['JetBrains_Mono'] tabular-nums text-sm font-bold text-[#E5C76B]">
                      {formatPrice(price)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Confirm CTA */}
        <div className="pt-5 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="text-xs text-slate-400">
            Auction Order: Batsmen (10 sets, 68) · Bowlers (11 sets, 75) · Wicket keepers (5 sets, 34) · All-rounders (7 sets, 48)
          </div>
          <button
            onClick={() => onConfirm(selectedTeamId, retainedPlayers)}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#D4AF37] text-[#070B14] font-semibold text-sm hover:bg-[#E5C76B] transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
          >
            Enter Auction Hall
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </main>
    </div>
  );
}
