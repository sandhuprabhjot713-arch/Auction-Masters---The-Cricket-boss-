import type { CricketPlayer, TeamId } from './types';

const STORAGE_KEY = 'sheru_bhai_voice_v1';

const TEAM_NAMES_HINDI: Record<TeamId, string> = {
  MI: 'मुंबई मैरिनर्स',
  CSK: 'चेन्नई किंग्समेन',
  RCB: 'बेंगलुरु स्ट्राइकर्स',
  KKR: 'कोलकाता गार्जियंस',
  SRH: 'हैदराबाद हॉक्स',
  RR: 'जयपुर टाइगर्स',
  PBKS: 'पंजाब लायंस',
  DC: 'दिल्ली फाल्कन्स',
  LSG: 'लखनऊ चार्जर्स',
  GT: 'अहमदाबाद ग्लेडिएटर्स',
};

const CATEGORY_HINDI: Record<string, string> = {
  Batsmen: 'बैट्समैन',
  Bowlers: 'बॉलर',
  'Wicket keepers': 'विकेट कीपर',
  'All-rounders': 'ऑल-राउंडर',
};

/** Converts integer lakhs into natural spoken Hindi price phrases */
export function formatPriceHindi(lakhs: number): string {
  const rounded = Math.max(0, Math.round(lakhs));
  if (rounded >= 100) {
    const cr = Math.floor(rounded / 100);
    const rem = rounded % 100;
    if (rem === 0) return `${cr} करोड़ रुपये`;
    return `${cr} करोड़ ${rem} लाख रुपये`;
  }
  return `${rounded} लाख रुपये`;
}

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export interface CaptionPayload {
  speaker: string;
  text: string;
  isSledge?: boolean;
  isError?: boolean;
}

export type CaptionListener = (caption: CaptionPayload | null) => void;

type VoicePersona = 'sheru' | 'rival' | 'reply';

const MAX_CLIENT_CACHE = 80;

/**
 * Sheru Bhai — realistic human male Hindi voice powered by server-side /api/tts
 * (Charon deep baritone for Sheru Bhai, Fenrir/Puck lively male voices for rival sledging).
 */
class SheruBhaiHost {
  private enabled = true;
  private muted = false;
  private lastBidSpokenAt = 0;
  private captionListener: CaptionListener | null = null;
  private captionClearTimer: number | null = null;
  private activeAudio: HTMLAudioElement | null = null;
  private activeAbort: AbortController | null = null;
  private requestSeq = 0;
  private urlCache = new Map<string, string>();
  private errorToastShownAt = 0;
  private quotaPausedUntil = 0;
  private quotaNoticeShown = false;

  constructor() {
    this.enabled = this.loadEnabled();
  }

  private loadEnabled(): boolean {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === '0') return false;
    } catch {
      // ignore storage errors
    }
    return true;
  }

  public subscribeCaption(listener: CaptionListener | null) {
    this.captionListener = listener;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
    try {
      localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    if (!enabled) {
      this.stop();
    } else {
      this.quotaNoticeShown = false;
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) this.stop();
  }

  public stop() {
    this.requestSeq += 1;
    if (this.activeAbort) {
      this.activeAbort.abort();
      this.activeAbort = null;
    }
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch {
        // ignore audio stop errors
      }
      this.activeAudio = null;
    }
    if (this.captionClearTimer !== null) {
      window.clearTimeout(this.captionClearTimer);
      this.captionClearTimer = null;
    }
    this.captionListener?.(null);
  }

  private setCachedUrl(key: string, url: string) {
    if (this.urlCache.size >= MAX_CLIENT_CACHE) {
      const oldestKey = this.urlCache.keys().next().value;
      if (oldestKey !== undefined) {
        const oldUrl = this.urlCache.get(oldestKey);
        if (oldUrl) URL.revokeObjectURL(oldUrl);
        this.urlCache.delete(oldestKey);
      }
    }
    this.urlCache.set(key, url);
  }

  private scheduleCaptionClear(delayMs: number) {
    if (this.captionClearTimer !== null) {
      window.clearTimeout(this.captionClearTimer);
    }
    this.captionClearTimer = window.setTimeout(() => {
      this.captionListener?.(null);
    }, delayMs);
  }

  private speak(
    speaker: string,
    text: string,
    opts?: {
      persona?: VoicePersona;
      urgent?: boolean;
      holdMs?: number;
      isSledge?: boolean;
    },
  ) {
    if (!this.enabled || this.muted) return;

    const persona: VoicePersona = opts?.persona ?? 'sheru';
    const urgent = opts?.urgent ?? false;
    const holdMs = opts?.holdMs ?? 3800;

    // Skip non-urgent lines while audio is actively playing so announcements stay crisp
    if (!urgent && this.activeAudio && !this.activeAudio.paused && !this.activeAudio.ended) {
      return;
    }

    if (urgent) {
      if (this.activeAbort) {
        this.activeAbort.abort();
        this.activeAbort = null;
      }
      if (this.activeAudio) {
        try {
          this.activeAudio.pause();
          this.activeAudio.currentTime = 0;
        } catch {
          // ignore pause errors
        }
        this.activeAudio = null;
      }
    }

    if (this.captionClearTimer !== null) {
      window.clearTimeout(this.captionClearTimer);
      this.captionClearTimer = null;
    }

    const displayText = text.replace(/<[^>]+>/g, '').replace(/\s{2,}/g, ' ').trim();
    this.captionListener?.({ speaker, text: displayText, isSledge: opts?.isSledge });

    const seq = ++this.requestSeq;
    const cacheKey = `${persona}::${text}`;
    const cachedUrl = this.urlCache.get(cacheKey);

    const playBlobUrl = (url: string) => {
      if (seq !== this.requestSeq || !this.enabled || this.muted) return;
      const audio = new Audio(url);
      audio.volume = 1.0;
      this.activeAudio = audio;
      audio.onended = () => {
        if (this.activeAudio === audio) this.activeAudio = null;
        if (seq === this.requestSeq) this.scheduleCaptionClear(holdMs);
      };
      audio.onerror = () => {
        if (this.activeAudio === audio) this.activeAudio = null;
        if (seq === this.requestSeq) this.scheduleCaptionClear(holdMs);
      };
      audio.play().catch(() => {
        // Browser autoplay policy may pause before first click; clear caption cleanly
        if (this.activeAudio === audio) this.activeAudio = null;
        if (seq === this.requestSeq) this.scheduleCaptionClear(holdMs);
      });
    };

    if (cachedUrl) {
      // Refresh LRU entry
      this.urlCache.delete(cacheKey);
      this.urlCache.set(cacheKey, cachedUrl);
      playBlobUrl(cachedUrl);
      return;
    }

    if (Date.now() < this.quotaPausedUntil) {
      if (opts?.isSledge) {
        this.scheduleCaptionClear(holdMs);
      }
      return;
    }

    const controller = new AbortController();
    this.activeAbort = controller;

    // Fallback safety timer in case network stalls
    this.scheduleCaptionClear(holdMs + 5500);

    fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, persona }),
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          let errMsg = 'Could not play voice audio.';
          let retryAfterSec = 0;
          let quotaExhausted = false;
          try {
            const payload = (await res.json()) as {
              error?: string;
              retryAfterSec?: number;
              quotaExhausted?: boolean;
            };
            if (payload?.error) errMsg = payload.error;
            if (typeof payload?.retryAfterSec === 'number') retryAfterSec = payload.retryAfterSec;
            if (payload?.quotaExhausted) quotaExhausted = true;
          } catch {
            // ignore non-JSON body
          }
          if (res.status === 429 && (quotaExhausted || retryAfterSec > 0)) {
            const pauseMs = Math.max(60_000, (retryAfterSec || 60) * 1000);
            this.quotaPausedUntil = Date.now() + pauseMs;
            if (this.activeAbort === controller) this.activeAbort = null;
            if (!this.quotaNoticeShown && seq === this.requestSeq) {
              this.quotaNoticeShown = true;
              this.errorToastShownAt = performance.now();
              this.captionListener?.({ speaker: 'Voice Notice', text: errMsg, isError: true });
              this.scheduleCaptionClear(5500);
            }
            return null;
          }
          throw new Error(errMsg);
        }
        return res.blob();
      })
      .then((blob) => {
        if (!blob) return;
        if (this.activeAbort === controller) this.activeAbort = null;
        if (seq !== this.requestSeq || !this.enabled || this.muted) return;
        const url = URL.createObjectURL(blob);
        this.setCachedUrl(cacheKey, url);
        playBlobUrl(url);
      })
      .catch((err: unknown) => {
        if (this.activeAbort === controller) this.activeAbort = null;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const msg = err instanceof Error ? err.message : 'Voice service unavailable.';
        const now = performance.now();
        if (now - this.errorToastShownAt > 60000 && seq === this.requestSeq) {
          this.errorToastShownAt = now;
          this.captionListener?.({ speaker: 'Voice Notice', text: msg, isError: true });
          this.scheduleCaptionClear(4000);
        }
      });
  }

  public announceSet(setNumber: number, setName: string, category: string) {
    const catHi = CATEGORY_HINDI[category] ?? category;
    this.speak(
      'Sheru Bhai',
      `अरे वाह, शेरू भाई का सलाम! अब शुरू होता है सेट नंबर ${setNumber} — ${catHi}, ${setName}! पैडल तैयार रखो!`,
      { persona: 'sheru', urgent: true, holdMs: 2600 },
    );
  }

  /** Seamlessly introduces both a new set and its opening player in one lifelike take */
  public announceSetAndLot(player: CricketPlayer) {
    const price = formatPriceHindi(player.basePriceLakhs);
    const catHi = CATEGORY_HINDI[player.category] ?? player.category;
    this.lastBidSpokenAt = 0;
    this.speak(
      'Sheru Bhai',
      `शेरू भाई का सलाम! अब सेट नंबर ${player.setNumber}, ${catHi} — ${player.set}! पहला खिलाड़ी है ${player.name}, बेस प्राइस ${price}... लगाओ बोली, शेरों!`,
      { persona: 'sheru', urgent: true, holdMs: 2800 },
    );
  }

  public announceLot(player: CricketPlayer, isNewSet = false) {
    if (isNewSet) {
      this.announceSetAndLot(player);
      return;
    }
    const price = formatPriceHindi(player.basePriceLakhs);
    const text = pickRandom([
      `अब मंच पर आ रहे हैं... ${player.name}! बेस प्राइस ${price}। लगाओ बोली, शेरों!`,
      `अगला सितारा — ${player.name}! शुरुआती कीमत ${price}!`,
      `देखते हैं कौन ले जाएगा... ${player.name}! बेस प्राइस ${price}। कौन खोल रहा है खाता?`,
    ]);
    this.lastBidSpokenAt = 0;
    this.speak('Sheru Bhai', text, { persona: 'sheru', urgent: true, holdMs: 2600 });
  }

  public announceBid(teamId: TeamId, amountLakhs: number, isOpening: boolean) {
    const now = performance.now();
    // Throttle rapid mid-war bids so the real human voice never stutters or burns extra quota
    if (!isOpening && now - this.lastBidSpokenAt < 3400) return;
    this.lastBidSpokenAt = now;

    const team = TEAM_NAMES_HINDI[teamId];
    const price = formatPriceHindi(amountLakhs);

    const text = isOpening
      ? `${price}! ${team} ने खोला खाता!`
      : pickRandom([
          `${price}! अब ${team} आगे! कौन करेगा मुकाबला?`,
          `अरे वाह! ${team} की दहाड़... ${price}!`,
          `बढ़ती बोली! ${price}, ${team} के नाम!`,
        ]);

    this.speak('Sheru Bhai', text, { persona: 'sheru', urgent: isOpening, holdMs: 2200 });
  }

  public announceGoingOnce(teamId: TeamId | null, amountLakhs: number) {
    const price = formatPriceHindi(amountLakhs);
    const team = teamId ? TEAM_NAMES_HINDI[teamId] : '';
    this.speak(
      'Sheru Bhai',
      team ? `एक बार! ${price}, ${team} के लिए!` : `एक बार!`,
      { persona: 'sheru', urgent: true, holdMs: 1800 },
    );
  }

  public announceGoingTwice(teamId: TeamId | null, amountLakhs: number) {
    const price = formatPriceHindi(amountLakhs);
    const team = teamId ? TEAM_NAMES_HINDI[teamId] : '';
    this.speak(
      'Sheru Bhai',
      team ? `दो बार! आखिरी मौका... ${price}, ${team}!` : `दो बार! आखिरी मौका!`,
      { persona: 'sheru', urgent: true, holdMs: 1800 },
    );
  }

  public announceSold(playerName: string, teamId: TeamId, amountLakhs: number) {
    const team = TEAM_NAMES_HINDI[teamId];
    const price = formatPriceHindi(amountLakhs);
    this.speak(
      'Sheru Bhai',
      pickRandom([
        `बिक गए! ${playerName} गए ${team} के पास, ${price} में! जबरदस्त डील!`,
        `सोल्ड! हथौड़ा गिरा... ${playerName} अब हैं ${team} के शेर, ${price} में!`,
      ]),
      { persona: 'sheru', urgent: true, holdMs: 2600 },
    );
  }

  public announceUnsold(playerName: string) {
    this.speak(
      'Sheru Bhai',
      `अनसोल्ड! किसी ने बोली नहीं लगाई... ${playerName} वापस डगआउट में।`,
      { persona: 'sheru', urgent: true, holdMs: 2400 },
    );
  }

  /** Speaks a witty rival-table sledge in distinct lively male voices */
  public speakSledge(fromTeamId: TeamId, hindiSpeech: string, isReply: boolean) {
    const team = TEAM_NAMES_HINDI[fromTeamId];
    const expressive = isReply ? `हाहा, सुनो भाई! ${hindiSpeech}` : `${hindiSpeech}`;
    this.speak(team, expressive, {
      persona: isReply ? 'reply' : 'rival',
      urgent: true,
      holdMs: 2800,
      isSledge: true,
    });
  }
}

export const hindiHost = new SheruBhaiHost();
