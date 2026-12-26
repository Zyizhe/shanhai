import { useEffect, useRef, useState } from 'react';
import { useGameStore, type MarqueeTone } from '@/store/useGameStore';
import { IconClose } from '@/components/common/WoodcutIcons';

interface WorldMarqueeBarProps {
  /** 距离顶部的偏移，默认紧贴 TopResourceBar 正下方 */
  topOffset?: string;
  className?: string;
}

const TONE_STYLE: Record<
  MarqueeTone,
  {
    barBg: string;
    border: string;
    text: string;
    badgeBg: string;
    badgeText: string;
    badgeBorder: string;
    badgeLabel: string;
    closeColor: string;
  }
> = {
  gold: {
    barBg: 'linear-gradient(90deg, #2A1F12 0%, #382714 50%, #2A1F12 100%)',
    border: 'rgba(229, 193, 108, 0.72)',
    text: '#FFF2D2',
    badgeBg: '#E6BC5A',
    badgeText: '#2A1B08',
    badgeBorder: '#B88725',
    badgeLabel: '金榜',
    closeColor: '#E8D5A6',
  },
  violet: {
    barBg: 'linear-gradient(90deg, #21162B 0%, #331E44 50%, #21162B 100%)',
    border: 'rgba(189, 146, 232, 0.72)',
    text: '#F5ECFD',
    badgeBg: '#C8A3ED',
    badgeText: '#221231',
    badgeBorder: '#8B5EB8',
    badgeLabel: '登顶',
    closeColor: '#DEC9F4',
  },
  cinnabar: {
    barBg: 'linear-gradient(90deg, #4B130E 0%, #6D1B14 50%, #4B130E 100%)',
    border: 'rgba(240, 200, 114, 0.84)',
    text: '#FFF5E1',
    badgeBg: '#E9C46A',
    badgeText: '#6F170F',
    badgeBorder: '#B52B20',
    badgeLabel: '喜报',
    closeColor: '#F7DFAB',
  },
};

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function IconHorn({ className = 'h-3 w-3' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
    >
      <path d="M4 10 H8 L16 5 V19 L8 14 H4 Z" />
      <path d="M19 9.5 V14.5" />
    </svg>
  );
}

export function WorldMarqueeBar({
  topOffset = 'calc(max(8px, var(--sat)) + 45px)',
  className = '',
}: WorldMarqueeBarProps) {
  const marqueeEnabled = useGameStore(
    (s) => s.save.settings.marqueeEnabled ?? true,
  );
  const current = useGameStore((s) => s.marqueeQueue[0] ?? null);
  const queueLen = useGameStore((s) => s.marqueeQueue.length);
  const shiftMarquee = useGameStore((s) => s.shiftMarquee);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLSpanElement | null>(null);
  const [reduced, setReduced] = useState(prefersReducedMotion);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    if (!marqueeEnabled || !current) return;

    if (reduced) {
      const timer = window.setTimeout(() => {
        shiftMarquee();
      }, 3600);
      return () => window.clearTimeout(timer);
    }

    const trackEl = trackRef.current;
    const textEl = textRef.current;
    if (!trackEl || !textEl) return;

    let cancelled = false;
    let anim: Animation | null = null;
    let fallbackTimer: number | null = null;

    const raf = window.requestAnimationFrame(() => {
      if (cancelled) return;
      const trackWidth = Math.max(120, trackEl.clientWidth);
      const textWidth = Math.max(80, textEl.scrollWidth);
      const totalDistance = trackWidth + textWidth + 24;
      const durationMs = Math.max(4600, Math.min(11500, Math.round((totalDistance / 68) * 1000)));

      if (typeof textEl.animate === 'function') {
        anim = textEl.animate(
          [
            { transform: `translate3d(${trackWidth + 8}px, 0, 0)` },
            { transform: `translate3d(-${textWidth + 16}px, 0, 0)` },
          ],
          {
            duration: durationMs,
            easing: 'linear',
            fill: 'forwards',
          },
        );
        anim.onfinish = () => {
          if (!cancelled) shiftMarquee();
        };
      } else {
        fallbackTimer = window.setTimeout(() => {
          if (!cancelled) shiftMarquee();
        }, durationMs);
      }
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
      anim?.cancel();
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
    };
  }, [marqueeEnabled, current, reduced, shiftMarquee]);

  if (!marqueeEnabled || !current) {
    return null;
  }

  const palette = TONE_STYLE[current.tone];

  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-auto absolute right-2 left-2 z-30 flex h-[26px] items-center gap-1.5 overflow-hidden rounded-[8px] border px-1.5 ${className}`}
      style={{
        top: topOffset,
        background: palette.barBg,
        borderColor: palette.border,
        boxShadow: '0 4px 12px rgba(23, 22, 20, 0.28)',
      }}
    >
      {/* 左侧印鉴徽章 */}
      <span
        className="font-display inline-flex h-[18px] shrink-0 items-center gap-0.5 rounded-[5px] border px-1.5 text-[9px] font-bold leading-none tracking-[0.06em] whitespace-nowrap"
        style={{
          backgroundColor: palette.badgeBg,
          color: palette.badgeText,
          borderColor: palette.badgeBorder,
        }}
      >
        <IconHorn className="h-2.5 w-2.5 shrink-0" />
        <span>{palette.badgeLabel}</span>
      </span>

      {/* 中部横向滚动视口 */}
      <div
        ref={trackRef}
        className="relative min-w-0 flex-1 overflow-hidden leading-none"
      >
        {reduced ? (
          <span
            key={current.id}
            ref={textRef}
            className="block truncate text-[11px] font-semibold tracking-[0.02em]"
            style={{ color: palette.text }}
          >
            {current.text}
          </span>
        ) : (
          <span
            key={current.id}
            ref={textRef}
            className="inline-block text-[11px] font-semibold leading-none tracking-[0.02em] whitespace-nowrap will-change-transform"
            style={{ color: palette.text }}
          >
            {current.text}
          </span>
        )}
      </div>

      {/* 队列计数（多余 1 条时微显） */}
      {queueLen > 1 ? (
        <span
          className="tabular-nums shrink-0 rounded-[4px] border px-1 py-[1px] text-[8px] font-bold leading-none"
          style={{
            borderColor: palette.border,
            color: palette.closeColor,
          }}
        >
          +{queueLen - 1}
        </span>
      ) : null}

      {/* 右侧迷你跳过按钮 */}
      <button
        type="button"
        onClick={shiftMarquee}
        aria-label="跳过当前全服捷报"
        title="跳过当前捷报"
        className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] transition-opacity hover:opacity-100 active:scale-90"
        style={{ color: palette.closeColor, opacity: 0.84 }}
      >
        <IconClose className="h-3 w-3" />
      </button>
    </div>
  );
}
