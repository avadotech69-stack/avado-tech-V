export type SceneId = 1 | 2 | 3 | 4 | 5;

export interface SceneDefinition {
  id: SceneId;
  name: string;
  banglaLabel: string;
  start: number;
  end: number;
  voStart: number;
  voMaxEnd: number;
  voText: string;
}

export interface ContactDetails {
  website: string;
  phone: string;
  email: string;
}

export const TOTAL_DURATION = 40;

export const VIDEO_COLORS = {
  deepGreen: '#0B4A35',
  deepGreenDark: '#063223',
  deepGreenMid: '#116247',
  emeraldGlow: '#10B981',
  white: '#FFFFFF',
  warmYellow: '#F5C542',
  warmYellowBright: '#FCD34D',
  slateInk: '#0D1F18',
  mutedMint: '#A7D7C5',
} as const;

export const EXACT_SCREEN_TEXT = {
  calloutCatalog: 'লাইভ ক্যাটালগ',
  calloutPriceStock: 'দাম + স্টক',
  ctaHeadline: 'আজই যোগাযোগ করুন',
  brandName: 'Avado Tech',
  domainBadge: '.com',
  freeBadge: 'FREE',
} as const;

export const DEFAULT_CONTACT_DETAILS: ContactDetails = {
  website: 'avadotech.com',
  phone: '+880 1XXX-XXXXXX',
  email: 'hello@avadotech.com',
};

export const SCENES: readonly SceneDefinition[] = [
  {
    id: 1,
    name: 'Problem & Chatbot Intro',
    banglaLabel: 'সমস্যা ও সমাধান',
    start: 0,
    end: 9,
    voStart: 0.2,
    voMaxEnd: 8.85,
    voText:
      'ভাবুন তো, আপনার ওয়েবসাইটে যদি একটা চ্যাটবট থাকত — কাস্টমারকে আর প্রোডাক্ট খুঁজে বের করতে হতো না, কতক্ষণে ডেলিভারি হবে সেটাও এক মেসেজেই জানা যেত!',
  },
  {
    id: 2,
    name: 'Phone Reveal',
    banglaLabel: 'দেখুন কীভাবে কাজ করে',
    start: 9,
    end: 11,
    voStart: 9.05,
    voMaxEnd: 10.95,
    voText: 'দেখুন, কীভাবে কাজ করে!',
  },
  {
    id: 3,
    name: 'Live Catalog Demo',
    banglaLabel: 'লাইভ ডেমো',
    start: 11,
    end: 28,
    // Typing begins in source ~0:04.5 -> 1.5s into Scene 3 = 12.5s
    voStart: 12.45,
    voMaxEnd: 27.6,
    voText:
      'শুধু লিখুন — ২৫০০ টাকার মধ্যে কোন মাছ আছে? এআই সঙ্গে সঙ্গে লাইভ ক্যাটালগ থেকে দাম আর স্টকসহ সব অপশন দেখিয়ে দিচ্ছে!',
  },
  {
    id: 4,
    name: 'Stack & Free Bonuses',
    banglaLabel: 'ফিচার ও টেকনোলজি',
    start: 28,
    end: 36,
    voStart: 28.2,
    voMaxEnd: 35.85,
    voText:
      'আভাডো টেক অল্প খরচেই দিচ্ছে এআই চ্যাটবটসহ প্রফেশনাল ওয়েবসাইট। নোড জেএস আর রিঅ্যাক্টে তৈরি, তাই সুপার ফাস্ট — সাথে ফ্রি ডট কম ডোমেইন আর হোস্টিং!',
  },
  {
    id: 5,
    name: 'Growth & Contact CTA',
    banglaLabel: 'আজই যোগাযোগ করুন',
    start: 36,
    end: 40,
    voStart: 36.05,
    voMaxEnd: 39.85,
    voText:
      'আপনার ব্যবসাকে অনলাইনে বড় করতে আজই যোগাযোগ করুন আভাডো টেকের সাথে।',
  },
] as const;

export const SCENE3_CLIP_DURATION = 16.634;

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function clampTime(t: number): number {
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, Math.min(TOTAL_DURATION, t));
}

export function easeOutCubic(x: number): number {
  const c = clamp01(x);
  return 1 - Math.pow(1 - c, 3);
}

export function easeInOutCubic(x: number): number {
  const c = clamp01(x);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

export function springPop(x: number): number {
  const c = clamp01(x);
  if (c === 0) return 0;
  if (c === 1) return 1;
  const c4 = (2 * Math.PI) / 3;
  return Math.pow(2, -9 * c) * Math.sin((c * 10 - 0.75) * c4) + 1;
}

export interface ActiveSceneState {
  scene: SceneDefinition;
  localTime: number;
  progress: number;
}

export function getSceneAtTime(t: number): ActiveSceneState {
  const clamped = clampTime(t);
  for (let i = 0; i < SCENES.length; i++) {
    const s = SCENES[i];
    const isLast = i === SCENES.length - 1;
    if (clamped >= s.start && (clamped < s.end || (isLast && clamped <= s.end))) {
      const duration = s.end - s.start;
      const localTime = clamped - s.start;
      return {
        scene: s,
        localTime,
        progress: clamp01(localTime / duration),
      };
    }
  }
  const fallback = SCENES[0];
  return { scene: fallback, localTime: 0, progress: 0 };
}

/**
 * Maps master timeline t (0..40) to the retimed H.264 clip (0..16.634s).
 * Scene 3 spans 11.0s..28.0s; the retimed clip starts at 11.15s after Scene 2 settles.
 */
export function mapMasterTimeToClipTime(t: number): {
  isActive: boolean;
  clipTime: number;
  phase: 'idle' | 'typing-1x' | 'typing-loading-3x' | 'results-1x';
} {
  const clamped = clampTime(t);
  if (clamped < 11.0 || clamped >= 28.0) {
    return { isActive: false, clipTime: 0, phase: 'idle' };
  }
  const clipElapsed = Math.max(0, Math.min(SCENE3_CLIP_DURATION - 0.02, clamped - 11.15));
  let phase: 'typing-1x' | 'typing-loading-3x' | 'results-1x' = 'typing-1x';
  if (clipElapsed >= 6.667) {
    phase = 'results-1x';
  } else if (clipElapsed >= 3.0) {
    phase = 'typing-loading-3x';
  }
  return {
    isActive: true,
    clipTime: clipElapsed,
    phase,
  };
}

export interface CalloutVisualState {
  liveCatalogVisible: boolean;
  liveCatalogProgress: number;
  priceStockVisible: boolean;
  priceStockProgress: number;
}

/**
 * Computes exact animation state for Scene 3 callouts:
 * - "লাইভ ক্যাটালগ" appears when "Checking live catalog..." appears in the retimed clip (~16.05s..17.85s)
 * - "দাম + স্টক" appears when the fish results list appears (~17.82s..24.2s)
 */
export function getCalloutStates(t: number): CalloutVisualState {
  const clamped = clampTime(t);

  // "Checking live catalog..." appears at ~4.9s..6.67s in clip => ~16.05s..17.82s master
  const catStart = 16.05;
  const catEnd = 17.85;
  let liveCatalogProgress = 0;
  const liveCatalogVisible = clamped >= catStart && clamped <= catEnd;
  if (liveCatalogVisible) {
    if (clamped < catStart + 0.25) {
      liveCatalogProgress = springPop((clamped - catStart) / 0.25);
    } else if (clamped > catEnd - 0.2) {
      liveCatalogProgress = clamp01((catEnd - clamped) / 0.2);
    } else {
      liveCatalogProgress = 1;
    }
  }

  // Results list appears at 6.67s in clip => ~17.82s master
  const priceStart = 17.82;
  const priceEnd = 24.5;
  let priceStockProgress = 0;
  const priceStockVisible = clamped >= priceStart && clamped <= priceEnd;
  if (priceStockVisible) {
    if (clamped < priceStart + 0.3) {
      priceStockProgress = springPop((clamped - priceStart) / 0.3);
    } else if (clamped > priceEnd - 0.3) {
      priceStockProgress = clamp01((priceEnd - clamped) / 0.3);
    } else {
      priceStockProgress = 1;
    }
  }

  return {
    liveCatalogVisible,
    liveCatalogProgress,
    priceStockVisible,
    priceStockProgress,
  };
}

export function formatTimecode(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
