import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { PLAYABLE_CHARACTERS } from '../game/characters';
import type { PlayableCharacter } from '../game/types';
import { CharacterAvatar } from './CharacterAvatar';

interface CharacterSelectScreenProps {
  selectedCharacterId: string;
  onSelect: (character: PlayableCharacter) => void;
}

export function CharacterSelectScreen({
  selectedCharacterId,
  onSelect,
}: CharacterSelectScreenProps) {
  const [activeId, setActiveId] = useState(selectedCharacterId);
  const active =
    PLAYABLE_CHARACTERS.find((c) => c.id === activeId) ?? PLAYABLE_CHARACTERS[0];

  return (
    <div className="min-h-screen w-full bg-[#070B14] text-slate-100 flex flex-col">
      {/* Clean top bar */}
      <header className="w-full max-w-[1200px] mx-auto px-6 py-6 flex items-center justify-between gap-6 border-b border-white/10">
        <div className="font-['Barlow_Condensed'] text-2xl font-bold tracking-wide text-slate-50 whitespace-nowrap shrink-0">
          Auction Masters
        </div>
        <div className="text-xs text-slate-400 tracking-wide whitespace-nowrap shrink-0">
          Character Select · 4 Female · 5 Male
        </div>
      </header>

      <main className="w-full max-w-[1200px] mx-auto px-6 py-8 flex-1 flex flex-col justify-between gap-8">
        <div>
          <h1 className="font-['Barlow_Condensed'] text-4xl sm:text-5xl font-bold text-slate-50 tracking-tight text-balance">
            Choose Your Franchise Lead
          </h1>
          <p className="mt-2 text-sm text-slate-400 max-w-xl">
            Pick one of nine playable characters to lead your franchise table at Sheru Bhai&apos;s auction.
          </p>

          {/* 9 Character Grid (3x3 desktop, 2x/3x mobile) */}
          <div className="mt-7 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {PLAYABLE_CHARACTERS.map((ch) => {
              const selected = ch.id === activeId;
              return (
                <button
                  key={ch.id}
                  onClick={() => setActiveId(ch.id)}
                  className={`group text-left rounded-xl p-3.5 transition-all border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${
                    selected
                      ? 'bg-[#131D33] border-[#D4AF37] shadow-lg shadow-black/40'
                      : 'bg-[#0C1322] border-white/10 hover:border-white/25 hover:bg-[#10192C]'
                  }`}
                >
                  <CharacterAvatar character={ch} className="w-full aspect-square rounded-lg" />
                  <div className="mt-3 font-semibold text-sm text-slate-50 truncate">
                    {ch.name}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-400 truncate">
                    {ch.gender === 'female' ? 'Female' : 'Male'} · {ch.title}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Action footer */}
        <div className="pt-5 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <CharacterAvatar character={active} className="h-12 w-12 rounded-lg shrink-0" />
            <div>
              <div className="text-sm font-semibold text-slate-50">{active.name}</div>
              <div className="text-xs text-slate-400">
                {active.gender === 'female' ? 'Female' : 'Male'} · {active.title}
              </div>
            </div>
          </div>

          <button
            onClick={() => onSelect(active)}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#D4AF37] text-[#070B14] font-semibold text-sm hover:bg-[#E5C76B] transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
          >
            Continue to Teams &amp; Retention
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </main>
    </div>
  );
}
