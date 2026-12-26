import { useEffect, useRef, useState } from 'react';
import {
  IconCoin,
  IconGear,
  IconJade,
  IconScroll,
  IconShield,
  IconSword,
} from '@/components/common/WoodcutIcons';
import { calcVipTier, formatNumber } from '@/engine/formulas';
import { selectFormationPower, useGameStore } from '@/store/useGameStore';
import {
  registerResourceAnchor,
  subscribeResourcePulse,
  type FlyRewardKind,
} from '@/utils/rewardFlyer';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** 轻量级数字滚动递增 Hook：增加时 380ms ease-out RAF 滚轮递增，减少时立即同步 */
function useRollingNumber(target: number, durationMs = 380): number {
  const [display, setDisplay] = useState(target);
  const displayRef = useRef(target);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const from = displayRef.current;
    if (target <= from || prefersReducedMotion()) {
      displayRef.current = target;
      setDisplay(target);
      return;
    }

    const startAt = performance.now();
    const diff = target - from;

    const step = (now: number) => {
      const t = Math.min(1, (now - startAt) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = t >= 1 ? target : Math.round(from + diff * eased);
      displayRef.current = next;
      setDisplay(next);
      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = window.requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [target, durationMs]);

  return display;
}

export function TopResourceBar() {
  const save = useGameStore((s) => s.save);
  const setSettingsOpen = useGameStore((s) => s.setSettingsOpen);
  const setTab = useGameStore((s) => s.setTab);

  const copperRef = useRef<HTMLDivElement | null>(null);
  const jadeRef = useRef<HTMLDivElement | null>(null);
  const ticketRef = useRef<HTMLDivElement | null>(null);
  const powerRef = useRef<HTMLButtonElement | null>(null);

  const vip = calcVipTier(save.mall.totalSimulatedRmb);
  const { totalPower } = selectFormationPower(save);

  const displayCopper = useRollingNumber(save.currencies.copper, 380);
  const displayJade = useRollingNumber(save.currencies.jade, 380);
  const displayTicket = useRollingNumber(save.currencies.summonTicket, 380);
  const displayPower = useRollingNumber(totalPower, 380);

  useEffect(() => {
    registerResourceAnchor('copper', copperRef.current);
    registerResourceAnchor('jade', jadeRef.current);
    registerResourceAnchor('ticket', ticketRef.current);
    registerResourceAnchor('artifact', powerRef.current);

    const refMap: Record<FlyRewardKind, HTMLElement | null> = {
      copper: copperRef.current,
      jade: jadeRef.current,
      ticket: ticketRef.current,
      artifact: powerRef.current,
    };
    const activeAnims = new Map<FlyRewardKind, Animation>();

    const unsub = subscribeResourcePulse((kind) => {
      const el = refMap[kind];
      if (!el || typeof el.animate !== 'function') return;

      activeAnims.get(kind)?.cancel();

      const keyframes: Keyframe[] = prefersReducedMotion()
        ? [
            { boxShadow: '0 0 0 0 rgba(216, 156, 36, 0)' },
            {
              borderColor: 'rgba(232, 184, 75, 0.95)',
              boxShadow: '0 0 0 2px rgba(216, 156, 36, 0.36)',
            },
            { boxShadow: '0 0 0 0 rgba(216, 156, 36, 0)' },
          ]
        : [
            { transform: 'scale(1)' },
            {
              transform: 'scale(1.13)',
              borderColor: 'rgba(232, 184, 75, 0.96)',
              boxShadow:
                '0 0 0 2px rgba(216, 156, 36, 0.42), 0 0 12px rgba(232, 184, 75, 0.42)',
              offset: 0.32,
            },
            { transform: 'scale(0.97)', offset: 0.68 },
            { transform: 'scale(1)' },
          ];

      const anim = el.animate(keyframes, {
        duration: 220,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      });
      activeAnims.set(kind, anim);
    });

    return () => {
      unsub();
      activeAnims.forEach((anim) => anim.cancel());
      registerResourceAnchor('copper', null);
      registerResourceAnchor('jade', null);
      registerResourceAnchor('ticket', null);
      registerResourceAnchor('artifact', null);
    };
  }, []);

  return (
    <header
      className="relative z-20 shrink-0 border-b-[1.5px] border-[#C62F24]/90 bg-[#171614] px-2.5 pb-2 text-[#FAF7F0] shadow-[0_3px_12px_rgba(23,22,20,0.2)]"
      style={{ paddingTop: 'max(8px, var(--sat))' }}
    >
      <div className="flex items-center justify-between gap-2">
        {/* 左侧朱砂方印「灵」& VIP / 战力（点击打开设置与双保险存档） */}
        <button
          ref={powerRef}
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="relative flex min-w-0 origin-center items-center gap-2 rounded-[9px] border border-transparent pr-1 text-left transition-transform duration-[120ms] will-change-transform active:translate-y-[1px] active:scale-[0.98]"
        >
          <div className="font-display flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-[#FAF7F0]/60 bg-gradient-to-b from-[#D53A2E] to-[#B7261C] text-[14px] font-bold leading-none text-[#FAF7F0] shadow-[0_2px_6px_rgba(198,47,36,0.32)]">
            灵
          </div>
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1">
              <span className="tabular-nums text-[11px] font-bold tracking-[0.04em] text-[#FAF7F0]">
                VIP {vip.level}
              </span>
              <IconGear className="h-3 w-3 text-[#D8CEBC]" />
            </div>
            <div className="tabular-nums mt-[1px] flex items-center gap-1 text-[10px] text-[#D8CEBC]">
              <IconSword className="h-2.5 w-2.5 text-[#FAF7F0]" />
              <span>{formatNumber(displayPower)}</span>
            </div>
          </div>
        </button>

        {/* 右侧柔和浅框资源签 + 朱漆「¥0」印 */}
        <div className="flex shrink-0 items-center gap-1">
          <div
            ref={copperRef}
            className="tabular-nums relative flex origin-center items-center gap-1 rounded-[7px] border border-[#F5F1E8]/22 bg-[#FAF7F0]/[0.06] px-1.5 py-[3px] text-[10px] font-medium text-[#FAF7F0] will-change-transform"
          >
            <IconCoin className="h-3 w-3 shrink-0 text-[#F1E6CC]" />
            <span>{formatNumber(displayCopper)}</span>
          </div>
          <div
            ref={jadeRef}
            className="tabular-nums relative flex origin-center items-center gap-1 rounded-[7px] border border-[#F5F1E8]/22 bg-[#FAF7F0]/[0.06] px-1.5 py-[3px] text-[10px] font-medium text-[#FAF7F0] will-change-transform"
          >
            <IconJade className="h-3 w-3 shrink-0 text-[#DCECE5]" />
            <span>{formatNumber(displayJade)}</span>
          </div>
          <div
            ref={ticketRef}
            className="tabular-nums relative flex origin-center items-center gap-1 rounded-[7px] border border-[#F5F1E8]/22 bg-[#FAF7F0]/[0.06] px-1.5 py-[3px] text-[10px] font-medium text-[#FAF7F0] will-change-transform"
          >
            <IconScroll className="h-3 w-3 shrink-0 text-[#F5E0DC]" />
            <span>{displayTicket}</span>
          </div>
          <button
            type="button"
            onClick={() => setTab('mall')}
            title="点击查看模拟氪金省钱账单"
            className="hidden min-[360px]:flex items-center gap-0.5 rounded-[7px] border border-[#FAF7F0]/55 bg-gradient-to-b from-[#D53A2E] to-[#B7261C] px-1.5 py-[3px] text-[10px] font-bold text-[#FAF7F0] shadow-[0_2px_6px_rgba(198,47,36,0.28)] transition-transform duration-[120ms] active:translate-y-[1px] active:scale-[0.97]"
          >
            <IconShield className="h-2.5 w-2.5 shrink-0" />
            <span className="tabular-nums">¥0</span>
          </button>
        </div>
      </div>
    </header>
  );
}
