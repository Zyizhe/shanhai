import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { IconSpark } from '@/components/common/WoodcutIcons';
import '@/styles/gacha-v2.css';
import type { Rarity } from '@/types/game';
import { playBrush, playSummonBurst, playSummonCharge, playTap } from '@/utils/sfx';

interface TalismanDrawOverlayProps {
  highestRarity: Rarity;
  poolName: string;
  count: 1 | 10;
  onComplete: () => void;
}

type InkMode = 'cinnabar' | 'pine';
type BurstPhase = 'idle' | 'gather' | 'darkhold' | 'burst';

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  radius: number;
  color: string;
  coreColor: string;
}

const INK_STYLES: Record<
  InkMode,
  {
    stroke: string;
    bleed: string;
    label: string;
    dot: string;
    sparkPalette: string[];
    coreColor: string;
  }
> = {
  cinnabar: {
    stroke: '#C62F24',
    bleed: 'rgba(198, 47, 36, 0.18)',
    label: '朱砂',
    dot: '#C62F24',
    sparkPalette: ['#D53A2E', '#F59E0B', '#FDE68A', '#C62F24'],
    coreColor: '#FFF7D6',
  },
  pine: {
    stroke: '#1B1916',
    bleed: 'rgba(23, 22, 20, 0.16)',
    label: '松烟',
    dot: '#171614',
    sparkPalette: ['#3FB896', '#4D82B8', '#171614', '#D6EFE6'],
    coreColor: '#FAF7F0',
  },
};

/* 严格遵循第一套抽卡品质色阶 */
const BEAM_THEME: Record<
  Rarity,
  {
    core: string;
    mid: string;
    soft: string;
    edge: string;
    label: string;
    subLabel: string;
    textColor: string;
    badgeBg: string;
    badgeBorder: string;
    shakeClass: string;
    burstDuration: number;
  }
> = {
  R: {
    core: '#4D82B8',
    mid: '#284B6E',
    soft: 'rgba(77, 130, 184, 0.34)',
    edge: 'rgba(40, 75, 110, 0.08)',
    label: '苍蓝启阵',
    subLabel: '水墨轻漪 · 灵契初成',
    textColor: '#284B6E',
    badgeBg: 'rgba(244, 248, 252, 0.96)',
    badgeBorder: 'rgba(40, 75, 110, 0.48)',
    shakeClass: '',
    burstDuration: 760,
  },
  SR: {
    core: '#3FB896',
    mid: '#1C634D',
    soft: 'rgba(63, 184, 150, 0.38)',
    edge: 'rgba(28, 99, 77, 0.1)',
    label: '翠青玉辉',
    subLabel: '碧玉生光 · 瑞灵应召',
    textColor: '#1C634D',
    badgeBg: 'rgba(234, 248, 243, 0.96)',
    badgeBorder: 'rgba(28, 99, 77, 0.52)',
    shakeClass: '',
    burstDuration: 840,
  },
  SSR: {
    core: '#A855F7',
    mid: '#6E2EA8',
    soft: 'rgba(168, 85, 247, 0.46)',
    edge: 'rgba(233, 213, 255, 0.18)',
    label: '紫霞惊雷',
    subLabel: '紫气漫天 · 大灵破封',
    textColor: '#581C87',
    badgeBg: 'rgba(248, 241, 255, 0.96)',
    badgeBorder: 'rgba(110, 46, 168, 0.58)',
    shakeClass: 'gacha-shake-ssr',
    burstDuration: 1100,
  },
  SP: {
    core: '#D89C24',
    mid: '#C62F24',
    soft: 'rgba(255, 244, 184, 0.58)',
    edge: 'rgba(198, 47, 36, 0.22)',
    label: '太古显圣',
    subLabel: '裂屏金辉 · 万古尊临',
    textColor: '#9A251B',
    badgeBg: 'rgba(255, 249, 224, 0.98)',
    badgeBorder: 'rgba(216, 156, 36, 0.82)',
    shakeClass: 'gacha-shake-sp',
    burstDuration: 1180,
  },
};

const RELEASE_THRESHOLD = 90;
const AUTO_THRESHOLD = 210;

const SP_SHATTER_SRC = './assets/vfx/sp-shatter-gold.webp';
const SSR_SHATTER_SRC = './assets/vfx/ssr-shatter-violet.webp';

interface ShatterShardSpec {
  id: number;
  sx: number;
  sy: number;
  sr: number;
  w: number;
  h: number;
  delay: number;
  dur: number;
  clip: string;
}

const SHARD_POLYGONS = [
  'polygon(8% 0%, 96% 18%, 62% 100%, 0% 72%)',
  'polygon(24% 0%, 100% 34%, 76% 96%, 0% 58%)',
  'polygon(0% 18%, 82% 0%, 100% 82%, 22% 100%)',
  'polygon(50% 0%, 100% 42%, 44% 100%, 0% 36%)',
  'polygon(12% 12%, 100% 0%, 84% 90%, 0% 66%)',
  'polygon(32% 0%, 100% 24%, 64% 100%, 4% 84%)',
];

function buildGlassShards(count: number): ShatterShardSpec[] {
  return Array.from({ length: count }, (_, idx) => {
    const angle = (idx / count) * Math.PI * 2 + ((idx % 3) - 1) * 0.14;
    const dist = 128 + ((idx * 53) % 190);
    return {
      id: idx,
      sx: Math.round(Math.cos(angle) * dist),
      sy: Math.round(Math.sin(angle) * dist * 1.18),
      sr: (idx % 2 === 0 ? 1 : -1) * (150 + ((idx * 67) % 280)),
      w: 12 + ((idx * 7) % 18),
      h: 18 + ((idx * 11) % 26),
      delay: ((idx * 13) % 90) / 1000,
      dur: 0.78 + ((idx * 17) % 34) / 100,
      clip: SHARD_POLYGONS[idx % SHARD_POLYGONS.length],
    };
  });
}

export function TalismanDrawOverlay({
  highestRarity,
  poolName,
  count,
  onComplete,
}: TalismanDrawOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const paperBoxRef = useRef<HTMLDivElement | null>(null);
  const particlesRef = useRef<SparkParticle[]>([]);
  const pointerPosRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const rafRef = useRef<number | null>(null);

  const isDrawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number; t: number; w: number } | null>(null);
  const pathLenRef = useRef(0);
  const lastBrushSfxRef = useRef(0);
  const lastChargeSfxRef = useRef(0);
  const triggeredRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [inkMode, setInkMode] = useState<InkMode>('cinnabar');
  const inkModeRef = useRef<InkMode>(inkMode);
  inkModeRef.current = inkMode;

  const [strokePct, setStrokePct] = useState(0);
  const [burstPhase, setBurstPhase] = useState<BurstPhase>('idle');

  const beam = BEAM_THEME[highestRarity];
  const shatterShards = useMemo(
    () => (highestRarity === 'SP' ? buildGlassShards(20) : highestRarity === 'SSR' ? buildGlassShards(16) : []),
    [highestRarity],
  );

  // 静默预加载裂屏贴图，保证撞击第 1 帧零闪烁瞬出
  useEffect(() => {
    if (typeof Image === 'undefined') return;
    if (highestRarity === 'SP' || highestRarity === 'SSR') {
      const preload = new Image();
      preload.decoding = 'async';
      preload.src = highestRarity === 'SP' ? SP_SHATTER_SRC : SSR_SHATTER_SRC;
    }
  }, [highestRarity]);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((item) => item !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  }, []);

  const burstParticles = useMemo(() => {
    if (highestRarity === 'SSR') {
      return Array.from({ length: 28 }, (_, idx) => ({
        id: idx,
        leftPct: 3 + ((idx * 37) % 94),
        driftX: (idx % 2 === 0 ? 1 : -1) * (18 + ((idx * 19) % 44)),
        spin: (idx % 2 === 0 ? 1 : -1) * (240 + ((idx * 53) % 360)),
        dur: 1.05 + ((idx * 17) % 65) / 100,
        delay: ((idx * 23) % 28) / 100,
        size: idx % 3 === 0 ? 11 : 8,
        color: idx % 3 === 0 ? '#E9D5FF' : idx % 2 === 0 ? '#A855F7' : '#6E2EA8',
      }));
    }
    if (highestRarity === 'SP') {
      return Array.from({ length: 38 }, (_, idx) => ({
        id: idx,
        leftPct: 2 + ((idx * 29) % 96),
        driftX: (idx % 2 === 0 ? 1 : -1) * (22 + ((idx * 23) % 52)),
        spin: (idx % 2 === 0 ? 1 : -1) * (320 + ((idx * 61) % 380)),
        dur: 1.15 + ((idx * 19) % 70) / 100,
        delay: ((idx * 17) % 24) / 100,
        size: idx % 4 === 0 ? 12 : idx % 2 === 0 ? 9 : 6,
        color:
          idx % 4 === 0
            ? '#FFF4B8'
            : idx % 3 === 0
              ? '#D89C24'
              : idx % 5 === 0
                ? '#C62F24'
                : '#FDE68A',
      }));
    }
    if (highestRarity === 'SR') {
      return Array.from({ length: 18 }, (_, idx) => ({
        id: idx,
        leftPct: 6 + ((idx * 41) % 88),
        driftX: (idx % 2 === 0 ? 1 : -1) * (10 + ((idx * 13) % 28)),
        spin: (idx % 2 === 0 ? 1 : -1) * (180 + ((idx * 37) % 240)),
        dur: 0.95 + ((idx * 13) % 55) / 100,
        delay: ((idx * 19) % 22) / 100,
        size: 7 + (idx % 3) * 2,
        color: idx % 2 === 0 ? '#3FB896' : '#A7F3D0',
      }));
    }
    return [];
  }, [highestRarity]);

  const spawnSparks = useCallback((x: number, y: number, speed: number, countOverride?: number) => {
    const style = INK_STYLES[inkModeRef.current];
    const spawnCount = countOverride ?? Math.min(7, Math.max(2, Math.round(speed * 3.8 + 1)));
    for (let i = 0; i < spawnCount; i++) {
      if (particlesRef.current.length > 96) {
        particlesRef.current.shift();
      }
      const angle = Math.random() * Math.PI * 2;
      const mag = 0.4 + Math.random() * (1.2 + Math.min(speed, 1.4) * 1.1);
      particlesRef.current.push({
        x: x + (Math.random() - 0.5) * 6,
        y: y + (Math.random() - 0.5) * 6,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag - 0.85,
        life: 0,
        maxLife: 24 + Math.floor(Math.random() * 18),
        radius: 1.5 + Math.random() * 2.6,
        color: style.sparkPalette[Math.floor(Math.random() * style.sparkPalette.length)],
        coreColor: style.coreColor,
      });
    }
  }, []);

  const triggerBurst = useCallback(() => {
    if (triggeredRef.current) return;
    triggeredRef.current = true;
    isDrawingRef.current = false;
    pointerPosRef.current.active = false;
    lastPtRef.current = null;
    setStrokePct(100);
    setBurstPhase('gather');
    playSummonCharge(1);

    // 240ms 聚灵屏息收束
    schedule(() => {
      if (highestRarity === 'SP') {
        // SP 专属：立即起低鼓（音频内部约 0.18s 屏息接满屏金光编钟齐鸣）+ 0.22s 深墨暗场裂屏！
        playSummonBurst('SP');
        setBurstPhase('darkhold');
        schedule(() => {
          setBurstPhase('burst');
          schedule(() => onCompleteRef.current(), beam.burstDuration);
        }, 220);
      } else {
        setBurstPhase('burst');
        playSummonBurst(highestRarity);
        schedule(() => onCompleteRef.current(), beam.burstDuration);
      }
    }, 240);
  }, [beam.burstDuration, highestRarity, schedule]);

  const handleSkip = useCallback(() => {
    if (triggeredRef.current) return;
    triggeredRef.current = true;
    clearTimers();
    playTap();
    onCompleteRef.current();
  }, [clearTimers]);

  useEffect(() => {
    return () => {
      clearTimers();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [clearTimers]);

  // 双画布 DPR 尺寸同步（墨迹画布 + 实时灵火粒子画布）
  useEffect(() => {
    const inkCanvas = canvasRef.current;
    const fxCanvas = particleCanvasRef.current;
    const container = paperBoxRef.current;
    if (!inkCanvas || !fxCanvas || !container) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);

      if (inkCanvas.width !== targetW || inkCanvas.height !== targetH) {
        inkCanvas.width = targetW;
        inkCanvas.height = targetH;
        const ctx = inkCanvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
        }
      }

      if (fxCanvas.width !== targetW || fxCanvas.height !== targetH) {
        fxCanvas.width = targetW;
        fxCanvas.height = targetH;
        const fctx = fxCanvas.getContext('2d');
        if (fctx) {
          fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
      }
    };

    resize();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(resize);
      ro.observe(container);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  // 60fps 指尖灵火/墨星粒子渲染循环
  useEffect(() => {
    const fxCanvas = particleCanvasRef.current;
    if (!fxCanvas) return;

    const loop = () => {
      const ctx = fxCanvas.getContext('2d');
      if (ctx) {
        const w = fxCanvas.clientWidth;
        const h = fxCanvas.clientHeight;
        ctx.clearRect(0, 0, w, h);

        // 指尖灵韵光晕
        if (pointerPosRef.current.active && burstPhase === 'idle') {
          const style = INK_STYLES[inkModeRef.current];
          const px = pointerPosRef.current.x;
          const py = pointerPosRef.current.y;
          const grad = ctx.createRadialGradient(px, py, 1, px, py, 18);
          grad.addColorStop(0, style.coreColor);
          grad.addColorStop(0.45, `${style.sparkPalette[1]}88`);
          grad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px, py, 18, 0, Math.PI * 2);
          ctx.fill();
        }

        const list = particlesRef.current;
        for (let i = list.length - 1; i >= 0; i--) {
          const p = list[i];
          p.life += 1;
          if (p.life >= p.maxLife) {
            list.splice(i, 1);
            continue;
          }
          p.x += p.vx;
          p.y += p.vy;
          p.vx *= 0.96;
          p.vy = p.vy * 0.97 - 0.03; // 轻微灵火上浮
          const alpha = 1 - p.life / p.maxLife;
          const r = p.radius * (0.45 + alpha * 0.7);

          ctx.globalAlpha = alpha * 0.88;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 1.4, 0, Math.PI * 2);
          ctx.fill();

          ctx.globalAlpha = alpha;
          ctx.fillStyle = p.coreColor;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      rafRef.current = window.requestAnimationFrame(loop);
    };

    rafRef.current = window.requestAnimationFrame(loop);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [burstPhase]);

  const getLocalPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const paintStrokeDot = (x: number, y: number, w: number) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const style = INK_STYLES[inkModeRef.current];
    ctx.save();
    ctx.fillStyle = style.bleed;
    ctx.beginPath();
    ctx.arc(x, y, w * 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = style.stroke;
    ctx.beginPath();
    ctx.arc(x, y, w * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (triggeredRef.current || burstPhase !== 'idle') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getLocalPoint(e);
    const now = performance.now();
    isDrawingRef.current = true;
    pointerPosRef.current = { x: pt.x, y: pt.y, active: true };
    lastPtRef.current = { x: pt.x, y: pt.y, t: now, w: 9.4 };
    paintStrokeDot(pt.x, pt.y, 9.4);
    spawnSparks(pt.x, pt.y, 0.8, 6);
    if (now - lastBrushSfxRef.current > 110) {
      lastBrushSfxRef.current = now;
      playBrush();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || triggeredRef.current || burstPhase !== 'idle') return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const prev = lastPtRef.current;
    if (!canvas || !ctx || !prev) return;

    const pt = getLocalPoint(e);
    const now = performance.now();
    const dx = pt.x - prev.x;
    const dy = pt.y - prev.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1.5) return;

    const dt = Math.max(8, now - prev.t);
    const speed = dist / dt;
    const targetW = Math.max(3.4, Math.min(12.8, 12.2 - speed * 5));
    const width = prev.w * 0.58 + targetW * 0.42;
    const style = INK_STYLES[inkModeRef.current];

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.strokeStyle = style.bleed;
    ctx.lineWidth = width + 3.4;
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.quadraticCurveTo(prev.x, prev.y, (prev.x + pt.x) / 2, (prev.y + pt.y) / 2);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    ctx.strokeStyle = style.stroke;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.quadraticCurveTo(prev.x, prev.y, (prev.x + pt.x) / 2, (prev.y + pt.y) / 2);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    // 疾笔飞白
    if (speed > 0.68 && Math.random() < 0.46) {
      const offX = (Math.random() - 0.5) * 10;
      const offY = (Math.random() - 0.5) * 10;
      ctx.fillStyle = style.stroke;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(pt.x + offX, pt.y + offY, 1 + Math.random() * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    pointerPosRef.current = { x: pt.x, y: pt.y, active: true };
    spawnSparks(pt.x, pt.y, speed);

    pathLenRef.current += dist;
    lastPtRef.current = { x: pt.x, y: pt.y, t: now, w: width };

    const progress01 = Math.min(1, pathLenRef.current / RELEASE_THRESHOLD);
    const nextPct = Math.round(progress01 * 100);
    setStrokePct((old) => (Math.abs(nextPct - old) >= 3 || nextPct === 100 ? nextPct : old));

    if (now - lastBrushSfxRef.current > 180) {
      lastBrushSfxRef.current = now;
      playBrush();
    }
    if (now - lastChargeSfxRef.current > 150) {
      lastChargeSfxRef.current = now;
      playSummonCharge(progress01);
    }

    if (pathLenRef.current >= AUTO_THRESHOLD) {
      triggerBurst();
    }
  };

  const handlePointerEnd = () => {
    pointerPosRef.current.active = false;
    if (!isDrawingRef.current || triggeredRef.current) return;
    isDrawingRef.current = false;
    lastPtRef.current = null;
    if (pathLenRef.current >= RELEASE_THRESHOLD) {
      triggerBurst();
    }
  };

  const overlayContent = (
    <div
      className={`absolute inset-0 z-[45] flex flex-col overflow-hidden bg-[#F5F1E8] ${
        burstPhase === 'burst' ? beam.shakeClass : ''
      }`}
      style={{
        backgroundImage:
          'radial-gradient(ellipse 88% 72% at 50% 48%, #FAF7F0 0%, #F5F1E8 62%, #E8DEC9 100%)',
        paddingTop: 'max(14px, var(--sat))',
        paddingBottom: 'max(12px, var(--sab))',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="一笔绘灵符启阵"
    >
      {/* 温润内缩套印细线框（避开灵动岛，仅作轻装饰） */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-[6px] rounded-[12px] border border-[#171614]/12"
      />

      {/* 聚灵收束光环（240ms） */}
      {burstPhase === 'gather' ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
        >
          <div
            className="gacha-converge-ring h-[320px] w-[320px] rounded-full border-[3px]"
            style={{
              borderColor:
                highestRarity === 'SP'
                  ? '#D89C24'
                  : highestRarity === 'SSR'
                    ? '#A855F7'
                    : highestRarity === 'SR'
                      ? '#3FB896'
                      : '#4D82B8',
            }}
          />
        </div>
      ) : null}

      {/* SP 专属 0.22s 深墨暗场屏息 + 裂屏金隙蓄力 */}
      {burstPhase === 'darkhold' ? (
        <div
          aria-hidden="true"
          className="gacha-dark-hold pointer-events-none absolute inset-0 z-40 overflow-hidden bg-[#120E0A]"
          style={
            {
              '--shatter-ox': '61%',
              '--shatter-oy': '50%',
            } as React.CSSProperties
          }
        >
          <img
            src={SP_SHATTER_SRC}
            alt=""
            draggable={false}
            decoding="sync"
            className="gacha-dark-hold-crack pointer-events-none absolute inset-0 h-full w-full object-cover select-none"
          />
          <div
            className="pointer-events-none absolute top-[50%] left-[61%] h-[160px] w-[160px] -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(255,253,240,0.92) 0%, rgba(255,214,102,0.45) 38%, rgba(216,156,36,0) 72%)',
            }}
          />
        </div>
      ) : null}

      {/* 爆发阶段全屏光柱、色阶粒子与电影级裂屏贴图演出 */}
      {burstPhase === 'burst' ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-40 overflow-hidden"
        >
          {/* 基底光晕 */}
          <div
            className="absolute inset-0"
            style={{
              background: `radial-gradient(ellipse 78% 82% at 50% 54%, ${beam.soft} 0%, ${beam.edge} 56%, rgba(245,241,232,0) 88%)`,
            }}
          />

          {/* R / SR 苍蓝 / 翠青水墨涟漪圈 */}
          {highestRarity === 'R' || highestRarity === 'SR' ? (
            <>
              <span
                className="gacha-ripple-ring absolute top-1/2 left-1/2 h-[220px] w-[220px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px]"
                style={{ borderColor: beam.core }}
              />
              <span
                className="gacha-ripple-ring absolute top-1/2 left-1/2 h-[220px] w-[220px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[2px]"
                style={{ borderColor: beam.mid, animationDelay: '110ms' }}
              />
            </>
          ) : null}

          {/* 升腾柔边主光柱（位于裂屏层后方，左右边缘羽化渐变，绝不遮挡中心爆裂裂隙） */}
          <div
            className="gacha-beam-shoot absolute bottom-0 left-1/2 h-[112%] w-[74%]"
            style={
              {
                '--beam-dur': `${beam.burstDuration}ms`,
                background: `linear-gradient(180deg, rgba(250,247,240,0) 0%, ${beam.soft} 30%, ${beam.edge} 78%, rgba(250,247,240,0) 100%)`,
                maskImage:
                  'linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.65) 28%, rgba(0,0,0,0.88) 50%, rgba(0,0,0,0.65) 72%, rgba(0,0,0,0) 100%)',
                WebkitMaskImage:
                  'linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.65) 28%, rgba(0,0,0,0.88) 50%, rgba(0,0,0,0.65) 72%, rgba(0,0,0,0) 100%)',
              } as React.CSSProperties
            }
          />
          <div
            className="gacha-beam-shoot absolute bottom-0 left-1/2 h-[112%] w-[36%]"
            style={
              {
                '--beam-dur': `${beam.burstDuration}ms`,
                background:
                  highestRarity === 'SP' || highestRarity === 'SSR'
                    ? 'linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,251,235,0.34) 48%, rgba(255,255,255,0.48) 100%)'
                    : 'linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,251,235,0.58) 46%, rgba(255,255,255,0.78) 100%)',
                maskImage:
                  'linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.62) 32%, rgba(0,0,0,0.86) 50%, rgba(0,0,0,0.62) 68%, rgba(0,0,0,0) 100%)',
                WebkitMaskImage:
                  'linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.62) 32%, rgba(0,0,0,0.86) 50%, rgba(0,0,0,0.62) 68%, rgba(0,0,0,0) 100%)',
              } as React.CSSProperties
            }
          />

          {/* SSR 紫霞满屏雾 + 真半透明紫雷裂屏贴图 + 晶屑碎玻璃（置于光柱前景） */}
          {highestRarity === 'SSR' ? (
            <div
              className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
              style={
                {
                  '--shatter-ox': '50%',
                  '--shatter-oy': '50%',
                  '--shatter-dur': `${beam.burstDuration}ms`,
                } as React.CSSProperties
              }
            >
              {/* 短暂压暗宣纸底衬托高压紫电与晶莹裂纹 */}
              <div
                className="gacha-shatter-scrim absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse 92% 78% at 50% 50%, rgba(26,12,42,0.28) 0%, rgba(18,8,32,0.52) 100%)',
                }}
              />
              <div
                className="gacha-purple-flash absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse 92% 76% at 50% 50%, rgba(233,213,255,0.88) 0%, rgba(168,85,247,0.5) 48%, rgba(110,46,168,0.2) 100%)',
                }}
              />
              <img
                src={SSR_SHATTER_SRC}
                alt=""
                draggable={false}
                decoding="sync"
                className="gacha-shatter-plate pointer-events-none absolute inset-0 h-full w-full object-cover select-none"
              />
              <img
                src={SSR_SHATTER_SRC}
                alt=""
                draggable={false}
                decoding="sync"
                className="gacha-shatter-pulse pointer-events-none absolute inset-0 h-full w-full object-cover select-none"
                style={{ mixBlendMode: 'screen' }}
              />
              <div
                className="gacha-shatter-core pointer-events-none absolute top-[50%] left-[50%] h-[320px] w-[320px] rounded-full"
                style={{
                  background:
                    'radial-gradient(circle, rgba(255,255,255,0.96) 0%, rgba(233,213,255,0.84) 24%, rgba(168,85,247,0.44) 52%, rgba(110,46,168,0) 76%)',
                }}
              />
              {shatterShards.map((shard) => (
                <span
                  key={shard.id}
                  className="gacha-glass-shard pointer-events-none absolute top-[50%] left-[50%]"
                  style={
                    {
                      width: `${shard.w}px`,
                      height: `${shard.h}px`,
                      clipPath: shard.clip,
                      WebkitClipPath: shard.clip,
                      marginLeft: `${-shard.w / 2}px`,
                      marginTop: `${-shard.h / 2}px`,
                      background:
                        shard.id % 2 === 0
                          ? 'linear-gradient(135deg, rgba(255,255,255,0.86) 0%, rgba(233,213,255,0.52) 48%, rgba(168,85,247,0.28) 100%)'
                          : 'linear-gradient(150deg, rgba(243,232,255,0.78) 0%, rgba(192,132,252,0.44) 56%, rgba(88,28,135,0.24) 100%)',
                      animationDelay: `${shard.delay}s`,
                      '--sx': `${shard.sx}px`,
                      '--sy': `${shard.sy}px`,
                      '--sr': `${shard.sr}deg`,
                      '--shard-dur': `${shard.dur}s`,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          ) : null}

          {/* SP 满屏金光乍现 + 放射射线 + 真半透明熔金裂屏贴图 + 飞溅碎玻璃（置于光柱前景） */}
          {highestRarity === 'SP' ? (
            <div
              className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
              style={
                {
                  '--shatter-ox': '61%',
                  '--shatter-oy': '50%',
                  '--shatter-dur': `${beam.burstDuration}ms`,
                } as React.CSSProperties
              }
            >
              {/* 短暂深墨底压衬熔金裂纹层次，破屏瞬间自然散去 */}
              <div
                className="gacha-shatter-scrim absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse 92% 82% at 61% 50%, rgba(24,14,6,0.26) 0%, rgba(16,10,6,0.58) 100%)',
                }}
              />
              <div
                className="gacha-gold-flash absolute inset-0"
                style={{
                  background:
                    'radial-gradient(circle at 61% 50%, #FFFDF0 0%, #FFF4B8 26%, rgba(216,156,36,0.78) 54%, rgba(198,47,36,0.38) 100%)',
                }}
              />
              <div className="gacha-sun-rays absolute top-[50%] left-[61%] h-[980px] w-[980px] opacity-85" />
              <img
                src={SP_SHATTER_SRC}
                alt=""
                draggable={false}
                decoding="sync"
                className="gacha-shatter-plate pointer-events-none absolute inset-0 h-full w-full object-cover select-none"
              />
              <img
                src={SP_SHATTER_SRC}
                alt=""
                draggable={false}
                decoding="sync"
                className="gacha-shatter-pulse pointer-events-none absolute inset-0 h-full w-full object-cover select-none"
                style={{ mixBlendMode: 'screen' }}
              />
              <div
                className="gacha-shatter-core pointer-events-none absolute top-[50%] left-[61%] h-[360px] w-[360px] rounded-full"
                style={{
                  background:
                    'radial-gradient(circle, rgba(255,255,255,1) 0%, rgba(255,244,184,0.92) 26%, rgba(216,156,36,0.48) 54%, rgba(198,47,36,0) 78%)',
                }}
              />
              {shatterShards.map((shard) => (
                <span
                  key={shard.id}
                  className="gacha-glass-shard pointer-events-none absolute top-[50%] left-[61%]"
                  style={
                    {
                      width: `${shard.w}px`,
                      height: `${shard.h}px`,
                      clipPath: shard.clip,
                      WebkitClipPath: shard.clip,
                      marginLeft: `${-shard.w / 2}px`,
                      marginTop: `${-shard.h / 2}px`,
                      background:
                        shard.id % 3 === 0
                          ? 'linear-gradient(135deg, rgba(255,253,240,0.92) 0%, rgba(255,244,184,0.58) 46%, rgba(216,156,36,0.3) 100%)'
                          : 'linear-gradient(155deg, rgba(255,255,255,0.8) 0%, rgba(253,230,138,0.48) 52%, rgba(198,47,36,0.22) 100%)',
                      animationDelay: `${shard.delay}s`,
                      '--sx': `${shard.sx}px`,
                      '--sy': `${shard.sy}px`,
                      '--sr': `${shard.sr}deg`,
                      '--shard-dur': `${shard.dur}s`,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          ) : null}

          {/* 氛围粒子 */}
          {burstParticles.map((p) => (
            <span
              key={p.id}
              className={`absolute top-0 z-20 ${
                highestRarity === 'SP'
                  ? 'gacha-gold-leaf rounded-[2px]'
                  : 'gacha-petal rounded-full'
              }`}
              style={
                {
                  left: `${p.leftPct}%`,
                  width: `${p.size}px`,
                  height: `${highestRarity === 'SP' ? p.size * 1.35 : p.size * 0.72}px`,
                  backgroundColor: p.color,
                  animationDelay: `${p.delay}s`,
                  '--drift-x': `${p.driftX}px`,
                  '--spin': `${p.spin}deg`,
                  '--dur': `${p.dur}s`,
                } as React.CSSProperties
              }
            />
          ))}

          {/* 品质印签 */}
          <div className="gacha-stamp-slam absolute inset-x-0 bottom-[18%] z-30 flex flex-col items-center">
            <div
              className="rounded-[12px] border-[1.5px] px-5 py-2 text-center"
              style={{
                backgroundColor: beam.badgeBg,
                borderColor: beam.badgeBorder,
                boxShadow: `0 10px 30px ${beam.soft}`,
              }}
            >
              <div
                className="font-display text-[22px] font-bold tracking-[0.2em]"
                style={{ color: beam.textColor }}
              >
                {beam.label}
              </div>
              <div
                className="mt-0.5 text-[10px] font-semibold tracking-[0.14em] opacity-80"
                style={{ color: beam.textColor }}
              >
                {beam.subLabel}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* 顶栏提示与跳过画符（严格位于安全区内，绝不撞灵动岛） */}
      <header className="relative z-20 flex w-full shrink-0 items-center justify-between gap-2 px-4 pt-1 pb-2">
        <div className="min-w-0 flex-1 text-left">
          <h2 className="font-display text-[18px] font-bold tracking-[0.06em] text-[#171614] whitespace-nowrap">
            一笔绘灵符 · 启阵
          </h2>
          <p className="mt-0.5 truncate text-[11px] font-medium text-[#4B453C]">
            {poolName} · {count === 10 ? '十连祈灵' : '单抽祈灵'}
          </p>
        </div>
        <button
          type="button"
          onClick={handleSkip}
          className="btn-chop-paper shrink-0 rounded-[9px] px-3 py-1.5 text-[11px] whitespace-nowrap text-[#4B453C] hover:text-[#171614]"
        >
          跳过画符
        </button>
      </header>

      {/* 居中竖版黄米宣纸朱框符箓画布 */}
      <main className="relative z-20 flex min-h-0 w-full flex-1 flex-col items-center justify-center px-4 py-2">
        <div
          ref={paperBoxRef}
          className={`relative aspect-[2/3] h-[380px] max-h-[56dvh] w-auto max-w-[82%] overflow-hidden rounded-[14px] border-[2px] border-[#C62F24]/85 transition-transform duration-200 ${
            burstPhase === 'gather' ? 'gacha-paper-gather' : ''
          }`}
          style={{
            background:
              'linear-gradient(180deg, #F9F0D3 0%, #F2E2B4 52%, #EAD59F 100%)',
            boxShadow:
              '0 16px 40px rgba(96, 62, 18, 0.22), 0 3px 10px rgba(23, 22, 20, 0.1), inset 0 0 28px rgba(198, 47, 36, 0.08)',
          }}
        >
          {/* 朱框内双线与四角圆纹 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-[8px] rounded-[9px] border border-[#C62F24]/45"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-[14px] left-[14px] h-2 w-2 rounded-full border border-[#C62F24]/55"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-[14px] right-[14px] h-2 w-2 rounded-full border border-[#C62F24]/55"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[14px] left-[14px] h-2 w-2 rounded-full border border-[#C62F24]/55"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-[14px] bottom-[14px] h-2 w-2 rounded-full border border-[#C62F24]/55"
          />

          {/* 符纸淡朱引笔水印 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex flex-col items-center justify-between py-6 select-none"
          >
            <span className="font-display text-[14px] font-bold tracking-[0.28em] text-[#C62F24]/30">
              太古敕令
            </span>
            <div className="relative flex items-center justify-center">
              <svg
                viewBox="0 0 120 180"
                className="h-[172px] w-[116px] opacity-[0.18]"
                fill="none"
              >
                <circle
                  cx="60"
                  cy="90"
                  r="44"
                  stroke="#C62F24"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
                <path
                  d="M60 22 V158 M34 52 H86 M28 90 H92 M36 128 H84"
                  stroke="#C62F24"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <path
                  d="M44 38 C76 50, 44 102, 78 142"
                  stroke="#C62F24"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeDasharray="6 6"
                />
              </svg>
              <span className="font-display absolute text-[60px] font-bold text-[#C62F24]/16">
                灵
              </span>
            </div>
            <span className="font-display text-[12px] font-bold tracking-[0.22em] text-[#C62F24]/28">
              随心挥毫
            </span>
          </div>

          {/* 墨迹画布 */}
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            onPointerLeave={handlePointerEnd}
            style={{ touchAction: 'none' }}
            className="relative z-10 h-full w-full cursor-crosshair"
          />

          {/* 实时指尖灵火/墨星粒子画布 */}
          <canvas
            ref={particleCanvasRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 h-full w-full"
          />
        </div>
      </main>

      {/* 底部墨色切换与笔意进度 */}
      <footer className="relative z-20 flex w-full shrink-0 flex-col items-center gap-2.5 px-4 pt-1 pb-1">
        <div className="w-[230px] max-w-[82%]">
          <div className="flex items-center justify-between text-[11px] text-[#4B453C]">
            <span className="flex items-center gap-1 font-medium">
              <IconSpark className="h-3 w-3 text-[#B4251B]" />
              {strokePct >= 100
                ? '灵韵已满 · 松手启阵'
                : strokePct > 0
                  ? '继续挥毫凝聚灵意'
                  : '于符纸上任意划动一笔'}
            </span>
            <span className="tabular-nums font-bold text-[#171614]">{strokePct}%</span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full border border-[#171614]/16 bg-[#E6DCCA]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#D53A2E] via-[#D89C24] to-[#B7261C] transition-[width] duration-100"
              style={{ width: `${strokePct}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {(['cinnabar', 'pine'] as const).map((mode) => {
            const active = inkMode === mode;
            const style = INK_STYLES[mode];
            return (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  playTap();
                  setInkMode(mode);
                }}
                className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'border-[#171614]/45 bg-[#FAF7F0] text-[#171614] shadow-[0_2px_6px_rgba(23,22,20,0.08)]'
                    : 'border-[#171614]/14 bg-transparent text-[#6A6256] hover:bg-[#FAF7F0]/55'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: style.dot }}
                />
                {style.label}墨
              </button>
            );
          })}
        </div>
      </footer>
    </div>
  );

  const portalTarget =
    typeof document !== 'undefined'
      ? (document.querySelector('.phone-frame') as HTMLElement | null)
      : null;

  return portalTarget ? createPortal(overlayContent, portalTarget) : overlayContent;
}
