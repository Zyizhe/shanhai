import { useGameStore } from '@/store/useGameStore';
import { duckBgm } from '@/utils/bgm';

const MANIFEST_URL = './audio/voice/manifest.json';

let manifestPromise: Promise<string[]> | null = null;
let manifestLoaded = false;
let availableVoices = new Set<string>();

let voiceCtx: AudioContext | null = null;
let voiceUnlocked = false;
let currentSource: AudioBufferSourceNode | null = null;
let currentVoiceAudio: HTMLAudioElement | null = null;
let playSeq = 0;

const bufferCache = new Map<string, AudioBuffer>();
const loadingBuffers = new Map<string, Promise<AudioBuffer | null>>();

function readVoiceSettings(): { enabled: boolean; volume: number } {
  try {
    const s = useGameStore.getState().save.settings;
    if (s.muted) return { enabled: false, volume: 0 };
    const enabled = s.voiceEnabled ?? true;
    const rawVol =
      typeof s.voiceVolume === 'number' && Number.isFinite(s.voiceVolume) ? s.voiceVolume : 0.9;
    const volume = Math.max(0, Math.min(1, rawVol));
    return { enabled: enabled && volume > 0.001, volume };
  } catch {
    return { enabled: false, volume: 0 };
  }
}

function ensureVoiceCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (voiceCtx) return voiceCtx;

  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;

  try {
    voiceCtx = new Ctor();
    return voiceCtx;
  } catch {
    return null;
  }
}

/**
 * 在首次用户触摸时解锁独立语音 AudioContext，确保 iOS Safari 自动战斗触发大招时不被拦截。
 */
export function unlockVoiceAudio(): void {
  if (typeof window === 'undefined') return;
  const ctx = ensureVoiceCtx();
  if (!ctx) return;

  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  if (voiceUnlocked) return;
  voiceUnlocked = true;

  try {
    const silent = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = silent;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // Ignore silent unlock errors
  }
}

function loadVoiceBuffer(spiritId: string): Promise<AudioBuffer | null> {
  const cached = bufferCache.get(spiritId);
  if (cached) return Promise.resolve(cached);

  const pending = loadingBuffers.get(spiritId);
  if (pending) return pending;

  const ctx = ensureVoiceCtx();
  if (!ctx || typeof fetch === 'undefined') {
    return Promise.resolve(null);
  }

  const url = `./audio/voice/${encodeURIComponent(spiritId)}.m4a`;
  const req = fetch(url)
    .then(async (res) => {
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr);
      bufferCache.set(spiritId, decoded);
      return decoded;
    })
    .catch((): AudioBuffer | null => null)
    .finally(() => {
      loadingBuffers.delete(spiritId);
    });

  loadingBuffers.set(spiritId, req);
  return req;
}

/**
 * 幂等预加载配音清单（仅 fetch 一次 manifest.json）。
 * 后续仅对清单内确认存在的 spiritId 发起 .m4a 请求，保证零 404 报错。
 */
export function preloadVoiceManifest(): Promise<string[]> {
  if (manifestPromise) return manifestPromise;
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    manifestLoaded = true;
    manifestPromise = Promise.resolve([]);
    return manifestPromise;
  }

  const promise: Promise<string[]> = fetch(MANIFEST_URL)
    .then(async (res): Promise<string[]> => {
      if (!res.ok) return [];
      const data = (await res.json()) as unknown;
      if (
        !data ||
        typeof data !== 'object' ||
        Array.isArray(data) ||
        !('voices' in data) ||
        !Array.isArray((data as { voices?: unknown }).voices)
      ) {
        return [];
      }
      const rawVoices = (data as { voices: unknown[] }).voices;
      const list = Array.from(
        new Set(
          rawVoices.filter(
            (id): id is string => typeof id === 'string' && id.trim().length > 0,
          ),
        ),
      );
      availableVoices = new Set(list);
      return list;
    })
    .catch((): string[] => [])
    .finally(() => {
      manifestLoaded = true;
    });

  manifestPromise = promise;
  return promise;
}

export function hasSpiritVoice(spiritId: string): boolean {
  if (!spiritId) return false;
  return availableVoices.has(spiritId);
}

export function getLoadedVoiceCount(): number {
  return availableVoices.size;
}

export function stopSpiritVoice(): void {
  if (currentSource) {
    try {
      currentSource.onended = null;
      currentSource.stop();
      currentSource.disconnect();
    } catch {
      // Ignore already-stopped source errors
    }
    currentSource = null;
  }

  if (currentVoiceAudio) {
    try {
      currentVoiceAudio.pause();
      currentVoiceAudio.currentTime = 0;
    } catch {
      // Ignore playback cleanup glitches
    }
    currentVoiceAudio = null;
  }
}

function playFallbackElement(spiritId: string, volume: number): void {
  stopSpiritVoice();
  duckBgm(2600);

  try {
    const audio = new Audio(`./audio/voice/${encodeURIComponent(spiritId)}.m4a`);
    audio.preload = 'auto';
    audio.volume = volume;
    currentVoiceAudio = audio;

    const cleanup = () => {
      if (currentVoiceAudio === audio) {
        currentVoiceAudio = null;
      }
    };
    audio.addEventListener('ended', cleanup, { once: true });
    audio.addEventListener('error', cleanup, { once: true });

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      void playPromise.catch(() => {
        cleanup();
      });
    }
  } catch {
    currentVoiceAudio = null;
  }
}

function startBufferPlayback(
  ctx: AudioContext,
  buffer: AudioBuffer,
  volume: number,
): void {
  stopSpiritVoice();
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  const duckMs = Math.round(buffer.duration * 1000) + 220;
  duckBgm(duckMs);

  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, ctx.currentTime);
  src.connect(gain);
  gain.connect(ctx.destination);

  currentSource = src;
  src.onended = () => {
    if (currentSource === src) {
      currentSource = null;
    }
    try {
      src.disconnect();
      gain.disconnect();
    } catch {
      // Ignore disconnect errors
    }
  };
  src.start(0);
}

/**
 * 播放神兽大招人声配音（Web Audio AudioBuffer 缓存为主，<audio> 兜底）。
 * 严格受 manifest 白名单约束；若未配置对应语音则优雅静默，绝不调用机械 TTS 且零网络报错。
 */
export function playSpiritVoice(spiritId: string): void {
  if (typeof window === 'undefined' || !spiritId) return;

  const mySeq = ++playSeq;

  const run = async () => {
    if (!manifestLoaded) {
      await preloadVoiceManifest();
    }
    if (mySeq !== playSeq) return;

    const { enabled, volume } = readVoiceSettings();
    if (!enabled) return;
    if (!hasSpiritVoice(spiritId)) return;

    const ctx = ensureVoiceCtx();
    if (ctx) {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const cached = bufferCache.get(spiritId);
      if (cached) {
        startBufferPlayback(ctx, cached, volume);
        return;
      }

      const decoded = await loadVoiceBuffer(spiritId);
      if (mySeq !== playSeq) return;
      const latest = readVoiceSettings();
      if (!latest.enabled) return;

      if (decoded) {
        startBufferPlayback(ctx, decoded, latest.volume);
        return;
      }
    }

    playFallbackElement(spiritId, volume);
  };

  void run();
}
