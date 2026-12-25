import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SealBadge } from '@/components/common/SealBadge';
import { SpiritCardThumb } from '@/components/common/SpiritCardThumb';
import { IconSpark } from '@/components/common/WoodcutIcons';
import { FACTIONS, ROLE_META } from '@/data/factions';
import { GACHA_POOLS } from '@/data/gacha';
import { SPIRIT_MAP } from '@/data/spirits';
import type { SummonPullOutcome } from '@/engine/gacha';
import type { GachaPoolId, Rarity } from '@/types/game';
import { playSummonReveal, playTap } from '@/utils/sfx';

interface SummonResultOverlayProps {
  poolId: GachaPoolId;
  count: 1 | 10;
  results: SummonPullOutcome[];
  highestRarity: Rarity;
  againCostLabel: string;
  onClose: () => void;
  onPullAgain: () => void;
}

const RARITY_RANK: Record<Rarity, number> = {
  R: 0,
  SR: 1,
  SSR: 2,
  SP: 3,
};

const RARITY_BADGE_TONE: Record<Rarity, 'cinnabar' | 'gold' | 'jade' | 'ink'> = {
  SP: 'cinnabar',
  SSR: 'gold',
  SR: 'ink',
  R: 'ink',
};

const CARD_BACK_STYLE: Record<
  Rarity,
  { border: string; glow: string; bg: string; glyphColor: string; auraLabel?: string }
> = {
  R: {
    border: 'rgba(198, 47, 36, 0.56)',
    glow: '0 3px 10px rgba(34, 27, 19, 0.08)',
    bg: 'linear-gradient(180deg, #F6EED8 0%, #ECDCBA 100%)',
    glyphColor: 'rgba(180, 37, 27, 0.72)',
  },
  SR: {
    border: 'rgba(115, 66, 154, 0.62)',
    glow: '0 0 10px rgba(115, 66, 154, 0.24), 0 3px 10px rgba(34, 27, 19, 0.08)',
    bg: 'linear-gradient(180deg, #F6EED9 0%, #EAE0EF 100%)',
    glyphColor: '#693D8E',
  },
  SSR: {
    border: '#C78A16',
    glow: '0 0 14px rgba(216, 156, 36, 0.5), inset 0 0 12px rgba(216, 156, 36, 0.22)',
    bg: 'linear-gradient(180deg, #FCF3D4 0%, #F1DC9E 100%)',
    glyphColor: '#9E690E',
    auraLabel: '金',
  },
  SP: {
    border: '#C62F24',
    glow: '0 0 16px rgba(198, 47, 36, 0.56), inset 0 0 14px rgba(198, 47, 36, 0.26)',
    bg: 'linear-gradient(180deg, #FBECE6 0%, #F1C9BF 100%)',
    glyphColor: '#B4251B',
    auraLabel: '圣',
  },
};

const CONFETTI_COLORS = ['#C62F24', '#D89C24', '#1C634D', '#FAF7F0', '#D53A2E', '#E3B04B'];

export function SummonResultOverlay({
  poolId,
  count,
  results,
  highestRarity,
  againCostLabel,
  onClose,
  onPullAgain,
}: SummonResultOverlayProps) {
  const isTen = count === 10;
  const pool = GACHA_POOLS[poolId];
  const [flipped, setFlipped] = useState<boolean[]>(() => results.map(() => false));
  const [shakeClass, setShakeClass] = useState('');
  const [revealingAll, setRevealingAll] = useState(false);

  const flippedRef = useRef<boolean[]>(results.map(() => false));
  const timersRef = useRef<number[]>([]);
  const shakeTimerRef = useRef<number | null>(null);
  const shakeRafRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
    if (shakeRafRef.current !== null) {
      window.cancelAnimationFrame(shakeRafRef.current);
      shakeRafRef.current = null;
    }
  }, []);

  const triggerShake = useCallback((cls: 'screen-shake-sm' | 'screen-shake-lg') => {
    setShakeClass('');
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
    if (shakeRafRef.current !== null) {
      window.cancelAnimationFrame(shakeRafRef.current);
    }
    shakeRafRef.current = window.requestAnimationFrame(() => {
      shakeRafRef.current = null;
      setShakeClass(cls);
      shakeTimerRef.current = window.setTimeout(() => {
        setShakeClass('');
        shakeTimerRef.current = null;
      }, cls === 'screen-shake-lg' ? 440 : 300);
    });
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  const flipSingle = useCallback(
    (index: number, silentSfx = false) => {
      if (flippedRef.current[index]) return;
      flippedRef.current[index] = true;
      setFlipped((prev) => {
        if (prev[index]) return prev;
        const next = [...prev];
        next[index] = true;
        return next;
      });

      const item = results[index];
      if (!item) return;

      if (item.rarity === 'SP') {
        triggerShake('screen-shake-lg');
        if (!silentSfx) playSummonReveal('SP');
      } else if (item.rarity === 'SSR') {
        triggerShake('screen-shake-sm');
        if (!silentSfx) playSummonReveal('SSR');
      } else if (!silentSfx) {
        if (item.rarity === 'SR') playSummonReveal('SR');
        else playTap();
      }
    },
    [results, triggerShake],
  );

  // 单抽：180ms 后自动翻开
  useEffect(() => {
    if (isTen) return;
    const tid = window.setTimeout(() => {
      flipSingle(0, false);
    }, 180);
    timersRef.current.push(tid);
    return () => {
      window.clearTimeout(tid);
    };
  }, [flipSingle, isTen]);

  const allFlipped = flipped.every(Boolean);

  const handleFlipAll = useCallback(() => {
    const remaining = results
      .map((item, idx) => ({ item, idx }))
      .filter(({ idx }) => !flippedRef.current[idx]);
    if (remaining.length === 0) return;

    setRevealingAll(true);
    let highestPending: Rarity = 'R';
    for (const entry of remaining) {
      if (RARITY_RANK[entry.item.rarity] > RARITY_RANK[highestPending]) {
        highestPending = entry.item.rarity;
      }
    }

    // 柔和起音提示，随后在最高稀有度翻开时触发主音效
    let playedHighlight = false;
    remaining.forEach(({ item, idx }, order) => {
      const tid = window.setTimeout(() => {
        const shouldPlayHighlight =
          !playedHighlight && item.rarity === highestPending && (item.rarity === 'SSR' || item.rarity === 'SP');
        if (shouldPlayHighlight) {
          playedHighlight = true;
          flipSingle(idx, false);
        } else if (item.rarity === 'SR' && highestPending === 'SR' && !playedHighlight) {
          playedHighlight = true;
          flipSingle(idx, false);
        } else {
          flipSingle(idx, true);
          if (item.rarity === 'R' && order % 2 === 0) playTap();
        }
        if (order === remaining.length - 1) {
          setRevealingAll(false);
        }
      }, order * 70);
      timersRef.current.push(tid);
    });
  }, [flipSingle, results]);

  const summary = useMemo(() => {
    let newCount = 0;
    let totalShards = 0;
    let spCount = 0;
    let ssrCount = 0;
    for (const item of results) {
      if (item.isNew) newCount += 1;
      totalShards += item.shardsGained;
      if (item.rarity === 'SP') spCount += 1;
      if (item.rarity === 'SSR') ssrCount += 1;
    }
    return { newCount, totalShards, spCount, ssrCount };
  }, [results]);

  const showConfetti =
    allFlipped && (highestRarity === 'SSR' || highestRarity === 'SP');

  const confettiPieces = useMemo(() => {
    return Array.from({ length: 24 }, (_, idx) => {
      const leftPct = 4 + ((idx * 37) % 92);
      const driftX = ((idx % 2 === 0 ? 1 : -1) * (12 + ((idx * 13) % 34)));
      const spin = (idx % 2 === 0 ? 1 : -1) * (280 + ((idx * 47) % 320));
      const dur = 1.45 + ((idx * 17) % 90) / 100;
      const delay = ((idx * 29) % 45) / 100;
      const width = idx % 3 === 0 ? 8 : 6;
      const height = idx % 3 === 0 ? 12 : 9;
      return {
        id: idx,
        leftPct,
        driftX,
        spin,
        dur,
        delay,
        width,
        height,
        color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
      };
    });
  }, []);

  const singleItem = results[0];
  const singleSpirit = singleItem ? SPIRIT_MAP[singleItem.spiritId] : null;

  const overlayContent = (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center p-2.5"
      style={{ backgroundColor: 'rgba(23, 22, 20, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-label="召唤启阵结果"
    >
      <div
        className={`relative flex h-full w-full flex-col overflow-hidden rounded-[14px] border-[1.5px] border-[#171614]/55 bg-[#F5F1E8] px-3 py-3.5 ${shakeClass}`}
        style={{
          backgroundImage:
            'radial-gradient(ellipse 84% 72% at 50% 42%, #FAF7F0 0%, #F5F1E8 64%, #E8DEC9 100%)',
          boxShadow: '0 22px 52px rgba(23, 22, 20, 0.42)',
        }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[5px] rounded-[10px] border border-[#171614]/14"
        />

        {/* SSR / SP 纸片撒花 */}
        {showConfetti ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
          >
            {confettiPieces.map((piece) => (
              <span
                key={piece.id}
                className="confetti-piece absolute top-0 rounded-[2px]"
                style={
                  {
                    left: `${piece.leftPct}%`,
                    width: `${piece.width}px`,
                    height: `${piece.height}px`,
                    backgroundColor: piece.color,
                    animationDelay: `${piece.delay}s`,
                    '--drift-x': `${piece.driftX}px`,
                    '--spin': `${piece.spin}deg`,
                    '--dur': `${piece.dur}s`,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
        ) : null}

        {/* 顶部标题 */}
        <header className="relative z-10 shrink-0 text-center pt-0.5">
          <div className="flex items-center justify-center gap-1.5">
            <IconSpark className="h-3.5 w-3.5 text-[#B4251B]" />
            <h2 className="font-display text-[18px] font-bold tracking-[0.08em] text-[#171614]">
              {isTen ? '十连启阵 · 灵符揭晓' : '祈灵揭晓'}
            </h2>
            <IconSpark className="h-3.5 w-3.5 text-[#B4251B]" />
          </div>
          <p className="mt-0.5 text-[11px] text-[#4B453C]">
            {pool.name}
            {!allFlipped ? ' · 轻点符牌逐一翻开' : ''}
          </p>
        </header>

        {/* 中央翻牌展示舞台 */}
        <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center py-2">
          {!isTen && singleItem && singleSpirit ? (
            /* 单抽大号 3D 翻牌 */
            <div className="flex flex-col items-center">
              <button
                type="button"
                onClick={() => flipSingle(0, false)}
                className="card-flip-3d h-[306px] w-[204px] rounded-[14px] text-left focus-visible:outline-[#C62F24]"
                aria-label={flipped[0] ? singleSpirit.name : '点击翻开灵符'}
              >
                <div
                  className="card-flip-inner"
                  data-flipped={flipped[0] ? 'true' : 'false'}
                >
                  {/* 牌背 */}
                  <div
                    className="card-face-back flex flex-col items-center justify-between rounded-[14px] border-[2px] p-4"
                    style={{
                      background: CARD_BACK_STYLE[singleItem.rarity].bg,
                      borderColor: CARD_BACK_STYLE[singleItem.rarity].border,
                      boxShadow: CARD_BACK_STYLE[singleItem.rarity].glow,
                    }}
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-[8px] rounded-[9px] border"
                      style={{ borderColor: CARD_BACK_STYLE[singleItem.rarity].border }}
                    />
                    <span className="font-display text-[12px] font-bold tracking-[0.24em] text-[#B4251B]/70">
                      山海灵符
                    </span>
                    <div className="relative flex flex-col items-center justify-center">
                      <svg
                        viewBox="0 0 120 120"
                        className="h-[112px] w-[112px]"
                        fill="none"
                        aria-hidden="true"
                      >
                        <circle
                          cx="60"
                          cy="60"
                          r="48"
                          stroke={CARD_BACK_STYLE[singleItem.rarity].glyphColor}
                          strokeWidth="1.2"
                          strokeOpacity="0.45"
                        />
                        <circle
                          cx="60"
                          cy="60"
                          r="38"
                          stroke={CARD_BACK_STYLE[singleItem.rarity].glyphColor}
                          strokeWidth="1"
                          strokeDasharray="4 4"
                          strokeOpacity="0.5"
                        />
                      </svg>
                      <span
                        className="font-display absolute text-[44px] font-bold leading-none"
                        style={{ color: CARD_BACK_STYLE[singleItem.rarity].glyphColor }}
                      >
                        符
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold tracking-[0.1em] text-[#4B453C]">
                      轻点启封
                    </span>
                  </div>

                  {/* 牌面 */}
                  <div
                    className="card-face-front flex flex-col items-center justify-between rounded-[14px] border-[1.5px] bg-[#FAF7F0] px-3 py-3"
                    style={{
                      borderColor: CARD_BACK_STYLE[singleItem.rarity].border,
                      boxShadow:
                        singleItem.rarity === 'SP' || singleItem.rarity === 'SSR'
                          ? CARD_BACK_STYLE[singleItem.rarity].glow
                          : '0 8px 24px rgba(34, 27, 19, 0.12)',
                    }}
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <SealBadge tone={RARITY_BADGE_TONE[singleItem.rarity]}>
                        {singleItem.rarity}
                      </SealBadge>
                      {singleItem.isNew ? (
                        <SealBadge tone="cinnabar">新收录</SealBadge>
                      ) : (
                        <SealBadge tone="jade">
                          <span className="tabular-nums">+{singleItem.shardsGained} 碎片</span>
                        </SealBadge>
                      )}
                    </div>

                    <div className="my-1.5 flex items-center justify-center">
                      <SpiritCardThumb spirit={singleSpirit} owned size="lg" />
                    </div>

                    <div className="w-full text-center">
                      <div className="text-[11px] font-semibold text-[#171614]">
                        {FACTIONS[singleSpirit.faction].name} · {ROLE_META[singleSpirit.role].label}
                      </div>
                      <div className="mt-0.5 truncate text-[10px] text-[#4B453C]">
                        {singleSpirit.archetypeTag}
                      </div>
                    </div>
                  </div>
                </div>
              </button>
            </div>
          ) : (
            /* 十连：2 行 × 5 列 同屏免滚动展示全部 10 枚符牌 */
            <div className="grid w-full grid-cols-5 gap-1.5">
              {results.map((item, idx) => {
                const spirit = SPIRIT_MAP[item.spiritId];
                if (!spirit) return null;
                const back = CARD_BACK_STYLE[item.rarity];
                const isFlipped = flipped[idx];
                const isHigh = item.rarity === 'SSR' || item.rarity === 'SP';

                return (
                  <button
                    key={`${item.spiritId}-${item.pullIndex}`}
                    type="button"
                    onClick={() => flipSingle(idx, false)}
                    className="card-flip-3d h-[126px] w-full rounded-[10px] text-left focus-visible:outline-[#C62F24]"
                    aria-label={
                      isFlipped
                        ? `${spirit.name} ${item.rarity}`
                        : `第 ${idx + 1} 枚灵符，点击翻开`
                    }
                  >
                    <div
                      className="card-flip-inner"
                      data-flipped={isFlipped ? 'true' : 'false'}
                    >
                      {/* 牌背 */}
                      <div
                        className="card-face-back flex flex-col items-center justify-between rounded-[10px] border-[1.5px] px-1 py-2"
                        style={{
                          background: back.bg,
                          borderColor: back.border,
                          boxShadow: back.glow,
                        }}
                      >
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-[3px] rounded-[7px] border"
                          style={{ borderColor: `${back.border}` }}
                        />
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{
                            backgroundColor: isHigh ? back.border : 'rgba(180,37,27,0.45)',
                          }}
                        />
                        <div className="relative flex items-center justify-center">
                          <svg
                            viewBox="0 0 48 48"
                            className="h-[34px] w-[34px]"
                            fill="none"
                            aria-hidden="true"
                          >
                            <circle
                              cx="24"
                              cy="24"
                              r="19"
                              stroke={back.glyphColor}
                              strokeWidth="1"
                              strokeOpacity="0.45"
                            />
                            <path
                              d="M24 7 L41 24 L24 41 L7 24 Z"
                              stroke={back.glyphColor}
                              strokeWidth="0.9"
                              strokeOpacity="0.42"
                            />
                          </svg>
                          <span
                            className="font-display absolute text-[15px] font-bold leading-none"
                            style={{ color: back.glyphColor }}
                          >
                            {back.auraLabel ?? '符'}
                          </span>
                        </div>
                        <span className="text-[8px] font-bold tracking-[0.06em] text-[#4B453C]/80">
                          {isHigh ? (item.rarity === 'SP' ? '太古' : '金印') : '启封'}
                        </span>
                      </div>

                      {/* 牌面 */}
                      <div
                        className="card-face-front flex flex-col justify-between overflow-hidden rounded-[10px] border bg-[#FAF7F0] p-[3px]"
                        style={{
                          borderColor: back.border,
                          boxShadow: isHigh
                            ? back.glow
                            : '0 2px 7px rgba(34, 27, 19, 0.08)',
                        }}
                      >
                        <SpiritCardThumb spirit={spirit} owned size="sm" />
                        <div className="flex flex-1 flex-col items-center justify-center gap-0.5 px-0.5 py-0.5 text-center">
                          <span
                            className={`inline-flex items-center justify-center rounded-[4px] px-1 py-[1px] text-[8.5px] font-bold leading-none whitespace-nowrap ${
                              item.isNew
                                ? 'bg-[#C62F24] text-[#FAF7F0]'
                                : 'bg-[#EDE6D8] text-[#4B453C]'
                            }`}
                          >
                            {item.isNew ? '新收录' : `+${item.shardsGained}片`}
                          </span>
                          <span className="text-[8.5px] leading-none text-[#6A6256] whitespace-nowrap">
                            {FACTIONS[spirit.faction].shortName}·{ROLE_META[spirit.role].short}
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 统计摘要与底部操作 */}
        <footer className="relative z-10 shrink-0 space-y-2.5 pb-0.5">
          {/* 简洁统计条 */}
          <div
            className={`flex min-h-[34px] flex-wrap items-center justify-center gap-x-2.5 gap-y-1 rounded-[9px] border px-2.5 py-1.5 text-[11px] transition-opacity duration-200 ${
              allFlipped
                ? 'border-[#171614]/14 bg-[#EDE6D8]/75 opacity-100'
                : 'border-[#171614]/10 bg-[#EDE6D8]/40 opacity-85'
            }`}
          >
            {allFlipped ? (
              <>
                <span className="font-medium text-[#171614]">
                  新收录 <strong className="tabular-nums text-[#B4251B]">{summary.newCount}</strong> 尊
                </span>
                <span aria-hidden="true" className="text-[#171614]/25">
                  |
                </span>
                <span className="font-medium text-[#171614]">
                  获得 <strong className="tabular-nums text-[#1C634D]">{summary.totalShards}</strong> 片碎片
                </span>
                {summary.spCount > 0 ? (
                  <SealBadge tone="cinnabar">SP ×{summary.spCount}</SealBadge>
                ) : null}
                {summary.ssrCount > 0 ? (
                  <SealBadge tone="gold">SSR ×{summary.ssrCount}</SealBadge>
                ) : null}
              </>
            ) : (
              <span className="text-[#4B453C]">
                已揭晓 <strong className="tabular-nums text-[#171614]">{flipped.filter(Boolean).length}</strong> / {count} 枚灵符
              </span>
            )}
          </div>

          {!allFlipped && isTen ? (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="btn-chop-paper py-2.5 text-[13px]"
              >
                收归灵册
              </button>
              <button
                type="button"
                disabled={revealingAll}
                onClick={handleFlipAll}
                className="btn-chop-cinnabar py-2.5 text-[13px]"
              >
                {revealingAll ? '揭晓中…' : '一键全翻'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="btn-chop-paper py-2.5 text-[13px]"
              >
                收归灵册
              </button>
              <button
                type="button"
                onClick={onPullAgain}
                className="btn-chop-cinnabar flex flex-col items-center justify-center py-1.5 leading-tight"
              >
                <span className="text-[13px] font-bold">
                  {isTen ? '再来十连' : '再抽一次'}
                </span>
                <span className="tabular-nums text-[9.5px] font-medium text-[#FAF7F0]/88">
                  {againCostLabel}
                </span>
              </button>
            </div>
          )}
        </footer>
      </div>
    </div>
  );

  const portalTarget =
    typeof document !== 'undefined'
      ? (document.querySelector('.phone-frame') as HTMLElement | null)
      : null;

  return portalTarget ? createPortal(overlayContent, portalTarget) : overlayContent;
}
