import { useState } from 'react';
import { ArrowRight, Loader2, Users, WifiOff } from 'lucide-react';
import { getRoomCodeFromUrl } from '../game/multiplayerClient';
import { PWAInstallButton } from './PWAInstallButton';

interface ModeSelectScreenProps {
  defaultName: string;
  errorMessage: string | null;
  isConnecting?: boolean;
  onStartOffline: () => void;
  onCreateRoom: (playerName: string) => void;
  onJoinRoom: (roomCode: string, playerName: string) => void;
}

export function ModeSelectScreen({
  defaultName,
  errorMessage,
  isConnecting = false,
  onStartOffline,
  onCreateRoom,
  onJoinRoom,
}: ModeSelectScreenProps) {
  const urlCode = getRoomCodeFromUrl();
  const [name, setName] = useState(defaultName);
  const [roomCode, setRoomCode] = useState(urlCode ?? '');

  const cleanName = name.trim() || 'Manager';
  const cleanCode = roomCode.trim().toUpperCase();

  return (
    <div className="min-h-screen w-full bg-[#070B14] text-slate-100 flex flex-col">
      {/* Header */}
      <header className="w-full max-w-[1100px] mx-auto px-6 py-6 flex items-center justify-between border-b border-white/10">
        <div className="font-['Barlow_Condensed'] text-2xl sm:text-3xl font-bold tracking-wide text-white">
          Auction Masters
        </div>
        <div className="flex items-center gap-3">
          <PWAInstallButton />
          <div className="text-xs font-semibold uppercase tracking-widest text-amber-400">
            Select Mode
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1100px] mx-auto px-6 py-10 flex flex-col justify-center">
        <div className="mb-8">
          <h1 className="font-['Barlow_Condensed'] text-4xl sm:text-5xl font-bold tracking-wide text-white">
            Choose How You Play
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Play solo offline against AI franchises, or host a live room with your friends.
          </p>
        </div>

        {errorMessage && (
          <div className="mb-6 rounded-xl border border-rose-400/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
            {errorMessage}
          </div>
        )}

        {urlCode && (
          <div className="mb-6 rounded-2xl border border-emerald-400/45 bg-emerald-950/40 p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  Multiplayer Invite
                </div>
                <div className="mt-0.5 text-sm text-slate-100">
                  You&apos;re invited to Room{' '}
                  <span className="font-mono font-bold text-amber-300">{urlCode}</span> — enter your
                  name to jump straight in!
                </div>
                <input
                  type="text"
                  maxLength={22}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your name"
                  aria-label="Your name for joining room"
                  className="mt-3 w-full max-w-xs rounded-xl border border-emerald-400/35 bg-[#071117] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-300 focus:outline-none"
                />
              </div>
              <button
                type="button"
                disabled={isConnecting}
                onClick={() => onJoinRoom(urlCode, cleanName)}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-[#041410] transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isConnecting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Joining…</span>
                  </>
                ) : (
                  <>
                    <span>Join {urlCode}</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Offline Mode */}
          <div className="flex flex-col justify-between rounded-2xl border border-white/12 bg-[#0c1426] p-6 sm:p-7 shadow-xl hover:border-amber-400/40 transition-colors">
            <div>
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-sky-400/30 bg-sky-500/12 text-sky-300">
                <WifiOff className="h-6 w-6" />
              </div>
              <h2 className="mt-4 font-['Barlow_Condensed'] text-3xl font-bold tracking-wide text-white">
                Offline Mode
              </h2>
              <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                Solo auction and 14-match league season against 9 AI franchises. Runs completely
                locally with zero waiting.
              </p>
              <div className="mt-5 grid grid-cols-2 gap-2.5 text-xs text-slate-300">
                <div className="rounded-xl border border-white/8 bg-white/[0.04] px-3 py-2">
                  10 Original T20 Teams
                </div>
                <div className="rounded-xl border border-white/8 bg-white/[0.04] px-3 py-2">
                  225 Players · 23 Sets
                </div>
                <div className="rounded-xl border border-white/8 bg-white/[0.04] px-3 py-2">
                  ₹120 Cr · Up to 4 Retains
                </div>
                <div className="rounded-xl border border-white/8 bg-white/[0.04] px-3 py-2">
                  1-Min 3D Stadium Matches
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onStartOffline}
              className="mt-7 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-3.5 text-sm font-bold text-[#0b101b] hover:bg-amber-400 transition-colors"
            >
              <span>Play Offline</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {/* Play with Friends Multiplayer Mode */}
          <div className="flex flex-col justify-between rounded-2xl border border-emerald-400/30 bg-[#0b1a1e] p-6 sm:p-7 shadow-xl">
            <div>
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-400/35 bg-emerald-500/15 text-emerald-300">
                <Users className="h-6 w-6" />
              </div>
              <h2 className="mt-4 font-['Barlow_Condensed'] text-3xl font-bold tracking-wide text-white">
                Play with Friends
              </h2>
              <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                Live multiplayer room synced in real time. Bid head-to-head, sledge rivals in Hindi,
                and fill empty franchise seats with AI.
              </p>

              {/* Player Name */}
              <div className="mt-5">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Your Name
                </label>
                <input
                  type="text"
                  maxLength={22}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full rounded-xl border border-white/15 bg-[#071117] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                />
              </div>

              {/* Join Room Code */}
              <div className="mt-3.5">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Join Existing Room (Optional)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={8}
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    placeholder="ROOM CODE"
                    className="flex-1 rounded-xl border border-white/15 bg-[#071117] px-3.5 py-2.5 font-mono text-sm font-bold tracking-widest text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none uppercase"
                  />
                  <button
                    type="button"
                    disabled={cleanCode.length < 4 || isConnecting}
                    onClick={() => onJoinRoom(cleanCode, cleanName)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-4 py-2.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    {isConnecting ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Joining…</span>
                      </>
                    ) : (
                      <span>Join Room</span>
                    )}
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={isConnecting}
              onClick={() => onCreateRoom(cleanName)}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3.5 text-sm font-bold text-[#041410] hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60 transition-colors"
            >
              {isConnecting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Connecting…</span>
                </>
              ) : (
                <>
                  <span>Create Private Room</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
