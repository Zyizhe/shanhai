import { useGameStore } from '@/store/useGameStore';
import type { Rarity } from '@/types/game';

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null;
    if (useGameStore.getState().save.settings.muted) return null;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    if (!audioCtx) audioCtx = new Ctor();
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startAt: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
  freqEnd?: number,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startAt);
  if (freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startAt + duration);
  }
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.linearRampToValueAtTime(gainPeak, startAt + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + duration + 0.02);
}

/** iOS Safari 首次触控静默解锁 Web Audio 上下文 */
export function unlockAudio(): void {
  const ctx = getCtx();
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
}

/** 轻敲木鱼/玉佩按钮反馈 */
export function playTap(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  playTone(ctx, 520, now, 0.06, 'triangle', 0.06, 360);
}

/** 画符落墨轻扫声 */
export function playBrush(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  playTone(ctx, 290, now, 0.09, 'sine', 0.03, 480);
}

/** 召唤开奖五声阶音效 */
export function playSummonReveal(rarity: Rarity): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  if (rarity === 'R') {
    playTone(ctx, 392, now, 0.22, 'sine', 0.07, 440);
    return;
  }
  if (rarity === 'SR') {
    [440, 523.25, 659.25].forEach((f, idx) => {
      playTone(ctx, f, now + idx * 0.07, 0.28, 'triangle', 0.07);
    });
    return;
  }
  if (rarity === 'SSR') {
    // 金钟五声宫调上行
    [523.25, 587.33, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      playTone(ctx, f, now + idx * 0.065, 0.48, 'triangle', 0.09);
    });
    playTone(ctx, 261.63, now, 0.72, 'sine', 0.08);
    return;
  }
  // SP 太古编钟和弦
  [261.63, 392.0, 523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, idx) => {
    playTone(ctx, f, now + idx * 0.06, 0.7, idx < 2 ? 'sine' : 'triangle', 0.085);
  });
}

/** 空气银行假支付清脆到账「叮咚」声 */
export function playPaymentDing(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  playTone(ctx, 987.77, now, 0.16, 'sine', 0.11);
  playTone(ctx, 1318.51, now + 0.09, 0.36, 'sine', 0.12);
  playTone(ctx, 1567.98, now + 0.18, 0.42, 'triangle', 0.07);
}

/** 升级 / 突破 / 升星清越玉声 */
export function playUpgrade(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  playTone(ctx, 587.33, now, 0.14, 'triangle', 0.08);
  playTone(ctx, 880, now + 0.06, 0.24, 'sine', 0.08);
}

/** 无损重置归元轻音 */
export function playReset(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  playTone(ctx, 660, now, 0.2, 'sine', 0.07, 330);
}

/** 战斗命中 / 暴击音 */
export function playHit(isCrit = false): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  if (isCrit) {
    playTone(ctx, 420, now, 0.09, 'sawtooth', 0.045, 160);
    playTone(ctx, 980, now, 0.08, 'triangle', 0.04, 620);
    return;
  }
  playTone(ctx, 220, now, 0.055, 'triangle', 0.035, 110);
}

/** 蓄能大招爆发鼓钟声 */
export function playUltCast(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  playTone(ctx, 180, now, 0.26, 'sine', 0.1, 88);
  playTone(ctx, 523.25, now + 0.03, 0.28, 'triangle', 0.075, 784);
}

/** 战斗大捷五声凯旋音 */
export function playVictory(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
    playTone(ctx, f, now + idx * 0.08, 0.42, 'triangle', 0.085);
  });
}

/** 惜败沉音 */
export function playDefeat(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  [392, 329.63, 261.63].forEach((f, idx) => {
    playTone(ctx, f, now + idx * 0.12, 0.36, 'sine', 0.07);
  });
}

/** 淬器强化打铁 / 词条命中 */
export function playForgeHit(isMilestone = false): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  playTone(ctx, isMilestone ? 880 : 620, now, 0.12, 'triangle', 0.08);
  if (isMilestone) {
    playTone(ctx, 1174.66, now + 0.07, 0.26, 'sine', 0.085);
  }
}
