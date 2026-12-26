import { useGameStore } from '@/store/useGameStore';

export type BgmScene = 'main' | 'battle' | 'summon';

const ALL_SCENES: readonly BgmScene[] = ['main', 'battle', 'summon'];
const CROSSFADE_SEC = 0.8;
const CROSSFADE_MS = 800;
const SCHEDULER_INTERVAL_MS = 120;
const LOOKAHEAD_SEC = 0.38;

// ==================== 运行时状态 ====================
let bgmCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let masterLowpass: BiquadFilterNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let sceneGains: Partial<Record<BgmScene, GainNode>> = {};

let schedulerTimer: number | null = null;
let suspendTimer: number | null = null;
let duckRestoreTimer: number | null = null;
let duckActive = false;
let duckUntilMs = 0;
let currentScene: BgmScene = 'main';
let unlocked = false;
let stopped = true;
let hiddenPaused = false;
let visibilityBound = false;

// 外部 MP3 探测与缓存（每场景仅探测一次）
type ProbeStatus = 'unprobed' | 'probing' | 'available' | 'missing';
const probeStatus: Record<BgmScene, ProbeStatus> = {
  main: 'unprobed',
  battle: 'unprobed',
  summon: 'unprobed',
};
const externalAudioMap: Partial<Record<BgmScene, HTMLAudioElement>> = {};
const externalFadeRaf: Partial<Record<BgmScene, number>> = {};

// 编曲播放进度状态（以 AudioContext 时钟精确调度）
interface SceneCursor {
  nextStepTime: number;
  stepIndex: number; // 16 小节 * 8 (八分音符步进) = 128 步
  fadeOutUntil: number; // 非激活场景淡出截止时间
}
const sceneCursors: Record<BgmScene, SceneCursor> = {
  main: { nextStepTime: 0, stepIndex: 0, fadeOutUntil: 0 },
  battle: { nextStepTime: 0, stepIndex: 0, fadeOutUntil: 0 },
  summon: { nextStepTime: 0, stepIndex: 0, fadeOutUntil: 0 },
};

// ==================== 设置与静音判定 ====================
function readBgmSettings(): { muted: boolean; volume: number } {
  try {
    const s = useGameStore.getState().save.settings;
    const rawVol = typeof s.bgmVolume === 'number' && Number.isFinite(s.bgmVolume) ? s.bgmVolume : 0.45;
    const clampedVol = Math.max(0, Math.min(1, rawVol));
    return {
      muted: Boolean(s.muted || s.bgmMuted),
      volume: clampedVol,
    };
  } catch {
    return { muted: false, volume: 0.45 };
  }
}

function getEffectiveTargetGain(): number {
  if (stopped || hiddenPaused || !unlocked) return 0;
  const { muted, volume } = readBgmSettings();
  if (muted || volume <= 0.001) return 0;
  // 控制合成总电平温润耐听，不压过 SFX
  return volume * 0.56 * (duckActive ? BGM_DUCK_FACTOR : 1);
}

function getEffectiveExternalVolume(): number {
  if (stopped || hiddenPaused || !unlocked) return 0;
  const { muted, volume } = readBgmSettings();
  if (muted || volume <= 0.001) return 0;
  return volume * (duckActive ? BGM_DUCK_FACTOR : 1);
}

const BGM_DUCK_FACTOR = 0.45;

// ==================== Web Audio 初始化与总线 ====================
function ensureAudioGraph(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (bgmCtx && masterGain && masterLowpass) return bgmCtx;

  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;

  try {
    const ctx = new Ctor();
    const mGain = ctx.createGain();
    mGain.gain.setValueAtTime(0.0001, ctx.currentTime);

    // 柔和低通滤波（消除数字毛刺，使古筝/竹笛温润空灵）
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, ctx.currentTime);
    lp.Q.setValueAtTime(0.65, ctx.currentTime);

    // 轻混响延迟总线（反馈 0.28 + 低通阻尼）
    const delayA = ctx.createDelay(1.0);
    delayA.delayTime.setValueAtTime(0.32, ctx.currentTime);
    const delayDamp = ctx.createBiquadFilter();
    delayDamp.type = 'lowpass';
    delayDamp.frequency.setValueAtTime(1850, ctx.currentTime);
    const feedbackA = ctx.createGain();
    feedbackA.gain.setValueAtTime(0.28, ctx.currentTime);
    const wetA = ctx.createGain();
    wetA.gain.setValueAtTime(0.36, ctx.currentTime);

    // 辅助漫反射尾音
    const delayB = ctx.createDelay(1.2);
    delayB.delayTime.setValueAtTime(0.51, ctx.currentTime);
    const delayDampB = ctx.createBiquadFilter();
    delayDampB.type = 'lowpass';
    delayDampB.frequency.setValueAtTime(1450, ctx.currentTime);
    const feedbackB = ctx.createGain();
    feedbackB.gain.setValueAtTime(0.18, ctx.currentTime);
    const wetB = ctx.createGain();
    wetB.gain.setValueAtTime(0.18, ctx.currentTime);

    const dry = ctx.createGain();
    dry.gain.setValueAtTime(0.84, ctx.currentTime);

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-16, ctx.currentTime);
    compressor.knee.setValueAtTime(24, ctx.currentTime);
    compressor.ratio.setValueAtTime(3, ctx.currentTime);
    compressor.attack.setValueAtTime(0.02, ctx.currentTime);
    compressor.release.setValueAtTime(0.22, ctx.currentTime);

    mGain.connect(lp);
    lp.connect(dry);
    dry.connect(compressor);

    lp.connect(delayA);
    delayA.connect(delayDamp);
    delayDamp.connect(feedbackA);
    feedbackA.connect(delayA);
    delayDamp.connect(wetA);
    wetA.connect(compressor);

    lp.connect(delayB);
    delayB.connect(delayDampB);
    delayDampB.connect(feedbackB);
    feedbackB.connect(delayB);
    delayDampB.connect(wetB);
    wetB.connect(compressor);

    compressor.connect(ctx.destination);

    const gains: Partial<Record<BgmScene, GainNode>> = {};
    for (const scene of ALL_SCENES) {
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(scene === currentScene ? 1 : 0, ctx.currentTime);
      sg.connect(mGain);
      gains[scene] = sg;
    }

    // 预生成柔和粉/白噪声缓冲，供竹笛气息、古筝拨弦瞬态、风鸣和大鼓皮面复用
    const len = Math.floor(ctx.sampleRate * 2.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      ch[i] = (b0 + b1 + b2 + white * 0.18) * 0.8;
    }

    bgmCtx = ctx;
    masterGain = mGain;
    masterLowpass = lp;
    sceneGains = gains;
    noiseBuffer = buf;
    return ctx;
  } catch {
    return null;
  }
}

function getSceneGain(scene: BgmScene): GainNode | null {
  return sceneGains[scene] ?? null;
}

// ==================== 页面可见性监听 ====================
function bindVisibilityListener(): void {
  if (visibilityBound || typeof document === 'undefined') return;
  visibilityBound = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      hiddenPaused = true;
      pauseAllPlayback();
    } else {
      hiddenPaused = false;
      if (unlocked && !stopped) {
        resumeActivePlayback();
      }
    }
  });
}

function clearSuspendTimer(): void {
  if (suspendTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(suspendTimer);
    suspendTimer = null;
  }
}

function clearDuckTimer(): void {
  if (duckRestoreTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(duckRestoreTimer);
    duckRestoreTimer = null;
  }
}

function pauseAllPlayback(): void {
  clearSuspendTimer();
  clearDuckTimer();
  duckActive = false;
  duckUntilMs = 0;
  for (const scene of ALL_SCENES) {
    const audio = externalAudioMap[scene];
    if (audio && !audio.paused) {
      fadeExternalAudio(scene, 0, 180, true);
    }
  }
  stopScheduler();
  if (bgmCtx && masterGain) {
    const now = bgmCtx.currentTime;
    try {
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(masterGain.gain.value, now);
      masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.12);
    } catch {
      // Ignore audio automation glitches
    }
    if (bgmCtx.state === 'running') {
      suspendTimer = window.setTimeout(() => {
        suspendTimer = null;
        if ((hiddenPaused || stopped || getEffectiveTargetGain() === 0) && bgmCtx?.state === 'running') {
          void bgmCtx.suspend().catch(() => {});
        }
      }, 150);
    }
  }
}

function resumeActivePlayback(): void {
  clearSuspendTimer();
  const { muted, volume } = readBgmSettings();
  if (muted || volume <= 0.001 || hiddenPaused || stopped || !unlocked) {
    pauseAllPlayback();
    return;
  }

  // 若当前场景存在外置专业曲目，优先播放 MP3 并淡出合成层
  if (probeStatus[currentScene] === 'available' && externalAudioMap[currentScene]) {
    fadeSceneGains(null);
    playExternalForScene(currentScene);
    stopScheduler();
    return;
  }

  // 否则使用内置 Web Audio 国风五声纯音乐引擎
  const ctx = ensureAudioGraph();
  if (!ctx || !masterGain) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
  const now = ctx.currentTime;
  const target = getEffectiveTargetGain();
  masterGain.gain.cancelScheduledValues(now);
  masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
  masterGain.gain.linearRampToValueAtTime(target, now + 0.45);

  fadeSceneGains(currentScene);
  if (sceneCursors[currentScene].nextStepTime < now + 0.04) {
    sceneCursors[currentScene].nextStepTime = now + 0.08;
  }
  startScheduler();
}

function fadeSceneGains(activeScene: BgmScene | null): void {
  const ctx = bgmCtx;
  if (!ctx) return;
  const now = ctx.currentTime;
  for (const scene of ALL_SCENES) {
    const sg = sceneGains[scene];
    if (!sg) continue;
    sg.gain.cancelScheduledValues(now);
    const current = Math.max(0, Math.min(1, sg.gain.value));
    if (scene === activeScene) {
      sg.gain.setValueAtTime(current, now);
      sg.gain.linearRampToValueAtTime(1, now + CROSSFADE_SEC);
      sceneCursors[scene].fadeOutUntil = 0;
      if (sceneCursors[scene].nextStepTime < now + 0.04) {
        sceneCursors[scene].nextStepTime = now + 0.06;
      }
    } else if (current <= 0.001) {
      sg.gain.setValueAtTime(0, now);
      sceneCursors[scene].fadeOutUntil = 0;
    } else {
      sg.gain.setValueAtTime(current, now);
      sg.gain.linearRampToValueAtTime(0, now + CROSSFADE_SEC);
      sceneCursors[scene].fadeOutUntil = now + CROSSFADE_SEC + 0.08;
    }
  }
}

// ==================== 外置 MP3 探测与交叉淡入淡出 ====================
function cancelExternalFade(scene: BgmScene): void {
  const raf = externalFadeRaf[scene];
  if (raf !== undefined && typeof window !== 'undefined') {
    window.cancelAnimationFrame(raf);
    delete externalFadeRaf[scene];
  }
}

function fadeExternalAudio(
  scene: BgmScene,
  targetVol: number,
  durationMs: number,
  pauseWhenZero = false,
): void {
  const audio = externalAudioMap[scene];
  if (!audio || typeof window === 'undefined') return;
  cancelExternalFade(scene);

  const startVol = audio.volume;
  const startAt = performance.now();
  const safeDur = Math.max(16, durationMs);

  const tick = (now: number) => {
    const t = Math.min(1, (now - startAt) / safeDur);
    // 柔和平滑曲线（cosine ease）
    const eased = 0.5 - 0.5 * Math.cos(t * Math.PI);
    audio.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * eased));
    if (t < 1) {
      externalFadeRaf[scene] = window.requestAnimationFrame(tick);
    } else {
      delete externalFadeRaf[scene];
      if (pauseWhenZero && targetVol <= 0.001) {
        audio.pause();
      }
    }
  };
  externalFadeRaf[scene] = window.requestAnimationFrame(tick);
}

function playExternalForScene(scene: BgmScene): void {
  const audio = externalAudioMap[scene];
  if (!audio) return;

  // 淡出其它场景的外置曲目
  for (const other of ALL_SCENES) {
    if (other !== scene && externalAudioMap[other] && !externalAudioMap[other]!.paused) {
      fadeExternalAudio(other, 0, CROSSFADE_MS, true);
    }
  }

  const targetVol = getEffectiveExternalVolume();
  if (targetVol <= 0.001) {
    fadeExternalAudio(scene, 0, 200, true);
    return;
  }

  audio.loop = true;
  if (audio.paused) {
    audio.volume = 0;
    void audio.play().then(() => {
      if (currentScene === scene && !hiddenPaused && !stopped) {
        fadeExternalAudio(scene, getEffectiveExternalVolume(), CROSSFADE_MS, false);
      } else {
        audio.pause();
      }
    }).catch(() => {
      // 自动播放受阻或文件损坏时优雅降级回内置引擎
      probeStatus[scene] = 'missing';
      if (currentScene === scene && unlocked && !hiddenPaused && !stopped) {
        resumeActivePlayback();
      }
    });
  } else {
    fadeExternalAudio(scene, targetVol, CROSSFADE_MS, false);
  }
}

function probeExternalTrack(scene: BgmScene): void {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
  if (probeStatus[scene] !== 'unprobed') return;
  probeStatus[scene] = 'probing';

  const url = `./audio/bgm-${scene}.mp3`;
  void fetch(url, { method: 'HEAD' })
    .then((res) => {
      const ct = (res.headers.get('content-type') ?? '').toLowerCase();
      if (res.ok && ct.includes('audio')) {
        const audio = new Audio(url);
        audio.loop = true;
        audio.preload = 'auto';
        audio.volume = 0;
        externalAudioMap[scene] = audio;
        probeStatus[scene] = 'available';
        if (currentScene === scene && unlocked && !hiddenPaused && !stopped) {
          resumeActivePlayback();
        }
      } else {
        probeStatus[scene] = 'missing';
      }
    })
    .catch(() => {
      probeStatus[scene] = 'missing';
    });
}

// ==================== 乐器音色合成原语 ====================
function playGuzhengNote(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startAt: number,
  duration: number,
  gainPeak: number,
  addVibrato = false,
): void {
  const voiceGain = ctx.createGain();
  voiceGain.gain.setValueAtTime(0.0001, startAt);
  voiceGain.gain.linearRampToValueAtTime(gainPeak, startAt + 0.007);
  voiceGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, gainPeak * 0.28), startAt + Math.min(0.28, duration * 0.35));
  voiceGain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(2800, freq * 4.4), startAt);
  filter.frequency.exponentialRampToValueAtTime(Math.max(380, freq * 1.4), startAt + Math.min(0.6, duration * 0.65));
  filter.Q.setValueAtTime(1.1, startAt);

  const osc1 = ctx.createOscillator();
  osc1.type = 'triangle';
  osc1.frequency.setValueAtTime(freq, startAt);

  const osc2 = ctx.createOscillator();
  const g2 = ctx.createGain();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(freq * 2, startAt);
  g2.gain.setValueAtTime(0.26, startAt);

  const osc3 = ctx.createOscillator();
  const g3 = ctx.createGain();
  osc3.type = 'sine';
  osc3.frequency.setValueAtTime(freq * 3, startAt);
  g3.gain.setValueAtTime(0.075, startAt);

  if (addVibrato && duration >= 0.7) {
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(4.6, startAt);
    lfoGain.gain.setValueAtTime(0, startAt);
    lfoGain.gain.linearRampToValueAtTime(freq * 0.0045, startAt + 0.35);
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);
    lfo.start(startAt);
    lfo.stop(startAt + duration + 0.04);
  }

  // 轻柔指尖拨弦瞬态
  if (noiseBuffer) {
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = noiseBuffer;
    const nBp = ctx.createBiquadFilter();
    nBp.type = 'bandpass';
    nBp.frequency.setValueAtTime(Math.min(2600, Math.max(900, freq * 2.5)), startAt);
    nBp.Q.setValueAtTime(2.6, startAt);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(gainPeak * 0.28, startAt);
    nGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.024);
    nSrc.connect(nBp);
    nBp.connect(nGain);
    nGain.connect(dest);
    nSrc.start(startAt);
    nSrc.stop(startAt + 0.03);
  }

  osc1.connect(filter);
  osc2.connect(g2);
  g2.connect(filter);
  osc3.connect(g3);
  g3.connect(filter);
  filter.connect(voiceGain);
  voiceGain.connect(dest);

  osc1.start(startAt);
  osc2.start(startAt);
  osc3.start(startAt);
  const stopAt = startAt + duration + 0.05;
  osc1.stop(stopAt);
  osc2.stop(stopAt);
  osc3.stop(stopAt);
}

function playDiziNote(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startAt: number,
  duration: number,
  gainPeak: number,
  slideFromFreq?: number,
): void {
  const voiceGain = ctx.createGain();
  const attack = Math.min(0.14, duration * 0.22);
  const release = Math.min(0.32, duration * 0.28);
  voiceGain.gain.setValueAtTime(0.0001, startAt);
  voiceGain.gain.linearRampToValueAtTime(gainPeak, startAt + attack);
  voiceGain.gain.setValueAtTime(gainPeak * 0.9, startAt + Math.max(attack, duration - release));
  voiceGain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(Math.min(2500, freq * 3.4), startAt);

  const osc1 = ctx.createOscillator();
  osc1.type = 'sine';
  const osc2 = ctx.createOscillator();
  osc2.type = 'triangle';
  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.14, startAt);

  if (slideFromFreq && slideFromFreq > 0) {
    osc1.frequency.setValueAtTime(slideFromFreq, startAt);
    osc1.frequency.exponentialRampToValueAtTime(freq, startAt + 0.065);
    osc2.frequency.setValueAtTime(slideFromFreq * 2, startAt);
    osc2.frequency.exponentialRampToValueAtTime(freq * 2, startAt + 0.065);
  } else {
    osc1.frequency.setValueAtTime(freq, startAt);
    osc2.frequency.setValueAtTime(freq * 2, startAt);
  }

  // 竹笛温润吟颤音
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.frequency.setValueAtTime(5.1, startAt);
  lfoGain.gain.setValueAtTime(0, startAt);
  lfoGain.gain.linearRampToValueAtTime(freq * 0.006, startAt + Math.min(0.28, duration * 0.35));
  lfo.connect(lfoGain);
  lfoGain.connect(osc1.frequency);

  // 轻柔气声底噪
  if (noiseBuffer) {
    const air = ctx.createBufferSource();
    air.buffer = noiseBuffer;
    const airBp = ctx.createBiquadFilter();
    airBp.type = 'bandpass';
    airBp.frequency.setValueAtTime(Math.min(2600, freq * 2.1), startAt);
    airBp.Q.setValueAtTime(3.6, startAt);
    const airGain = ctx.createGain();
    airGain.gain.setValueAtTime(0.0001, startAt);
    airGain.gain.linearRampToValueAtTime(gainPeak * 0.16, startAt + attack);
    airGain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
    air.connect(airBp);
    airBp.connect(airGain);
    airGain.connect(dest);
    air.start(startAt);
    air.stop(startAt + duration + 0.04);
  }

  osc1.connect(lp);
  osc2.connect(g2);
  g2.connect(lp);
  lp.connect(voiceGain);
  voiceGain.connect(dest);

  lfo.start(startAt);
  osc1.start(startAt);
  osc2.start(startAt);
  const stopAt = startAt + duration + 0.05;
  lfo.stop(stopAt);
  osc1.stop(stopAt);
  osc2.stop(stopAt);
}

function playGuqinNote(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startAt: number,
  duration: number,
  gainPeak: number,
): void {
  const voiceGain = ctx.createGain();
  voiceGain.gain.setValueAtTime(0.0001, startAt);
  voiceGain.gain.linearRampToValueAtTime(gainPeak, startAt + 0.025);
  voiceGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, gainPeak * 0.45), startAt + duration * 0.35);
  voiceGain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(Math.min(820, freq * 3.4), startAt);
  lp.frequency.exponentialRampToValueAtTime(Math.max(180, freq * 1.6), startAt + duration * 0.8);

  const osc1 = ctx.createOscillator();
  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(freq, startAt);

  const osc2 = ctx.createOscillator();
  const g2 = ctx.createGain();
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(freq * 2, startAt);
  g2.gain.setValueAtTime(0.16, startAt);

  osc1.connect(lp);
  osc2.connect(g2);
  g2.connect(lp);
  lp.connect(voiceGain);
  voiceGain.connect(dest);

  osc1.start(startAt);
  osc2.start(startAt);
  const stopAt = startAt + duration + 0.06;
  osc1.stop(stopAt);
  osc2.stop(stopAt);
}

function playPipaNote(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startAt: number,
  duration: number,
  gainPeak: number,
): void {
  const voiceGain = ctx.createGain();
  voiceGain.gain.setValueAtTime(0.0001, startAt);
  voiceGain.gain.linearRampToValueAtTime(gainPeak, startAt + 0.004);
  voiceGain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(Math.min(3100, freq * 4.8), startAt);
  lp.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.5), startAt + duration * 0.7);
  lp.Q.setValueAtTime(1.4, startAt);

  const osc1 = ctx.createOscillator();
  osc1.type = 'triangle';
  osc1.frequency.setValueAtTime(freq, startAt);

  const osc2 = ctx.createOscillator();
  const g2 = ctx.createGain();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(freq * 2, startAt);
  g2.gain.setValueAtTime(0.32, startAt);

  osc1.connect(lp);
  osc2.connect(g2);
  g2.connect(lp);
  lp.connect(voiceGain);
  voiceGain.connect(dest);

  if (noiseBuffer) {
    const pick = ctx.createBufferSource();
    pick.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, startAt);
    bp.Q.setValueAtTime(3.2, startAt);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(gainPeak * 0.34, startAt);
    ng.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.015);
    pick.connect(bp);
    bp.connect(ng);
    ng.connect(dest);
    pick.start(startAt);
    pick.stop(startAt + 0.02);
  }

  osc1.start(startAt);
  osc2.start(startAt);
  const stopAt = startAt + duration + 0.03;
  osc1.stop(stopAt);
  osc2.stop(stopAt);
}

function playPipaTremolo(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startAt: number,
  duration: number,
  gainPeak: number,
): void {
  const interval = 0.078;
  const count = Math.max(2, Math.floor(duration / interval));
  for (let i = 0; i < count; i++) {
    const t = startAt + i * interval;
    const swell = 0.68 + 0.32 * Math.sin((i / Math.max(1, count - 1)) * Math.PI);
    playPipaNote(ctx, dest, freq, t, interval * 1.65, gainPeak * swell);
  }
}

function playDagu(
  ctx: AudioContext,
  dest: AudioNode,
  startAt: number,
  intensity: number,
  isRim = false,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  if (isRim) {
    osc.frequency.setValueAtTime(165, startAt);
    osc.frequency.exponentialRampToValueAtTime(78, startAt + 0.14);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(0.14 * intensity, startAt + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.18);
  } else {
    osc.frequency.setValueAtTime(118, startAt);
    osc.frequency.exponentialRampToValueAtTime(48, startAt + 0.28);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(0.32 * intensity, startAt + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.36);
  }
  osc.connect(gain);
  gain.connect(dest);
  osc.start(startAt);
  osc.stop(startAt + 0.4);

  if (noiseBuffer) {
    const skin = ctx.createBufferSource();
    skin.buffer = noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = isRim ? 'bandpass' : 'lowpass';
    lp.frequency.setValueAtTime(isRim ? 680 : 240, startAt);
    if (isRim) lp.Q.setValueAtTime(2.0, startAt);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.18 * intensity, startAt);
    ng.gain.exponentialRampToValueAtTime(0.0001, startAt + (isRim ? 0.05 : 0.11));
    skin.connect(lp);
    lp.connect(ng);
    ng.connect(dest);
    skin.start(startAt);
    skin.stop(startAt + 0.14);
  }
}

function playBianzhong(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startAt: number,
  duration: number,
  gainPeak: number,
): void {
  const partials: [number, number, number][] = [
    [1.0, 1.0, 1.0],
    [1.498, 0.32, 0.72],
    [2.012, 0.24, 0.56],
    [2.756, 0.12, 0.38],
    [3.99, 0.045, 0.25],
  ];

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(Math.min(2600, freq * 5.2), startAt);
  lp.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 2.1), startAt + duration * 0.75);
  lp.connect(dest);

  for (const [ratio, amp, decayScale] of partials) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * ratio, startAt);
    const pDur = duration * decayScale;
    g.gain.setValueAtTime(0.0001, startAt);
    g.gain.linearRampToValueAtTime(gainPeak * amp, startAt + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, startAt + pDur);
    osc.connect(g);
    g.connect(lp);
    osc.start(startAt);
    osc.stop(startAt + pDur + 0.06);
  }
}

function playWindPad(
  ctx: AudioContext,
  dest: AudioNode,
  baseFreq: number,
  startAt: number,
  duration: number,
  gainPeak: number,
): void {
  if (noiseBuffer) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(340, startAt);
    bp.frequency.linearRampToValueAtTime(580, startAt + duration * 0.5);
    bp.frequency.linearRampToValueAtTime(320, startAt + duration);
    bp.Q.setValueAtTime(2.4, startAt);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, startAt);
    ng.gain.linearRampToValueAtTime(gainPeak * 0.7, startAt + duration * 0.38);
    ng.gain.linearRampToValueAtTime(0.0001, startAt + duration);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(dest);
    src.start(startAt);
    src.stop(startAt + duration + 0.05);
  }

  // 空灵五度长音托底
  for (const mult of [1, 1.498]) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * mult, startAt);
    g.gain.setValueAtTime(0.0001, startAt);
    g.gain.linearRampToValueAtTime(gainPeak * (mult === 1 ? 0.36 : 0.2), startAt + duration * 0.35);
    g.gain.linearRampToValueAtTime(0.0001, startAt + duration);
    osc.connect(g);
    g.connect(dest);
    osc.start(startAt);
    osc.stop(startAt + duration + 0.05);
  }
}

// ==================== 3 首 16 小节中国五声编曲 ====================
// 1. 《琴瑟和鸣》 — main — G 宫五声（G A B D E），72 BPM
const G_MAIN_GUQIN: Record<number, number> = {
  0: 98.0,   // G2
  8: 146.83, // D3
  16: 164.81, // E3
  24: 123.47, // B2
  32: 110.0, // A2
  40: 146.83, // D3
  48: 164.81, // E3
  56: 98.0,  // G2
  64: 98.0,  // G2
  72: 164.81, // E3
  80: 110.0, // A2
  88: 146.83, // D3
  96: 123.47, // B2
  104: 110.0, // A2
  112: 146.83, // D3
  120: 98.0, // G2
};

// 古筝分解和弦（每小节 8 个八分音符，留呼吸空拍）
const G_MAIN_GUZHENG: (number | null)[] = [
  // Bars 1-4
  196.0, 293.66, 392.0, null, 246.94, 329.63, 392.0, null,
  293.66, 392.0, 493.88, null, 329.63, 293.66, 246.94, null,
  164.81, 246.94, 329.63, null, 392.0, 493.88, 392.0, null,
  246.94, 329.63, 293.66, null, 220.0, null, null, null,
  // Bars 5-8
  220.0, 329.63, 440.0, null, 329.63, 392.0, 440.0, null,
  293.66, 392.0, 587.33, null, 493.88, 392.0, 293.66, null,
  164.81, 246.94, 329.63, 392.0, 493.88, null, 392.0, null,
  196.0, 293.66, 392.0, 493.88, 392.0, null, null, null,
  // Bars 9-12
  196.0, 293.66, 392.0, 493.88, 587.33, null, 493.88, 392.0,
  329.63, 493.88, 659.25, null, 587.33, 493.88, 329.63, null,
  220.0, 329.63, 440.0, 587.33, 493.88, null, 440.0, null,
  293.66, 392.0, 493.88, null, 392.0, 293.66, 246.94, null,
  // Bars 13-16
  246.94, 329.63, 493.88, null, 392.0, 329.63, 246.94, null,
  220.0, 329.63, 440.0, null, 329.63, 220.0, null, null,
  293.66, 392.0, 493.88, null, 329.63, 293.66, 220.0, null,
  196.0, 293.66, 392.0, 493.88, 783.99, null, null, null,
];

// 竹笛主旋律：[步进, 频率, 持续步数, 滑音前音?]
const G_MAIN_DIZI: [number, number, number, number?][] = [
  // Bars 2-4
  [8, 587.33, 3, 493.88],
  [12, 659.25, 2],
  [14, 783.99, 2],
  [16, 659.25, 3],
  [19, 587.33, 1],
  [20, 493.88, 2],
  [22, 440.0, 2],
  [24, 392.0, 3],
  [28, 440.0, 2],
  [30, 493.88, 2],
  // Bars 5-8
  [32, 659.25, 4, 587.33],
  [40, 783.99, 2, 659.25],
  [42, 659.25, 2],
  [44, 587.33, 2],
  [46, 493.88, 2],
  [48, 440.0, 2],
  [50, 493.88, 2],
  [52, 587.33, 2],
  [54, 659.25, 2],
  [56, 587.33, 3],
  [60, 440.0, 3],
  // Bars 9-12（云巅回荡）
  [64, 783.99, 3, 659.25],
  [68, 659.25, 2],
  [70, 587.33, 2],
  [72, 659.25, 4, 587.33],
  [80, 587.33, 2],
  [82, 493.88, 2],
  [84, 440.0, 2],
  [86, 392.0, 2],
  [88, 493.88, 2],
  [90, 587.33, 4],
  // Bars 13-16（余韵归宁）
  [96, 493.88, 2],
  [98, 440.0, 2],
  [100, 392.0, 4],
  [106, 440.0, 2],
  [108, 493.88, 4],
  [112, 440.0, 2],
  [114, 392.0, 2],
  [116, 329.63, 2],
  [118, 293.66, 2],
  [120, 392.0, 6],
];
const G_MAIN_DIZI_MAP = new Map<number, [number, number, number?]>(
  G_MAIN_DIZI.map(([step, freq, len, slide]) => [step, [freq, len, slide]]),
);

// 2. 《战鼓激越》 — battle — D 羽五声（D F G A C），116 BPM
const D_BATTLE_PIPA: (number | null)[] = [
  // Bars 1-4（律动起势）
  293.66, null, 293.66, 349.23, 392.0, null, 440.0, 392.0,
  293.66, null, 349.23, null, 392.0, 349.23, 293.66, null,
  261.63, null, 293.66, 349.23, 392.0, 440.0, 523.25, null,
  440.0, null, 392.0, 349.23, 293.66, 261.63, 293.66, null,
  // Bars 5-8（驰骋呼应）
  293.66, 440.0, 293.66, 349.23, 392.0, 440.0, 523.25, 440.0,
  349.23, 523.25, 349.23, 392.0, 440.0, 392.0, 349.23, 293.66,
  261.63, 392.0, 261.63, 293.66, 349.23, 392.0, 440.0, 392.0,
  293.66, 349.23, 392.0, 440.0, 293.66, null, 220.0, null,
  // Bars 9-12（高潮轮指段，搭配 tremolo）
  293.66, null, 440.0, 587.33, null, 440.0, 523.25, null,
  349.23, null, 523.25, 698.46, null, 587.33, 523.25, null,
  261.63, 392.0, 523.25, null, 587.33, 523.25, 440.0, null,
  392.0, 440.0, 523.25, 587.33, 440.0, null, null, null,
  // Bars 13-16（收束回环）
  293.66, 293.66, 440.0, null, 392.0, 392.0, 349.23, null,
  261.63, 261.63, 392.0, null, 349.23, 293.66, 261.63, null,
  293.66, null, 349.23, 392.0, 440.0, null, 523.25, 440.0,
  392.0, 349.23, 293.66, 220.0, 293.66, null, null, null,
];

// 轮指点缀：[步进, 频率, 持续步数]
const D_BATTLE_TREMOLO = new Map<number, [number, number]>([
  [64, [587.33, 4]],
  [72, [698.46, 4]],
  [80, [523.25, 4]],
  [88, [440.0, 4]],
  [120, [587.33, 3]],
]);

const D_BATTLE_DIZI: [number, number, number, number?][] = [
  // Bars 5-8（激昂动机）
  [32, 440.0, 2],
  [34, 440.0, 1],
  [35, 523.25, 1],
  [36, 587.33, 4, 523.25],
  [40, 523.25, 2],
  [42, 440.0, 2],
  [44, 392.0, 2],
  [46, 349.23, 2],
  [48, 392.0, 2],
  [50, 440.0, 2],
  [52, 523.25, 2],
  [54, 440.0, 2],
  [56, 392.0, 2],
  [58, 349.23, 2],
  [60, 293.66, 4],
  // Bars 9-12（破阵高潮）
  [64, 698.46, 2, 587.33],
  [66, 587.33, 2],
  [68, 523.25, 2],
  [70, 440.0, 2],
  [72, 523.25, 2],
  [74, 587.33, 2],
  [76, 698.46, 2],
  [78, 783.99, 2],
  [80, 698.46, 2],
  [82, 587.33, 2],
  [84, 523.25, 2],
  [86, 440.0, 2],
  [88, 587.33, 6],
  // Bars 13-16（回马收势）
  [96, 587.33, 2],
  [98, 523.25, 2],
  [100, 440.0, 4],
  [104, 523.25, 2],
  [106, 440.0, 2],
  [108, 392.0, 4],
  [112, 440.0, 2],
  [114, 392.0, 2],
  [116, 349.23, 2],
  [118, 293.66, 2],
];
const D_BATTLE_DIZI_MAP = new Map<number, [number, number, number?]>(
  D_BATTLE_DIZI.map(([step, freq, len, slide]) => [step, [freq, len, slide]]),
);

// 3. 《太古祈灵》 — summon — E 五声（E G A B D），64 BPM
const E_SUMMON_BELLS = new Map<number, [number, number, number][]>([
  [0, [[164.81, 6.2, 0.22]]],                   // E3
  [16, [[123.47, 6.0, 0.2]]],                   // B2
  [32, [[110.0, 6.2, 0.2]]],                    // A2
  [48, [[146.83, 5.8, 0.19]]],                  // D3
  [64, [[164.81, 6.5, 0.21], [246.94, 5.5, 0.13]]], // E3 + B3
  [80, [[196.0, 5.8, 0.19]]],                   // G3
  [96, [[123.47, 6.2, 0.2]]],                   // B2
  [112, [[82.41, 7.2, 0.24], [164.81, 6.2, 0.16]]], // E2 + E3
]);

const E_SUMMON_GUZHENG = new Map<number, number>([
  [3, 659.25], [6, 783.99], [11, 987.77],
  [19, 783.99], [22, 659.25], [27, 587.33],
  [35, 659.25], [38, 880.0], [43, 987.77],
  [51, 880.0], [54, 783.99], [59, 659.25],
  [67, 987.77], [69, 880.0], [74, 783.99], [77, 1174.66],
  [83, 987.77], [86, 783.99], [91, 659.25],
  [99, 587.33], [102, 659.25], [107, 783.99],
  [115, 987.77], [118, 783.99], [122, 659.25],
]);

const E_SUMMON_DIZI = new Map<number, [number, number, number?]>([
  [24, [493.88, 6, 440.0]],
  [56, [587.33, 6, 493.88]],
  [88, [659.25, 6, 587.33]],
  [116, [493.88, 8, 587.33]],
]);

function scheduleSceneStep(scene: BgmScene, ctx: AudioContext, stepIdx: number, t: number): void {
  const dest = getSceneGain(scene);
  if (!dest) return;
  const s = stepIdx % 128;

  if (scene === 'main') {
    const stepDur = 60 / 72 / 2; // 八分音符时长 ~0.4167s
    const gq = G_MAIN_GUQIN[s];
    if (gq !== undefined) {
      playGuqinNote(ctx, dest, gq, t, stepDur * 8.2, 0.2);
    }
    const gz = G_MAIN_GUZHENG[s];
    if (gz !== null && gz !== undefined) {
      const isPhraseAccent = s % 8 === 0;
      playGuzhengNote(ctx, dest, gz, t, stepDur * (isPhraseAccent ? 5.2 : 3.6), isPhraseAccent ? 0.145 : 0.1, isPhraseAccent);
    }
    const dz = G_MAIN_DIZI_MAP.get(s);
    if (dz) {
      playDiziNote(ctx, dest, dz[0], t, stepDur * dz[1] * 1.04, 0.135, dz[2]);
    }
    return;
  }

  if (scene === 'battle') {
    const stepDur = 60 / 116 / 2; // 八分音符时长 ~0.2586s
    const barPos = s % 8;
    const barIdx = Math.floor(s / 8);

    // 战鼓节奏脉冲
    if (barPos === 0) playDagu(ctx, dest, t, 1.0, false);
    if (barPos === 3) playDagu(ctx, dest, t, 0.62, true);
    if (barPos === 4) playDagu(ctx, dest, t, 0.85, false);
    if (barPos === 6 && barIdx % 2 === 1) playDagu(ctx, dest, t, 0.52, true);
    if (barPos === 7 && (barIdx === 3 || barIdx === 7 || barIdx === 11 || barIdx === 15)) {
      playDagu(ctx, dest, t, 0.72, false);
      playDagu(ctx, dest, t + stepDur * 0.5, 0.82, true);
    }

    // 低音贝斯古琴托底
    if (barPos === 0) {
      const bassRoots = [
        73.42, 73.42, 65.41, 73.42,
        73.42, 87.31, 65.41, 73.42,
        73.42, 87.31, 65.41, 98.0,
        73.42, 65.41, 73.42, 55.0 * 2,
      ];
      playGuqinNote(ctx, dest, bassRoots[barIdx] ?? 73.42, t, stepDur * 7.2, 0.22);
    }

    // 琵琶轮指或扫弦颗粒
    const trem = D_BATTLE_TREMOLO.get(s);
    if (trem) {
      playPipaTremolo(ctx, dest, trem[0], t, stepDur * trem[1], 0.115);
    } else {
      const pp = D_BATTLE_PIPA[s];
      if (pp !== null && pp !== undefined) {
        playPipaNote(ctx, dest, pp, t, stepDur * 1.9, barPos % 2 === 0 ? 0.13 : 0.095);
      }
    }

    const dz = D_BATTLE_DIZI_MAP.get(s);
    if (dz) {
      playDiziNote(ctx, dest, dz[0], t, stepDur * dz[1] * 1.02, 0.14, dz[2]);
    }
    return;
  }

  // scene === 'summon'
  const stepDur = 60 / 64 / 2; // 八分音符时长 ~0.46875s
  if (s % 32 === 0) {
    const padBases = [82.41, 98.0, 110.0, 82.41];
    playWindPad(ctx, dest, padBases[Math.floor(s / 32) % padBases.length], t, stepDur * 31.5, 0.09);
  }
  const bells = E_SUMMON_BELLS.get(s);
  if (bells) {
    for (const [freq, dur, amp] of bells) {
      playBianzhong(ctx, dest, freq, t, dur, amp);
    }
  }
  const gz = E_SUMMON_GUZHENG.get(s);
  if (gz !== undefined) {
    playGuzhengNote(ctx, dest, gz, t, stepDur * 5.6, 0.115, true);
  }
  const dz = E_SUMMON_DIZI.get(s);
  if (dz) {
    playDiziNote(ctx, dest, dz[0], t, stepDur * dz[1], 0.095, dz[2]);
  }
}

function getStepDuration(scene: BgmScene): number {
  if (scene === 'main') return 60 / 72 / 2;
  if (scene === 'battle') return 60 / 116 / 2;
  return 60 / 64 / 2;
}

function schedulerTick(): void {
  const ctx = bgmCtx;
  if (!ctx || hiddenPaused || stopped || !unlocked) return;
  if (ctx.state !== 'running') return;

  const now = ctx.currentTime;
  let anyActive = false;
  for (const scene of ALL_SCENES) {
    // 若该场景正被外置 MP3 覆盖，跳过其内置音符调度
    if (scene === currentScene && probeStatus[scene] === 'available' && externalAudioMap[scene]) {
      continue;
    }
    const cursor = sceneCursors[scene];
    const shouldPlay = scene === currentScene || (cursor.fadeOutUntil > 0 && now < cursor.fadeOutUntil);
    if (!shouldPlay) continue;
    anyActive = true;

    if (cursor.nextStepTime < now - 0.15) {
      cursor.nextStepTime = now + 0.05;
    }
    const stepDur = getStepDuration(scene);
    while (cursor.nextStepTime < now + LOOKAHEAD_SEC) {
      scheduleSceneStep(scene, ctx, cursor.stepIndex, cursor.nextStepTime);
      cursor.stepIndex = (cursor.stepIndex + 1) % 128;
      cursor.nextStepTime += stepDur;
    }
  }
  if (!anyActive) {
    stopScheduler();
  }
}

function startScheduler(): void {
  if (schedulerTimer !== null || typeof window === 'undefined') return;
  schedulerTimer = window.setInterval(schedulerTick, SCHEDULER_INTERVAL_MS);
  schedulerTick();
}

function stopScheduler(): void {
  if (schedulerTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}

// ==================== 公开导出 API ====================
/** 首次用户交互时解锁 BGM 音频上下文并按当前设置开播 */
export function unlockBgm(): void {
  if (typeof window === 'undefined') return;
  bindVisibilityListener();
  hiddenPaused = typeof document !== 'undefined' && document.visibilityState === 'hidden';
  clearSuspendTimer();

  // 幂等保护：已解锁且未手动停止时，仅在未静音/前台且被挂起时恢复上下文，不重建缓冲或抢占包络
  if (unlocked && !stopped) {
    if (!hiddenPaused) {
      const { muted, volume } = readBgmSettings();
      if (!muted && volume > 0.001 && bgmCtx?.state === 'suspended') {
        void bgmCtx.resume().catch(() => {});
      }
    }
    return;
  }

  unlocked = true;
  stopped = false;

  const ctx = ensureAudioGraph();
  if (ctx) {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    try {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // Ignore silent unlock errors
    }
  }

  probeExternalTrack(currentScene);
  if (!hiddenPaused) {
    resumeActivePlayback();
  }
}

/** 切换 BGM 场景（0.8s 平滑交叉淡入淡出） */
export function setBgmScene(scene: BgmScene): void {
  if (typeof window === 'undefined') return;
  bindVisibilityListener();
  clearSuspendTimer();
  const changed = currentScene !== scene;
  currentScene = scene;
  stopped = false;

  probeExternalTrack(scene);

  if (!unlocked || hiddenPaused) return;
  const { muted, volume } = readBgmSettings();
  if (muted || volume <= 0.001) {
    pauseAllPlayback();
    return;
  }

  // 外置曲目可用时平滑交叉切换至 MP3
  if (probeStatus[scene] === 'available' && externalAudioMap[scene]) {
    if (bgmCtx && masterGain) {
      fadeSceneGains(null);
    }
    playExternalForScene(scene);
    return;
  }

  // 切回内置引擎：淡出所有外置 MP3 并淡入目标合成场景
  for (const other of ALL_SCENES) {
    if (externalAudioMap[other] && !externalAudioMap[other]!.paused) {
      fadeExternalAudio(other, 0, CROSSFADE_MS, true);
    }
  }

  const ctx = ensureAudioGraph();
  if (!ctx || !masterGain) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;
  const target = getEffectiveTargetGain();
  masterGain.gain.cancelScheduledValues(now);
  masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
  masterGain.gain.linearRampToValueAtTime(target, now + (changed ? 0.35 : 0.25));

  fadeSceneGains(scene);
  startScheduler();
}

/** 从 Zustand store 最新设置实时同步静音与音量 */
export function syncBgmFromSettings(): void {
  if (typeof window === 'undefined') return;
  clearSuspendTimer();
  const { muted, volume } = readBgmSettings();

  if (muted || volume <= 0.001 || hiddenPaused || stopped) {
    pauseAllPlayback();
    return;
  }

  if (!unlocked) return;

  if (probeStatus[currentScene] === 'available' && externalAudioMap[currentScene]) {
    if (bgmCtx && masterGain) {
      fadeSceneGains(null);
    }
    const audio = externalAudioMap[currentScene]!;
    if (audio.paused) {
      playExternalForScene(currentScene);
    } else {
      cancelExternalFade(currentScene);
      audio.volume = volume * (duckActive ? BGM_DUCK_FACTOR : 1);
    }
    return;
  }

  const ctx = ensureAudioGraph();
  if (!ctx || !masterGain) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
  const now = ctx.currentTime;
  const target = getEffectiveTargetGain();
  masterGain.gain.cancelScheduledValues(now);
  masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
  masterGain.gain.setTargetAtTime(target, now, 0.06);

  const activeGain = sceneGains[currentScene]?.gain.value ?? 0;
  if (activeGain < 0.99) {
    fadeSceneGains(currentScene);
  } else if (sceneCursors[currentScene].nextStepTime < now + 0.04) {
    sceneCursors[currentScene].nextStepTime = now + 0.06;
  }
  startScheduler();
}

/** 完全停止 BGM 并淡出释放调度 */
export function stopBgm(): void {
  stopped = true;
  pauseAllPlayback();
}

/** 语音播报期间平滑压低 BGM 至约 45%（90ms 压低，durationMs 后 420ms 柔和回升） */
export function duckBgm(durationMs = 2200): void {
  if (typeof window === 'undefined' || stopped || hiddenPaused || !unlocked) return;
  const { muted, volume } = readBgmSettings();
  if (muted || volume <= 0.001) return;

  const safeDur = Math.max(200, Math.min(12000, Number.isFinite(durationMs) ? durationMs : 2200));
  const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
  duckActive = true;
  duckUntilMs = Math.max(duckUntilMs, nowPerf + safeDur);

  const extAudio = probeStatus[currentScene] === 'available' ? externalAudioMap[currentScene] : undefined;
  if (extAudio && !extAudio.paused) {
    fadeExternalAudio(currentScene, volume * BGM_DUCK_FACTOR, 90, false);
  } else if (bgmCtx && masterGain && bgmCtx.state === 'running') {
    try {
      const now = bgmCtx.currentTime;
      const target = Math.max(0.0001, volume * 0.56 * BGM_DUCK_FACTOR);
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
      masterGain.gain.linearRampToValueAtTime(target, now + 0.09);
    } catch {
      // Ignore audio automation glitches
    }
  }

  clearDuckTimer();
  const scheduleRestore = () => {
    const tNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const remain = duckUntilMs - tNow;
    if (remain > 16) {
      duckRestoreTimer = window.setTimeout(scheduleRestore, remain);
      return;
    }
    duckRestoreTimer = null;
    duckActive = false;
    duckUntilMs = 0;

    if (stopped || hiddenPaused || !unlocked) return;
    const latest = readBgmSettings();
    if (latest.muted || latest.volume <= 0.001) return;

    const latestExt =
      probeStatus[currentScene] === 'available' ? externalAudioMap[currentScene] : undefined;
    if (latestExt && !latestExt.paused) {
      fadeExternalAudio(currentScene, latest.volume, 420, false);
    } else if (bgmCtx && masterGain && bgmCtx.state === 'running') {
      try {
        const now = bgmCtx.currentTime;
        const target = Math.max(0.0001, latest.volume * 0.56);
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
        masterGain.gain.linearRampToValueAtTime(target, now + 0.42);
      } catch {
        // Ignore audio automation glitches
      }
    }
  };
  duckRestoreTimer = window.setTimeout(scheduleRestore, safeDur);
}
