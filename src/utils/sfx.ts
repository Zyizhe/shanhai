import { useGameStore } from '@/store/useGameStore';
import type { Faction, Rarity } from '@/types/game';

/** 全部真实录制 CC0 游戏音效采样（iOS Safari 原生 AAC .m4a，相对路径兼容 GitHub Pages /shanhai/） */
const SFX_FILES = {
  'heavy-axe': './audio/sfx/heavy-axe.m4a',
  'sword-slash': './audio/sfx/sword-slash.m4a',
  'fire-burst': './audio/sfx/fire-burst.m4a',
  'bow-shot': './audio/sfx/bow-shot.m4a',
  'thunder-crack': './audio/sfx/thunder-crack.m4a',
  'water-surge': './audio/sfx/water-surge.m4a',
  'ice-shatter': './audio/sfx/ice-shatter.m4a',
  'glass-shatter': './audio/sfx/glass-shatter.m4a',
  'shield-clang': './audio/sfx/shield-clang.m4a',
  'poison-hiss': './audio/sfx/poison-hiss.m4a',
  'heal-chime': './audio/sfx/heal-chime.m4a',
  'crit-impact': './audio/sfx/crit-impact.m4a',
  'gong-ult': './audio/sfx/gong-ult.m4a',
  'whoosh-dodge': './audio/sfx/whoosh-dodge.m4a',
  'card-flip': './audio/sfx/card-flip.m4a',
} as const;

type SfxKey = keyof typeof SFX_FILES;

const SFX_KEYS = Object.keys(SFX_FILES) as SfxKey[];

let audioCtx: AudioContext | null = null;
let masterBus: AudioNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let lastChargeAt = 0;

const sampleBuffers = new Map<SfxKey, AudioBuffer>();
const samplePromises = new Map<SfxKey, Promise<AudioBuffer | null>>();
let preloadStarted = false;

function getSfxVolume(): number {
  try {
    const s = useGameStore.getState().save.settings;
    if (s.muted) return 0;
    const raw =
      typeof s.sfxVolume === 'number' && Number.isFinite(s.sfxVolume)
        ? s.sfxVolume
        : 0.85;
    return Math.max(0, Math.min(1, raw));
  } catch {
    return 0.85;
  }
}

function ensureCtxRaw(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    if (!audioCtx) {
      audioCtx = new Ctor();
      if (typeof audioCtx.createDynamicsCompressor === 'function') {
        const comp = audioCtx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-7, audioCtx.currentTime);
        comp.knee.setValueAtTime(12, audioCtx.currentTime);
        comp.ratio.setValueAtTime(4, audioCtx.currentTime);
        comp.attack.setValueAtTime(0.003, audioCtx.currentTime);
        comp.release.setValueAtTime(0.12, audioCtx.currentTime);
        comp.connect(audioCtx.destination);
        masterBus = comp;
      } else {
        masterBus = audioCtx.destination;
      }
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function getCtx(): { ctx: AudioContext; out: AudioNode; vol: number } | null {
  const vol = getSfxVolume();
  if (vol <= 0.001) return null;
  const ctx = ensureCtxRaw();
  if (!ctx) return null;
  // 首次在浏览器播放任意音效时顺带启动静默预加载，保证后续点击零延迟
  if (!preloadStarted) {
    preloadSamples(ctx);
  }
  return { ctx, out: masterBus ?? ctx.destination, vol };
}

function decodeBufferCompat(ctx: AudioContext, ab: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise<AudioBuffer>((resolve, reject) => {
    try {
      const cloned = ab.slice(0);
      const maybePromise = ctx.decodeAudioData(
        cloned,
        (decoded) => resolve(decoded),
        (err) => reject(err ?? new Error('decodeAudioData failed')),
      );
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(resolve, reject);
      }
    } catch (err) {
      reject(err);
    }
  });
}

function loadSample(ctx: AudioContext, key: SfxKey): Promise<AudioBuffer | null> {
  const cached = sampleBuffers.get(key);
  if (cached) return Promise.resolve(cached);
  const inflight = samplePromises.get(key);
  if (inflight) return inflight;
  if (typeof fetch !== 'function') return Promise.resolve(null);

  const p = fetch(SFX_FILES[key])
    .then((res) => {
      if (!res.ok) return null;
      return res.arrayBuffer();
    })
    .then((ab) => (ab ? decodeBufferCompat(ctx, ab) : null))
    .then((buf) => {
      if (buf) sampleBuffers.set(key, buf);
      return buf;
    })
    .catch(() => null);

  samplePromises.set(key, p);
  return p;
}

function preloadSamples(ctx: AudioContext): void {
  if (preloadStarted || typeof fetch !== 'function') return;
  preloadStarted = true;
  for (const key of SFX_KEYS) {
    void loadSample(ctx, key);
  }
}

interface SamplePlayOptions {
  gain?: number;
  rate?: number;
  /** 随机音高抖动幅度（如 0.06 表示 0.94..1.06） */
  jitter?: number;
  /** 相对于 ctx.currentTime 的延迟秒数 */
  delay?: number;
  lp?: number;
  hp?: number;
  maxDuration?: number;
  fadeOut?: number;
}

function playSample(
  ctx: AudioContext,
  out: AudioNode,
  key: SfxKey,
  vol: number,
  opts: SamplePlayOptions = {},
): boolean {
  const buf = sampleBuffers.get(key);
  if (!buf) {
    // 异步补加载（不阻塞当前帧）
    void loadSample(ctx, key);
    return false;
  }

  try {
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const baseRate = opts.rate ?? 1.0;
    const jitter = opts.jitter ?? 0;
    const rateFactor = jitter > 0 ? 1 + (Math.random() * 2 - 1) * jitter : 1;
    const finalRate = Math.max(0.35, Math.min(2.6, baseRate * rateFactor));
    src.playbackRate.setValueAtTime(finalRate, ctx.currentTime);

    const g = ctx.createGain();
    const peak = Math.max(0.0002, (opts.gain ?? 0.9) * vol);
    const startAt = ctx.currentTime + Math.max(0, opts.delay ?? 0);
    g.gain.setValueAtTime(peak, startAt);

    let tail: AudioNode = src;
    if (opts.hp && opts.hp > 20) {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(opts.hp, startAt);
      tail.connect(hp);
      tail = hp;
    }
    if (opts.lp && opts.lp > 80) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(opts.lp, startAt);
      tail.connect(lp);
      tail = lp;
    }

    tail.connect(g);
    g.connect(out);

    const naturalDur = buf.duration / finalRate;
    if (opts.maxDuration && opts.maxDuration > 0 && opts.maxDuration < naturalDur) {
      const fo = Math.min(opts.fadeOut ?? 0.06, opts.maxDuration * 0.45);
      const stopAt = startAt + opts.maxDuration;
      g.gain.setValueAtTime(peak, Math.max(startAt, stopAt - fo));
      g.gain.exponentialRampToValueAtTime(0.0001, stopAt);
      src.start(startAt);
      src.stop(stopAt + 0.02);
    } else {
      src.start(startAt);
    }
    return true;
  } catch {
    return false;
  }
}

// ==================== 轻量合成兜底（采样解码前 / Node 单测环境） ====================

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const len = Math.floor(ctx.sampleRate * 1.0);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buf;
  return buf;
}

function playTone(
  ctx: AudioContext,
  out: AudioNode,
  freq: number,
  startAt: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
  freqEnd?: number,
  attack = 0.012,
): void {
  const safePeak = Math.max(0.0002, gainPeak);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(32, freq), startAt);
  if (freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(32, freqEnd), startAt + duration);
  }
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.linearRampToValueAtTime(safePeak, startAt + Math.min(attack, duration * 0.45));
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  osc.connect(gain);
  gain.connect(out);
  osc.start(startAt);
  osc.stop(startAt + duration + 0.025);
}

function playFilteredNoise(
  ctx: AudioContext,
  out: AudioNode,
  startAt: number,
  duration: number,
  filterType: BiquadFilterType,
  freqStart: number,
  freqEnd: number,
  q: number,
  gainPeak: number,
  attack = 0.008,
): void {
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(Math.max(40, freqStart), startAt);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startAt + duration);
  filter.Q.setValueAtTime(q, startAt);
  const gain = ctx.createGain();
  const safePeak = Math.max(0.0002, gainPeak);
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.linearRampToValueAtTime(safePeak, startAt + Math.min(attack, duration * 0.4));
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(out);
  src.start(startAt);
  src.stop(startAt + duration + 0.03);
}

function playBronzeBellSynth(
  ctx: AudioContext,
  out: AudioNode,
  freq: number,
  startAt: number,
  duration: number,
  gainPeak: number,
): void {
  const partials: [number, number, number][] = [
    [1.0, 1.0, 1.0],
    [1.502, 0.34, 0.72],
    [2.015, 0.24, 0.56],
  ];
  for (const [ratio, amp, decayScale] of partials) {
    playTone(ctx, out, freq * ratio, startAt, duration * decayScale, 'sine', gainPeak * amp, undefined, 0.01);
  }
}

// ==================== 保留全部 19 个导出函数签名 ====================

/** iOS Safari 首次触控静默解锁 Web Audio 上下文，并异步预加载全部真实 CC0 .m4a 采样 */
export function unlockAudio(): void {
  const ctx = ensureCtxRaw();
  if (!ctx) return;
  try {
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // Ignore silent unlock failures
  }
  preloadSamples(ctx);
}

/** 轻敲木鱼/玉佩按钮反馈（柔和温润不吵耳） */
export function playTap(): void {
  const res = getCtx();
  if (!res) return;
  const { ctx, out, vol } = res;
  const now = ctx.currentTime;
  playTone(ctx, out, 520, now, 0.055, 'triangle', 0.062 * vol, 360, 0.006);
}

/** 画符落墨轻扫声（真实纸符摩擦采样） */
export function playBrush(): void {
  const res = getCtx();
  if (!res) return;
  const { ctx, out, vol } = res;
  const played = playSample(ctx, out, 'card-flip', vol, {
    gain: 0.36,
    rate: 0.86,
    jitter: 0.08,
    hp: 900,
    maxDuration: 0.14,
    fadeOut: 0.05,
  });
  if (!played) {
    const now = ctx.currentTime;
    playFilteredNoise(ctx, out, now, 0.08, 'bandpass', 1100, 1900, 1.8, 0.025 * vol, 0.01);
  }
}

/** 召唤开奖五声阶音效（融合真实采样与鎏金泛音） */
export function playSummonReveal(rarity: Rarity): void {
  const res = getCtx();
  if (!res) return;
  const { ctx, out, vol } = res;
  const now = ctx.currentTime;
  if (rarity === 'R') {
    playSample(ctx, out, 'card-flip', vol, { gain: 0.45, jitter: 0.05 });
    playTone(ctx, out, 392, now, 0.24, 'sine', 0.07 * vol, 440);
    return;
  }
  if (rarity === 'SR') {
    playSample(ctx, out, 'heal-chime', vol, { gain: 0.56, rate: 1.02 });
    [440, 523.25, 659.25].forEach((f, idx) => {
      playTone(ctx, out, f, now + idx * 0.065, 0.3, 'triangle', 0.065 * vol);
    });
    return;
  }
  if (rarity === 'SSR') {
    playSample(ctx, out, 'thunder-crack', vol, { gain: 0.68, maxDuration: 1.2, fadeOut: 0.4 });
    playSample(ctx, out, 'gong-ult', vol, { gain: 0.48, delay: 0.08 });
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      playTone(ctx, out, f, now + idx * 0.06, 0.48, 'triangle', 0.062 * vol);
    });
    return;
  }
  // SP
  playSample(ctx, out, 'glass-shatter', vol, { gain: 0.85 });
  playSample(ctx, out, 'gong-ult', vol, { gain: 0.82, delay: 0.04 });
  [392.0, 523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
    playTone(ctx, out, f, now + 0.08 + idx * 0.055, 0.72, 'triangle', 0.058 * vol);
  });
}

/** 空气银行假支付清脆到账「叮咚」声 */
export function playPaymentDing(): void {
  const res = getCtx();
  if (!res) return;
  const { ctx, out, vol } = res;
  const now = ctx.currentTime;
  playSample(ctx, out, 'heal-chime', vol, { gain: 0.35, rate: 1.24, delay: 0.04 });
  playTone(ctx, out, 987.77, now, 0.16, 'sine', 0.1 * vol);
  playTone(ctx, out, 1318.51, now + 0.09, 0.36, 'sine', 0.11 * vol);
  playTone(ctx, out, 1567.98, now + 0.18, 0.44, 'triangle', 0.068 * vol);
}

/** 升级 / 突破 / 升星清越玉声 */
export function playUpgrade(): void {
  const res = getCtx();
  if (!res) return;
  const { ctx, out, vol } = res;
  const now = ctx.currentTime;
  const ok = playSample(ctx, out, 'heal-chime', vol, { gain: 0.56, rate: 1.15, jitter: 0.03 });
  playTone(ctx, out, 587.33, now, 0.14, 'triangle', (ok ? 0.05 : 0.08) * vol);
  playTone(ctx, out, 880, now + 0.06, 0.26, 'sine', (ok ? 0.052 : 0.085) * vol);
}

/** 无损重置归元轻音 */
export function playReset(): void {
  const res = getCtx();
  if (!res) return;
  const { ctx, out, vol } = res;
  const now = ctx.currentTime;
  playSample(ctx, out, 'whoosh-dodge', vol, { gain: 0.35, rate: 0.78 });
  playTone(ctx, out, 660, now, 0.22, 'sine', 0.07 * vol, 330);
}

/** 战斗命中 / 暴击音（真实斩击/重锤采样 + 微随机音高） */
export function playHit(isCrit = false): void {
  const res = getCtx();
  if (!res) return;
  const { ctx, out, vol } = res;
  const hitOk = playSample(ctx, out, isCrit ? 'heavy-axe' : 'sword-slash', vol, {
    gain: isCrit ? 0.72 : 0.52,
    jitter: 0.06,
  });
  if (isCrit) {
    playSample(ctx, out, 'crit-impact', vol, { gain: 0.65, jitter: 0.05 });
  }
  if (!hitOk) {
    const now = ctx.currentTime;
    playTone(ctx, out, isCrit ? 340 : 220, now, isCrit ? 0.095 : 0.06, 'triangle', 0.05 * vol, 110);
  }
}

/** 蓄能大招爆发青铜大钟与战鼓 */
export function playUltCast(): void {
  const res = getCtx();
  if (!res) return;
  const { ctx, out, vol } = res;
  const ok = playSample(ctx, out, 'gong-ult', vol, { gain: 0.78, jitter: 0.03 });
  if (!ok) {
    const now = ctx.currentTime;
    playTone(ctx, out, 160, now, 0.28, 'sine', 0.1 * vol, 72);
    playBronzeBellSynth(ctx, out, 392, now + 0.02, 0.65, 0.08 * vol);
  }
}

/** 战斗大捷五声凯旋音 + 远钟灵铃 */
export function playVictory(): void {
  const res = getCtx();
  if (!res) return;
  const { ctx, out, vol } = res;
  const now = ctx.currentTime;
  playSample(ctx, out, 'heal-chime', vol, { gain: 0.62, delay: 0.06 });
  playSample(ctx, out, 'gong-ult', vol, { gain: 0.55, delay: 0.18, lp: 2800 });
  [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
    playTone(ctx, out, f, now + idx * 0.085, 0.48, 'triangle', 0.072 * vol);
  });
}

/** 惜败沉音 */
export function playDefeat(): void {
  const res = getCtx();
  if (!res) return;
  const { ctx, out, vol } = res;
  const now = ctx.currentTime;
  playSample(ctx, out, 'gong-ult', vol, { gain: 0.55, rate: 0.74, lp: 1350 });
  [392, 329.63, 261.63].forEach((f, idx) => {
    playTone(ctx, out, f, now + idx * 0.13, 0.42, 'sine', 0.065 * vol);
  });
}

/** 淬器强化打铁 / 词条命中（真实金铁盾击铁砧声） */
export function playForgeHit(isMilestone = false): void {
  const res = getCtx();
  if (!res) return;
  const { ctx, out, vol } = res;
  const ok = playSample(ctx, out, 'shield-clang', vol, {
    gain: isMilestone ? 0.85 : 0.68,
    rate: isMilestone ? 1.18 : 1.08,
    jitter: 0.05,
  });
  if (isMilestone) {
    playSample(ctx, out, 'heal-chime', vol, { gain: 0.58, delay: 0.055, rate: 1.08 });
  }
  if (!ok) {
    const now = ctx.currentTime;
    playTone(ctx, out, isMilestone ? 880 : 620, now, 0.13, 'triangle', 0.08 * vol);
  }
}

// ==================== 2.0/2.0.1 差异化抽卡与战斗真采样音效 ====================

/** 画符时音高渐升的灵韵共鸣（progress01: 0..1） */
export function playSummonCharge(progress01: number): void {
  const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (nowMs - lastChargeAt < 58) return;
  lastChargeAt = nowMs;

  const res = getCtx();
  if (!res) return;
  const { ctx, out, vol } = res;
  const now = ctx.currentTime;
  const p = Math.max(0, Math.min(1, progress01));
  const baseFreq = 261.63 * Math.pow(3.0, p);

  playTone(ctx, out, baseFreq, now, 0.13, 'sine', (0.032 + 0.04 * p) * vol, baseFreq * 1.1, 0.02);
  playTone(ctx, out, baseFreq * 1.5, now + 0.015, 0.11, 'triangle', (0.016 + 0.024 * p) * vol, baseFreq * 1.6, 0.02);
  if (p > 0.35) {
    playSample(ctx, out, 'whoosh-dodge', vol, {
      gain: 0.14 + 0.18 * p,
      rate: 0.8 + 0.65 * p,
      hp: 800,
    });
  }
}

/** 抽卡启阵爆发（真实碎屏 / 雷霆 / 青铜大钟，严格对齐第一套品质色阶） */
export function playSummonBurst(rarity: Rarity): void {
  const res = getCtx();
  if (!res) return;
  const { ctx, out, vol } = res;
  const now = ctx.currentTime;

  if (rarity === 'R') {
    // 苍蓝清涟
    playSample(ctx, out, 'water-surge', vol, { gain: 0.36, rate: 1.18, maxDuration: 0.45, fadeOut: 0.16 });
    [293.66, 440.0, 587.33].forEach((f, i) => {
      playTone(ctx, out, f, now + i * 0.055, 0.42, 'sine', 0.058 * vol, f * 1.01, 0.016);
    });
    return;
  }

  if (rarity === 'SR') {
    // 翠青玉铃和弦
    playSample(ctx, out, 'heal-chime', vol, { gain: 0.72, rate: 1.0 });
    playSample(ctx, out, 'whoosh-dodge', vol, { gain: 0.3, rate: 0.92 });
    [329.63, 392.0, 493.88, 659.25].forEach((f, i) => {
      playTone(ctx, out, f, now + i * 0.045, 0.52, 'sine', 0.052 * vol, undefined, 0.025);
    });
    return;
  }

  if (rarity === 'SSR') {
    // 紫霞真雷炸裂 + 青铜钟震 + 古筝泛音
    const tOk = playSample(ctx, out, 'thunder-crack', vol, { gain: 0.86, jitter: 0.03 });
    playSample(ctx, out, 'gong-ult', vol, { gain: 0.58, delay: 0.12, rate: 1.04 });
    const scale = [293.66, 392.0, 440.0, 587.33, 783.99, 987.77];
    scale.forEach((f, idx) => {
      playTone(ctx, out, f, now + 0.06 + idx * 0.038, 0.62, 'triangle', (tOk ? 0.048 : 0.08) * vol, undefined, 0.008);
    });
    if (!tOk) {
      playFilteredNoise(ctx, out, now, 0.065, 'bandpass', 3200, 950, 1.6, 0.14 * vol, 0.004);
      playBronzeBellSynth(ctx, out, 392.0, now + 0.16, 1.2, 0.09 * vol);
    }
    return;
  }

  // SP：0.18s 低鼓屏息 → glass-shatter.m4a 真碎屏炸裂 + gong-ult.m4a 太古大钟轰鸣 + 鎏金和弦！
  playTone(ctx, out, 98, now, 0.2, 'sine', 0.16 * vol, 44, 0.01);
  playSample(ctx, out, 'whoosh-dodge', vol, { gain: 0.36, rate: 0.72, delay: 0.02, lp: 1800 });

  const shatterOk = playSample(ctx, out, 'glass-shatter', vol, { gain: 0.96, delay: 0.18 });
  const gongOk = playSample(ctx, out, 'gong-ult', vol, { gain: 0.92, delay: 0.19, rate: 0.96 });
  playSample(ctx, out, 'crit-impact', vol, { gain: 0.52, delay: 0.18 });

  // 鎏金高频余晖和弦
  [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
    playTone(ctx, out, f, now + 0.28 + i * 0.05, 1.15, 'sine', 0.045 * vol, undefined, 0.025);
  });

  if (!shatterOk && !gongOk) {
    const burstAt = now + 0.18;
    playFilteredNoise(ctx, out, burstAt, 0.09, 'bandpass', 3600, 820, 1.3, 0.18 * vol, 0.004);
    playBronzeBellSynth(ctx, out, 196.0, burstAt, 1.8, 0.11 * vol);
    playBronzeBellSynth(ctx, out, 293.66, burstAt + 0.05, 1.5, 0.08 * vol);
  }
}

/** 真实纸牌/符纸翻折刷纸声 + 品质和弦；isFakeout 先低鼓屏息再真碎屏炸裂！ */
export function playCardFlip(rarity: Rarity, isFakeout = false): void {
  const res = getCtx();
  if (!res) return;
  const { ctx, out, vol } = res;
  const now = ctx.currentTime;

  // 真实符纸翻折声
  const flipOk = playSample(ctx, out, 'card-flip', vol, { gain: 0.86, jitter: 0.05 });
  if (!flipOk) {
    playFilteredNoise(ctx, out, now, 0.065, 'bandpass', 980, 2600, 2.0, 0.08 * vol, 0.005);
  }

  if (isFakeout) {
    // 伪装微光 → 0.18s 低鼓屏息 → 0.28s 真碎屏 + 太古钟鸣/紫雷！
    playTone(ctx, out, 392.0, now + 0.04, 0.16, 'sine', 0.048 * vol, 415);
    playTone(ctx, out, 112, now + 0.15, 0.15, 'sine', 0.14 * vol, 52, 0.008);

    if (rarity === 'SP') {
      const sOk = playSample(ctx, out, 'glass-shatter', vol, { gain: 0.96, delay: 0.28 });
      playSample(ctx, out, 'gong-ult', vol, { gain: 0.88, delay: 0.29, rate: 0.95 });
      playSample(ctx, out, 'crit-impact', vol, { gain: 0.48, delay: 0.28 });
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        playTone(ctx, out, f, now + 0.36 + i * 0.05, 1.0, 'sine', 0.044 * vol, undefined, 0.02);
      });
      if (!sOk) {
        playBronzeBellSynth(ctx, out, 293.66, now + 0.28, 1.4, 0.1 * vol);
      }
    } else {
      const sOk = playSample(ctx, out, 'glass-shatter', vol, { gain: 0.72, delay: 0.28, hp: 600 });
      playSample(ctx, out, 'thunder-crack', vol, { gain: 0.72, delay: 0.29, maxDuration: 1.1, fadeOut: 0.38 });
      playSample(ctx, out, 'gong-ult', vol, { gain: 0.56, delay: 0.30, rate: 1.06 });
      [392.0, 493.88, 587.33, 783.99].forEach((f, i) => {
        playTone(ctx, out, f, now + 0.34 + i * 0.04, 0.55, 'triangle', 0.046 * vol);
      });
      if (!sOk) {
        playBronzeBellSynth(ctx, out, 587.33, now + 0.3, 0.9, 0.08 * vol);
      }
    }
    return;
  }

  // 常规翻开品质点缀
  if (rarity === 'R') {
    playTone(ctx, out, 392.0, now + 0.05, 0.2, 'sine', 0.045 * vol, 440);
    return;
  }
  if (rarity === 'SR') {
    playSample(ctx, out, 'heal-chime', vol, { gain: 0.45, delay: 0.04, rate: 1.08 });
    return;
  }
  if (rarity === 'SSR') {
    playSample(ctx, out, 'thunder-crack', vol, { gain: 0.44, delay: 0.05, maxDuration: 0.8, fadeOut: 0.3 });
    playSample(ctx, out, 'gong-ult', vol, { gain: 0.42, delay: 0.05, rate: 1.08, maxDuration: 1.0, fadeOut: 0.35 });
    return;
  }
  // SP
  playSample(ctx, out, 'glass-shatter', vol, { gain: 0.76, delay: 0.05 });
  playSample(ctx, out, 'gong-ult', vol, { gain: 0.8, delay: 0.06, rate: 0.96 });
}

/** 差异化神兽打击音效（全部映射真实 CC0 采样 + 微随机音高 + 暴击/大招叠加层） */
export function playSpiritImpact(params: {
  spiritId?: string;
  faction?: Faction;
  vfxKind?: string;
  isCrit?: boolean;
  isUlt?: boolean;
}): void {
  const res = getCtx();
  if (!res) return;
  const { ctx, out, vol } = res;
  const id = params.spiritId ?? '';
  const vfx = (params.vfxKind ?? '').toLowerCase();

  let primaryPlayed = false;
  const playOne = (key: SfxKey, opts: SamplePlayOptions = {}) => {
    const ok = playSample(ctx, out, key, vol, {
      jitter: 0.06,
      ...opts,
    });
    if (ok) primaryPlayed = true;
    return ok;
  };

  let handled = true;
  switch (id) {
    case 'jingwei':
      playOne('bow-shot', { gain: 0.92 });
      break;
    case 'xingtian':
      playOne('heavy-axe', { gain: 0.95 });
      break;
    case 'luwu':
    case 'zouwu':
      playOne('sword-slash', { gain: 0.88 });
      break;
    case 'xingxing':
      playOne('sword-slash', { gain: 0.78, rate: 1.08 });
      break;
    case 'fuzhu':
      playOne('ice-shatter', { gain: 0.88 });
      break;
    case 'yinglong':
      playOne('thunder-crack', { gain: 0.94 });
      break;
    case 'kunpeng':
      playOne('water-surge', { gain: 0.92 });
      break;
    case 'xiangliu':
      playOne('poison-hiss', { gain: 0.86 });
      break;
    case 'xuangui':
      playOne('shield-clang', { gain: 0.92 });
      break;
    case 'zhulong':
      playOne('gong-ult', { gain: 0.88, rate: 0.90, jitter: 0.03 });
      playSample(ctx, out, 'glass-shatter', vol, { gain: 0.34, hp: 2200, delay: 0.04, jitter: 0.04 });
      break;
    case 'zhurong':
    case 'bifang':
    case 'fenghuang':
      playOne('fire-burst', { gain: 0.94 });
      break;
    case 'dangkang':
    case 'jumang':
    case 'chongming':
      playOne('heal-chime', { gain: 0.80, jitter: 0.04 });
      break;
    case 'jiuweihu':
      playOne('fire-burst', { gain: 0.72, rate: 1.08 });
      playSample(ctx, out, 'heal-chime', vol, { gain: 0.36, rate: 1.18, delay: 0.04 });
      break;
    case 'baize':
      playOne('heal-chime', { gain: 0.68, jitter: 0.04 });
      playSample(ctx, out, 'shield-clang', vol, { gain: 0.34, rate: 1.24, jitter: 0.04 });
      break;
    case 'lushu':
      playOne('whoosh-dodge', { gain: 0.68 });
      playSample(ctx, out, 'heal-chime', vol, { gain: 0.52, delay: 0.03, jitter: 0.04 });
      break;
    default:
      handled = false;
  }

  if (!handled) {
    if (vfx.includes('fire') || vfx.includes('burn')) {
      playOne('fire-burst', { gain: 0.88 });
    } else if (vfx.includes('heal') || vfx.includes('spring') || vfx.includes('buff')) {
      playOne('heal-chime', { gain: 0.76, jitter: 0.04 });
    } else if (vfx.includes('freeze') || vfx.includes('ice')) {
      playOne('ice-shatter', { gain: 0.85 });
    } else if (vfx.includes('thunder') || vfx.includes('lightning')) {
      playOne('thunder-crack', { gain: 0.88 });
    } else if (vfx.includes('water') || vfx.includes('wave')) {
      playOne('water-surge', { gain: 0.86 });
    } else if (vfx.includes('poison') || vfx.includes('venom')) {
      playOne('poison-hiss', { gain: 0.82 });
    } else if (vfx.includes('aurora') || vfx.includes('time')) {
      playOne('gong-ult', { gain: 0.78, rate: 0.92, jitter: 0.03 });
    } else if (vfx.includes('arrow') || vfx.includes('bow')) {
      playOne('bow-shot', { gain: 0.85 });
    } else if (vfx.includes('slash') || vfx.includes('claw')) {
      playOne('sword-slash', { gain: 0.82 });
    } else if (vfx.includes('shield') || vfx.includes('taunt')) {
      playOne('shield-clang', { gain: 0.84 });
    } else if (params.faction === 'chiyao') {
      playOne('fire-burst', { gain: 0.80 });
    } else if (params.faction === 'cangqing') {
      playOne('heal-chime', { gain: 0.70, jitter: 0.04 });
    } else if (params.faction === 'shuangjin') {
      playOne('sword-slash', { gain: 0.78 });
    } else if (params.faction === 'xuanming') {
      playOne('thunder-crack', { gain: 0.78 });
    } else {
      playOne('heavy-axe', { gain: 0.65 });
    }
  }

  // 采样未加载完成时的轻量化兜底
  if (!primaryPlayed) {
    const now = ctx.currentTime;
    playTone(ctx, out, 220, now, 0.08, 'triangle', 0.05 * vol, 110);
  }

  // 暴击：叠加真实重锤暴击层
  if (params.isCrit) {
    const cOk = playSample(ctx, out, 'crit-impact', vol, { gain: 0.82, jitter: 0.05 });
    if (!cOk) {
      playTone(ctx, out, 165, ctx.currentTime, 0.12, 'sine', 0.12 * vol, 56, 0.004);
    }
  }

  // 大招：叠加深沉青铜大钟与重鼓层
  if (params.isUlt) {
    const uOk = playSample(ctx, out, 'gong-ult', vol, {
      gain: 0.68,
      rate: 0.98,
      jitter: 0.03,
      delay: 0.015,
    });
    if (!uOk) {
      playTone(ctx, out, 110, ctx.currentTime, 0.36, 'sine', 0.14 * vol, 44, 0.01);
    }
  }
}

/** 大招 45° 斜切特写瞬间：破空疾风 + 深沉青铜大钟（SP/烛龙叠加裂屏晶响） */
export function playUltCutin(rarity: Rarity, faction?: Faction, spiritId?: string): void {
  const res = getCtx();
  if (!res) return;
  const { ctx, out, vol } = res;

  playSample(ctx, out, 'whoosh-dodge', vol, { gain: 0.76, rate: 0.74 });

  let gongRate = 1.02;
  if (rarity === 'SP') gongRate = 0.90;
  else if (rarity === 'SSR') gongRate = 0.97;
  else if (faction === 'cangqing') gongRate = 1.08;

  const ok = playSample(ctx, out, 'gong-ult', vol, {
    gain: rarity === 'SP' ? 0.95 : 0.78,
    rate: gongRate,
    jitter: 0.025,
    delay: 0.02,
  });

  if (rarity === 'SP' || spiritId === 'zhulong') {
    playSample(ctx, out, 'glass-shatter', vol, {
      gain: 0.62,
      delay: 0.06,
      hp: 1000,
      jitter: 0.03,
    });
  }

  if (!ok) {
    const now = ctx.currentTime;
    playBronzeBellSynth(ctx, out, rarity === 'SP' ? 146.83 : 196.0, now + 0.02, 1.2, 0.11 * vol);
  }
}

/** 轻灵破空闪避声（真实疾风挥扫采样） */
export function playDodge(): void {
  const res = getCtx();
  if (!res) return;
  const { ctx, out, vol } = res;
  const ok = playSample(ctx, out, 'whoosh-dodge', vol, { gain: 0.85, jitter: 0.07 });
  if (!ok) {
    playFilteredNoise(ctx, out, ctx.currentTime, 0.12, 'bandpass', 650, 2300, 2.4, 0.07 * vol, 0.015);
  }
}

/** 低沉墨钟散魂声 */
export function playUnitFall(): void {
  const res = getCtx();
  if (!res) return;
  const { ctx, out, vol } = res;
  const ok = playSample(ctx, out, 'gong-ult', vol, {
    gain: 0.64,
    rate: 0.76,
    lp: 1400,
    maxDuration: 1.05,
    fadeOut: 0.45,
  });
  playSample(ctx, out, 'whoosh-dodge', vol, { gain: 0.28, rate: 0.7, delay: 0.04 });
  if (!ok) {
    playBronzeBellSynth(ctx, out, 196.0, ctx.currentTime, 0.72, 0.09 * vol);
  }
}

/** 飞币/仙玉/灵符吸星落玉叮咚声（按五声音阶 G5/A5/B5/D6/E6/G6 递升，温润不刺耳） */
export function playCoinFlyDing(stepIdx: number): void {
  const res = getCtx();
  if (!res) return;
  const { ctx, out, vol } = res;
  const scale = [783.99, 880.0, 987.77, 1174.66, 1318.51, 1567.98];
  const idx = Number.isFinite(stepIdx)
    ? Math.max(0, Math.floor(stepIdx))
    : 0;
  const clampedIdx = Math.min(scale.length - 1, idx);
  const freq = scale[clampedIdx];
  const pitchTaper = 1 - clampedIdx * 0.075;
  const now = ctx.currentTime;

  playTone(ctx, out, freq, now, 0.13, 'sine', 0.048 * pitchTaper * vol, freq * 1.004, 0.004);
  playTone(ctx, out, freq * 2.005, now, 0.075, 'triangle', 0.015 * pitchTaper * vol, undefined, 0.003);
}
