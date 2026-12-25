import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { IconSpark } from '@/components/common/WoodcutIcons';
import type { Rarity } from '@/types/game';
import { playBrush, playSummonReveal, playTap } from '@/utils/sfx';

interface TalismanDrawOverlayProps {
  highestRarity: Rarity;
  poolName: string;
  count: 1 | 10;
  onComplete: () => void;
}

type InkMode = 'cinnabar' | 'pine';

const INK_STYLES: Record<
  InkMode,
  { stroke: string; bleed: string; label: string; dot: string }
> = {
  cinnabar: {
    stroke: '#C62F24',
    bleed: 'rgba(198, 47, 36, 0.18)',
    label: '朱砂',
    dot: '#C62F24',
  },
  pine: {
    stroke: '#1B1916',
    bleed: 'rgba(23, 22, 20, 0.16)',
    label: '松烟',
    dot: '#171614',
  },
};

const BEAM_THEME: Record<
  Rarity,
  {
    color: string;
    soft: string;
    edge: string;
    label: string;
    textColor: string;
    shakeClass: string;
  }
> = {
  R: {
    color: '#3E6F9E',
    soft: 'rgba(62, 111, 158, 0.32)',
    edge: 'rgba(62, 111, 158, 0.08)',
    label: '苍蓝启阵',
    textColor: '#284B6E',
    shakeClass: '',
  },
  SR: {
    color: '#73429A',
    soft: 'rgba(115, 66, 154, 0.36)',
    edge: 'rgba(115, 66, 154, 0.08)',
    label: '紫气东来',
    textColor: '#5B337A',
    shakeClass: '',
  },
  SSR: {
    color: '#D89C24',
    soft: 'rgba(216, 156, 36, 0.44)',
    edge: 'rgba(216, 156, 36, 0.12)',
    label: '金光破云',
    textColor: '#8A5C0C',
    shakeClass: 'screen-shake-sm',
  },
  SP: {
    color: '#C62F24',
    soft: 'rgba(198, 47, 36, 0.48)',
    edge: 'rgba(198, 47, 36, 0.14)',
    label: '太古显圣',
    textColor: '#B4251B',
    shakeClass: 'screen-shake-lg',
  },
};

const RELEASE_THRESHOLD = 90;
const AUTO_THRESHOLD = 180;

export function TalismanDrawOverlay({
  highestRarity,
  poolName,
  count,
  onComplete,
}: TalismanDrawOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const paperBoxRef = useRef<HTMLDivElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number; t: number; w: number } | null>(null);
  const pathLenRef = useRef(0);
  const lastBrushSfxRef = useRef(0);
  const triggeredRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [inkMode, setInkMode] = useState<InkMode>('cinnabar');
  const inkModeRef = useRef<InkMode>(inkMode);
  inkModeRef.current = inkMode;

  const [strokePct, setStrokePct] = useState(0);
  const [beamActive, setBeamActive] = useState(false);

  const beam = BEAM_THEME[highestRarity];

  const triggerBeam = useCallback(() => {
    if (triggeredRef.current) return;
    triggeredRef.current = true;
    isDrawingRef.current = false;
    lastPtRef.current = null;
    setStrokePct(100);
    setBeamActive(true);
    playSummonReveal(highestRarity);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      onCompleteRef.current();
    }, 650);
  }, [highestRarity]);

  const handleSkip = useCallback(() => {
    if (triggeredRef.current) return;
    triggeredRef.current = true;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    playTap();
    onCompleteRef.current();
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  // 画布 DPR 尺寸同步
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = paperBoxRef.current;
    if (!canvas || !container) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (canvas.width === targetW && canvas.height === targetH) return;
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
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
    ctx.arc(x, y, w * 0.68, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = style.stroke;
    ctx.beginPath();
    ctx.arc(x, y, w * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (triggeredRef.current || beamActive) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getLocalPoint(e);
    const now = performance.now();
    isDrawingRef.current = true;
    lastPtRef.current = { x: pt.x, y: pt.y, t: now, w: 9.2 };
    paintStrokeDot(pt.x, pt.y, 9.2);
    if (now - lastBrushSfxRef.current > 110) {
      lastBrushSfxRef.current = now;
      playBrush();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || triggeredRef.current || beamActive) return;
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
    const speed = dist / dt; // px per ms
    const targetW = Math.max(3.4, Math.min(12.6, 12.2 - speed * 5.2));
    const width = prev.w * 0.6 + targetW * 0.4;
    const style = INK_STYLES[inkModeRef.current];

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 宣纸微晕墨边
    ctx.strokeStyle = style.bleed;
    ctx.lineWidth = width + 3.2;
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.quadraticCurveTo(prev.x, prev.y, (prev.x + pt.x) / 2, (prev.y + pt.y) / 2);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    // 实心笔锋主迹
    ctx.strokeStyle = style.stroke;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.quadraticCurveTo(prev.x, prev.y, (prev.x + pt.x) / 2, (prev.y + pt.y) / 2);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    // 疾笔飞白星点
    if (speed > 0.72 && Math.random() < 0.42) {
      const offX = (Math.random() - 0.5) * 9;
      const offY = (Math.random() - 0.5) * 9;
      ctx.fillStyle = style.stroke;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(pt.x + offX, pt.y + offY, 1 + Math.random() * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    pathLenRef.current += dist;
    lastPtRef.current = { x: pt.x, y: pt.y, t: now, w: width };

    const nextPct = Math.min(100, Math.round((pathLenRef.current / RELEASE_THRESHOLD) * 100));
    setStrokePct((old) => (Math.abs(nextPct - old) >= 4 || nextPct === 100 ? nextPct : old));

    if (now - lastBrushSfxRef.current > 180) {
      lastBrushSfxRef.current = now;
      playBrush();
    }

    if (pathLenRef.current >= AUTO_THRESHOLD) {
      triggerBeam();
    }
  };

  const handlePointerEnd = () => {
    if (!isDrawingRef.current || triggeredRef.current) return;
    isDrawingRef.current = false;
    lastPtRef.current = null;
    if (pathLenRef.current >= RELEASE_THRESHOLD) {
      triggerBeam();
    }
  };

  const overlayContent = (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center p-2.5"
      style={{ backgroundColor: 'rgba(23, 22, 20, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-label="一笔绘灵符启阵"
    >
      <div
        className={`relative flex h-full w-full flex-col items-center justify-between overflow-hidden rounded-[14px] border-[1.5px] border-[#171614]/55 bg-[#F5F1E8] px-4 py-4 ${
          beamActive ? beam.shakeClass : ''
        }`}
        style={{
          backgroundImage:
            'radial-gradient(ellipse 84% 72% at 50% 48%, #FAF7F0 0%, #F5F1E8 62%, #E8DEC9 100%)',
          boxShadow: '0 22px 52px rgba(23, 22, 20, 0.42)',
        }}
      >
        {/* 内缩套印细框 */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[6px] rounded-[10px] border border-[#171614]/14"
        />

        {/* 光柱升腾全屏辉光演出 */}
        {beamActive ? (
          <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
            <div
              className="absolute inset-0 transition-opacity duration-300"
              style={{
                background: `radial-gradient(ellipse 70% 80% at 50% 58%, ${beam.soft} 0%, ${beam.edge} 52%, rgba(245,241,232,0) 85%)`,
              }}
            />
            <div
              className="beam-rise absolute bottom-0 left-1/2 h-[112%] w-[64%] -translate-x-1/2"
              style={{
                background: `linear-gradient(180deg, rgba(250,247,240,0) 0%, ${beam.soft} 22%, ${beam.color} 72%, rgba(250,247,240,0.92) 100%)`,
              }}
            />
            <div
              className="beam-rise absolute bottom-0 left-1/2 h-[112%] w-[20%] -translate-x-1/2"
              style={{
                background: `linear-gradient(180deg, rgba(250,247,240,0) 0%, rgba(250,247,240,0.72) 48%, #FAF7F0 100%)`,
              }}
            />
            <div className="absolute inset-x-0 bottom-[18%] flex flex-col items-center">
              <span
                className="font-display rounded-[10px] border bg-[#FAF7F0]/95 px-4 py-1.5 text-[18px] font-bold tracking-[0.18em]"
                style={{
                  color: beam.textColor,
                  borderColor: `${beam.color}66`,
                  boxShadow: `0 6px 24px ${beam.soft}`,
                }}
              >
                {beam.label}
              </span>
            </div>
          </div>
        ) : null}

        {/* 顶栏提示与跳过画符 */}
        <div className="relative z-20 flex w-full items-center justify-between gap-2 pt-1">
          <div className="min-w-0 flex-1 text-left">
            <h2 className="font-display text-[17px] font-bold tracking-[0.06em] text-[#171614] whitespace-nowrap">
              一笔绘灵符 · 启阵
            </h2>
            <p className="mt-0.5 truncate text-[11px] font-medium text-[#4B453C]">
              {poolName} · {count === 10 ? '十连祈灵' : '单抽祈灵'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSkip}
            className="btn-chop-paper shrink-0 rounded-[9px] px-2.5 py-1.5 text-[11px] whitespace-nowrap text-[#4B453C] hover:text-[#171614]"
          >
            跳过画符
          </button>
        </div>

        {/* 居中竖版黄米宣纸朱框符箓画布 */}
        <div className="relative z-20 flex w-full flex-1 flex-col items-center justify-center py-3">
          <div
            ref={paperBoxRef}
            className="relative aspect-[2/3] h-[356px] max-h-[54dvh] w-auto max-w-[82%] overflow-hidden rounded-[12px] border-[2px] border-[#C62F24]/85"
            style={{
              background:
                'linear-gradient(180deg, #F9F0D3 0%, #F2E2B4 52%, #EAD59F 100%)',
              boxShadow:
                '0 14px 36px rgba(96, 62, 18, 0.2), 0 3px 10px rgba(23, 22, 20, 0.1), inset 0 0 28px rgba(198, 47, 36, 0.08)',
            }}
          >
            {/* 朱框内双线与四角纹点 */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[7px] rounded-[8px] border border-[#C62F24]/45"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-[13px] left-[13px] h-2 w-2 rounded-full border border-[#C62F24]/55"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-[13px] right-[13px] h-2 w-2 rounded-full border border-[#C62F24]/55"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-[13px] left-[13px] h-2 w-2 rounded-full border border-[#C62F24]/55"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-[13px] bottom-[13px] h-2 w-2 rounded-full border border-[#C62F24]/55"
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
                  className="h-[168px] w-[112px] opacity-[0.18]"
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
                <span className="font-display absolute text-[58px] font-bold text-[#C62F24]/16">
                  灵
                </span>
              </div>
              <span className="font-display text-[12px] font-bold tracking-[0.22em] text-[#C62F24]/28">
                随心挥毫
              </span>
            </div>

            {/* 交互挥毫画布 */}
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
          </div>
        </div>

        {/* 底部墨色切换与笔意进度 */}
        <div className="relative z-20 flex w-full flex-col items-center gap-2.5 pb-1">
          <div className="w-[210px] max-w-[78%]">
            <div className="flex items-center justify-between text-[10px] text-[#4B453C]">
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
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full border border-[#171614]/16 bg-[#E6DCCA]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#D53A2E] to-[#B7261C] transition-[width] duration-100"
                style={{ width: `${strokePct}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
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
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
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
        </div>
      </div>
    </div>
  );

  const portalTarget =
    typeof document !== 'undefined'
      ? (document.querySelector('.phone-frame') as HTMLElement | null)
      : null;

  return portalTarget ? createPortal(overlayContent, portalTarget) : overlayContent;
}
