import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SealBadge } from '@/components/common/SealBadge';
import { IconSpark } from '@/components/common/WoodcutIcons';
import { FACTIONS, ROLE_META } from '@/data/factions';
import { GACHA_POOLS } from '@/data/gacha';
import { SPIRIT_MAP } from '@/data/spirits';
import type { SummonPullOutcome } from '@/engine/gacha';
import '@/styles/gacha-v2.css';
import type { Faction, GachaPoolId, Rarity, SpiritDef } from '@/types/game';
import { playCardFlip, playSummonBurst, playTap } from '@/utils/sfx';

interface SummonResultOverlayProps {
  poolId: GachaPoolId;
  count: 1 | 10;
  results: SummonPullOutcome[];
  highestRarity: Rarity;
  againCostLabel: string;
  onClose: () => void;
  onPullAgain: () => void;
}

type FakeoutStage = 'decoy' | 'crack';
type ViewMode = 'pages' | 'overview';
type AtmosphereKind = 'ssr' | 'sp' | null;

const RARITY_RANK: Record<Rarity, number> = {
  R: 0,
  SR: 1,
  SSR: 2,
  SP: 3,
};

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
    const angle = (idx / count) * Math.PI * 2 + ((idx % 3) - 1) * 0.16;
    const dist = 124 + ((idx * 53) % 192);
    return {
      id: idx,
      sx: Math.round(Math.cos(angle) * dist),
      sy: Math.round(Math.sin(angle) * dist * 1.18),
      sr: (idx % 2 === 0 ? 1 : -1) * (150 + ((idx * 67) % 280)),
      w: 11 + ((idx * 7) % 17),
      h: 17 + ((idx * 11) % 25),
      delay: ((idx * 13) % 90) / 1000,
      dur: 0.78 + ((idx * 17) % 34) / 100,
      clip: SHARD_POLYGONS[idx % SHARD_POLYGONS.length],
    };
  });
}

/* 第一套抽卡品质色阶统一配置 */
const RARITY_V2: Record<
  Rarity,
  {
    border: string;
    soft: string;
    badgeBg: string;
    badgeFg: string;
    badgeBorder: string;
    glow: string;
    labelText: string;
    backBreathe: string;
  }
> = {
  R: {
    border: 'rgba(77, 130, 184, 0.52)',
    soft: 'rgba(77, 130, 184, 0.16)',
    badgeBg: '#E4ECF2',
    badgeFg: '#284B6E',
    badgeBorder: 'rgba(40, 75, 110, 0.36)',
    glow: '0 4px 14px rgba(40, 75, 110, 0.14)',
    labelText: '苍蓝',
    backBreathe: '',
  },
  SR: {
    border: 'rgba(63, 184, 150, 0.68)',
    soft: 'rgba(63, 184, 150, 0.2)',
    badgeBg: '#DCECE5',
    badgeFg: '#1C634D',
    badgeBorder: 'rgba(28, 99, 77, 0.42)',
    glow: '0 5px 16px rgba(28, 99, 77, 0.18)',
    labelText: '翠青',
    backBreathe: 'gacha-back-breathe-sr',
  },
  SSR: {
    border: '#A855F7',
    soft: 'rgba(168, 85, 247, 0.28)',
    badgeBg: '#F3E8FF',
    badgeFg: '#6E2EA8',
    badgeBorder: 'rgba(110, 46, 168, 0.48)',
    glow: '0 8px 24px rgba(110, 46, 168, 0.32)',
    labelText: '紫霞',
    backBreathe: 'gacha-back-breathe-ssr',
  },
  SP: {
    border: '#D89C24',
    soft: 'rgba(255, 244, 184, 0.4)',
    badgeBg: '#C62F24',
    badgeFg: '#FFF4B8',
    badgeBorder: 'rgba(216, 156, 36, 0.85)',
    glow: '0 10px 28px rgba(216, 156, 36, 0.42)',
    labelText: '太古',
    backBreathe: 'gacha-back-breathe-sp',
  },
};

const FACTION_PRINT_TONES: Record<Faction, { ink: string; wash: string }> = {
  chiyao: { ink: '#B8291E', wash: '#F4E1DE' },
  cangqing: { ink: '#1C634D', wash: '#DFEDE7' },
  xuanming: { ink: '#1B4163', wash: '#E0E9F1' },
  shuangjin: { ink: '#7D5710', wash: '#F2E8D2' },
};

/* 确定性约 40% Fake-out 破封反转判定 */
function isFakeoutCard(item: SummonPullOutcome, idx: number): boolean {
  if (item.rarity !== 'SSR' && item.rarity !== 'SP') return false;
  let hash = idx * 17 + item.pullIndex * 31;
  for (let i = 0; i < item.spiritId.length; i++) {
    hash = (hash * 33 + item.spiritId.charCodeAt(i)) % 1009;
  }
  return hash % 10 < 4;
}

/* 十连分页切片：第 1 页 4 张 (2×2)、第 2 页 4 张 (2×2)、第 3 页 2 张 (1×2) */
const PAGE_RANGES: Array<[number, number]> = [
  [0, 4],
  [4, 8],
  [8, 10],
];

interface LuxuryPortraitProps {
  spirit: SpiritDef;
  size: 'big' | 'mini' | 'showcase';
}

function LuxuryPortrait({ spirit, size }: LuxuryPortraitProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const factionTone = FACTION_PRINT_TONES[spirit.faction];

  if (imgFailed) {
    return (
      <div
        className="flex h-full w-full items-center justify-center"
        style={{ backgroundColor: factionTone.wash }}
      >
        <span
          className={`font-display font-bold leading-none select-none ${
            size === 'mini' ? 'text-[22px]' : size === 'showcase' ? 'text-[76px]' : 'text-[48px]'
          }`}
          style={{ color: '#171614' }}
        >
          {spirit.glyph}
        </span>
      </div>
    );
  }

  return (
    <img
      src={spirit.portraitPath}
      alt={spirit.name}
      loading="eager"
      onError={() => setImgFailed(true)}
      className="h-full w-full object-cover object-top"
      draggable={false}
    />
  );
}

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
  const [settledFlipped, setSettledFlipped] = useState<boolean[]>(() => results.map(() => false));
  const [fakeoutMap, setFakeoutMap] = useState<Record<number, FakeoutStage>>({});
  const [pageIdx, setPageIdx] = useState(0);
  const [pageDir, setPageDir] = useState<'next' | 'prev'>('next');
  const [viewMode, setViewMode] = useState<ViewMode>('pages');
  const [shakeClass, setShakeClass] = useState('');
  const [revealingAll, setRevealingAll] = useState(false);
  const [spDarkHold, setSpDarkHold] = useState(false);
  const [hasPending, setHasPending] = useState(false);
  const [atmosphere, setAtmosphere] = useState<AtmosphereKind>(null);
  const [atmosphereKey, setAtmosphereKey] = useState(0);
  const [showcaseItem, setShowcaseItem] = useState<SummonPullOutcome | null>(null);
  const [showcaseKey, setShowcaseKey] = useState(0);

  // 静默预加载两张电影级裂屏贴图，保证撞击与 Fake-out 第 1 帧无延迟显现
  useEffect(() => {
    if (typeof Image === 'undefined') return;
    for (const src of [SP_SHATTER_SRC, SSR_SHATTER_SRC]) {
      const preload = new Image();
      preload.decoding = 'async';
      preload.src = src;
    }
  }, []);

  const flippedRef = useRef<boolean[]>(results.map(() => false));
  const pendingRef = useRef<Set<number>>(new Set());
  const timersRef = useRef<number[]>([]);
  const atmosphereTimerRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);
  const shakeRafRef = useRef<number | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number; active: boolean } | null>(null);

  const addPending = useCallback((idx: number) => {
    pendingRef.current.add(idx);
    setHasPending(true);
  }, []);

  const deletePending = useCallback((idx: number) => {
    pendingRef.current.delete(idx);
    setHasPending(pendingRef.current.size > 0);
  }, []);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
    if (atmosphereTimerRef.current !== null) {
      window.clearTimeout(atmosphereTimerRef.current);
      atmosphereTimerRef.current = null;
    }
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
    if (shakeRafRef.current !== null) {
      window.cancelAnimationFrame(shakeRafRef.current);
      shakeRafRef.current = null;
    }
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((item) => item !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  }, []);

  const triggerShake = useCallback((cls: 'gacha-shake-ssr' | 'gacha-shake-sp') => {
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
      }, cls === 'gacha-shake-sp' ? 580 : 380);
    });
  }, []);

  const launchAtmosphere = useCallback((kind: 'ssr' | 'sp', durationMs = 2600) => {
    if (atmosphereTimerRef.current !== null) {
      window.clearTimeout(atmosphereTimerRef.current);
      atmosphereTimerRef.current = null;
    }
    setAtmosphere(kind);
    setAtmosphereKey((k) => k + 1);
    atmosphereTimerRef.current = window.setTimeout(() => {
      atmosphereTimerRef.current = null;
      setAtmosphere((curr) => (curr === kind ? null : curr));
    }, durationMs);
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  const revealCardNow = useCallback(
    (
      index: number,
      opts: { silentSfx?: boolean; openShowcase?: boolean; skipAtmosphere?: boolean } = {},
    ) => {
      const item = results[index];
      if (!item) return;

      flippedRef.current[index] = true;
      deletePending(index);
      setFlipped((prev) => {
        if (prev[index]) return prev;
        const next = [...prev];
        next[index] = true;
        return next;
      });
      // 翻牌动画 400ms 结束后彻底卸载背面 DOM，形成 iOS Safari 三重防透背保险
      schedule(() => {
        setSettledFlipped((prev) => {
          if (prev[index]) return prev;
          const next = [...prev];
          next[index] = true;
          return next;
        });
      }, 440);
      setFakeoutMap((prev) => {
        if (!(index in prev)) return prev;
        const copy = { ...prev };
        delete copy[index];
        return copy;
      });

      if (item.rarity === 'SP') {
        if (!opts.skipAtmosphere) {
          triggerShake('gacha-shake-sp');
          launchAtmosphere('sp', 3200);
        }
        if (!opts.silentSfx) playCardFlip('SP', false);
        if (opts.openShowcase) {
          schedule(() => {
            setShowcaseKey((k) => k + 1);
            setShowcaseItem(item);
          }, 420);
        }
      } else if (item.rarity === 'SSR') {
        if (!opts.skipAtmosphere) {
          triggerShake('gacha-shake-ssr');
          launchAtmosphere('ssr', 2800);
        }
        if (!opts.silentSfx) playCardFlip('SSR', false);
        if (opts.openShowcase) {
          schedule(() => {
            setShowcaseKey((k) => k + 1);
            setShowcaseItem(item);
          }, 400);
        }
      } else if (!opts.silentSfx) {
        playCardFlip(item.rarity, false);
      }
    },
    [deletePending, launchAtmosphere, results, schedule, triggerShake],
  );

  /* 单张交互翻牌（含 40% Fake-out 破封反转 与 SP 0.22s 暗场屏息） */
  const handleFlipCard = useCallback(
    (index: number) => {
      if (
        flippedRef.current[index] ||
        pendingRef.current.has(index) ||
        revealingAll ||
        spDarkHold
      ) {
        return;
      }
      const item = results[index];
      if (!item) return;

      const doFakeout = isFakeoutCard(item, index);
      if (doFakeout) {
        addPending(index);
        setFakeoutMap((prev) => ({ ...prev, [index]: 'decoy' }));
        playCardFlip(item.rarity, true);

        // 240ms 闪现蓝/翠青假象 → 裂开紫雷或刺目金缝！
        schedule(() => {
          setFakeoutMap((prev) => ({ ...prev, [index]: 'crack' }));
          if (item.rarity === 'SP') {
            triggerShake('gacha-shake-sp');
            // 先让玩家看清牌面金缝裂开 180ms，再进 0.22s 暗场屏息 + 满屏金光编钟爆发
            schedule(() => {
              playSummonBurst('SP');
              setSpDarkHold(true);
              schedule(() => {
                setSpDarkHold(false);
                revealCardNow(index, { silentSfx: true, openShowcase: true });
              }, 220);
            }, 180);
          } else {
            triggerShake('gacha-shake-ssr');
            playSummonBurst('SSR');
            schedule(() => {
              revealCardNow(index, { silentSfx: true, openShowcase: true });
            }, 220);
          }
        }, 240);
        return;
      }

      if (item.rarity === 'SP') {
        addPending(index);
        playSummonBurst('SP');
        setSpDarkHold(true);
        schedule(() => {
          setSpDarkHold(false);
          revealCardNow(index, { silentSfx: true, openShowcase: true });
        }, 220);
        return;
      }

      if (item.rarity === 'SSR') {
        playSummonBurst('SSR');
        revealCardNow(index, { silentSfx: true, openShowcase: true });
        return;
      }

      revealCardNow(index, { silentSfx: false, openShowcase: false });
    },
    [addPending, revealCardNow, revealingAll, results, schedule, spDarkHold, triggerShake],
  );

  // 单抽：220ms 后自动翻开（保留 fake-out / 降临特写完整体验）
  useEffect(() => {
    if (isTen) return;
    schedule(() => {
      handleFlipCard(0);
    }, 220);
  }, [handleFlipCard, isTen, schedule]);

  // 键盘 Escape 关闭特写或收归灵册
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showcaseItem) {
        setShowcaseItem(null);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, showcaseItem]);

  const allFlipped = flipped.every(Boolean);
  const flippedCount = flipped.filter(Boolean).length;

  const goToPage = useCallback(
    (nextPage: number) => {
      const clamped = Math.max(0, Math.min(PAGE_RANGES.length - 1, nextPage));
      if (clamped === pageIdx) return;
      playTap();
      setPageDir(clamped > pageIdx ? 'next' : 'prev');
      setPageIdx(clamped);
    },
    [pageIdx],
  );

  // 翻开当前页所有未翻牌；若当前页已全翻则自动跳去下一个含未翻牌的页
  const handleFlipPage = useCallback(() => {
    if (revealingAll || pendingRef.current.size > 0) return;
    const [start, end] = PAGE_RANGES[pageIdx];
    const unflippedOnPage: number[] = [];
    for (let i = start; i < end; i++) {
      if (!flippedRef.current[i] && !pendingRef.current.has(i)) {
        unflippedOnPage.push(i);
      }
    }

    if (unflippedOnPage.length === 0) {
      const nextUnflippedPage = PAGE_RANGES.findIndex(([s, e]) => {
        for (let i = s; i < e; i++) {
          if (!flippedRef.current[i]) return true;
        }
        return false;
      });
      if (nextUnflippedPage !== -1) {
        goToPage(nextUnflippedPage);
      }
      return;
    }

    setRevealingAll(true);
    let pageHighest: Rarity = 'R';
    for (const idx of unflippedOnPage) {
      if (RARITY_RANK[results[idx].rarity] > RARITY_RANK[pageHighest]) {
        pageHighest = results[idx].rarity;
      }
    }

    let highlightPlayed = false;
    unflippedOnPage.forEach((idx, order) => {
      schedule(() => {
        const item = results[idx];
        const isFirstTop =
          !highlightPlayed &&
          item.rarity === pageHighest &&
          (item.rarity === 'SSR' || item.rarity === 'SP');
        if (isFirstTop) {
          highlightPlayed = true;
          playSummonBurst(item.rarity);
          revealCardNow(idx, {
            silentSfx: true,
            openShowcase: true,
            skipAtmosphere: false,
          });
        } else {
          revealCardNow(idx, {
            silentSfx: order > 0 && item.rarity === 'R',
            openShowcase: false,
            skipAtmosphere: item.rarity === 'SSR' || item.rarity === 'SP',
          });
        }
        if (order === unflippedOnPage.length - 1) {
          setRevealingAll(false);
        }
      }, order * 110);
    });
  }, [goToPage, pageIdx, revealCardNow, revealingAll, results, schedule]);

  // 一键全翻：快速瀑布流揭晓 + 若含 SP / SSR 触发满屏金光或满屏飘紫盛典 + 自动展开十连欧气总览
  const handleFlipAll = useCallback(() => {
    const remaining = results
      .map((item, idx) => ({ item, idx }))
      .filter(({ idx }) => !flippedRef.current[idx] && !pendingRef.current.has(idx));
    if (remaining.length === 0 || revealingAll || pendingRef.current.size > 0) return;

    setRevealingAll(true);
    let batchTop: Rarity = 'R';
    for (const entry of remaining) {
      if (RARITY_RANK[entry.item.rarity] > RARITY_RANK[batchTop]) {
        batchTop = entry.item.rarity;
      }
    }

    remaining.forEach(({ idx, item }, order) => {
      schedule(() => {
        revealCardNow(idx, {
          silentSfx: order % 2 === 1 && item.rarity === 'R',
          openShowcase: false,
          skipAtmosphere: true,
        });

        if (order === remaining.length - 1) {
          if (batchTop === 'SP') {
            playSummonBurst('SP');
            setSpDarkHold(true);
            schedule(() => {
              setSpDarkHold(false);
              triggerShake('gacha-shake-sp');
              launchAtmosphere('sp', 3200);
              setRevealingAll(false);
              setViewMode('overview');
            }, 220);
          } else if (batchTop === 'SSR') {
            playSummonBurst('SSR');
            triggerShake('gacha-shake-ssr');
            launchAtmosphere('ssr', 2800);
            schedule(() => {
              setRevealingAll(false);
              setViewMode('overview');
            }, 260);
          } else {
            if (batchTop === 'SR') playSummonBurst('SR');
            schedule(() => {
              setRevealingAll(false);
              setViewMode('overview');
            }, 260);
          }
        }
      }, order * 62);
    });
  }, [launchAtmosphere, revealCardNow, revealingAll, results, schedule, triggerShake]);

  // 统计与欧气评级印章
  const summary = useMemo(() => {
    let newCount = 0;
    let totalShards = 0;
    let spCount = 0;
    let ssrCount = 0;
    let srCount = 0;
    for (const item of results) {
      if (item.isNew) newCount += 1;
      totalShards += item.shardsGained;
      if (item.rarity === 'SP') spCount += 1;
      if (item.rarity === 'SSR') ssrCount += 1;
      if (item.rarity === 'SR') srCount += 1;
    }

    let rating = {
      title: '积攒福缘',
      sub: '蓄势待发 · 下回必欧',
      bg: '#E4ECF2',
      fg: '#284B6E',
      border: '#284B6E',
    };
    if (spCount > 0) {
      rating = {
        title: '太古欧皇',
        sub: `恭迎太古神临 · SP ×${spCount}`,
        bg: '#C62F24',
        fg: '#FFF4B8',
        border: '#D89C24',
      };
    } else if (ssrCount >= 2) {
      rating = {
        title: '紫气盈门',
        sub: `双黄多紫 · SSR ×${ssrCount}`,
        bg: '#6E2EA8',
        fg: '#F3E8FF',
        border: '#A855F7',
      };
    } else if (ssrCount === 1 || srCount >= 3) {
      rating = {
        title: '瑞兽齐聚',
        sub: ssrCount === 1 ? '紫霞入册 · 鸿运当头' : `碧玉满堂 · SR ×${srCount}`,
        bg: '#1C634D',
        fg: '#ECFDF5',
        border: '#3FB896',
      };
    }

    return { newCount, totalShards, spCount, ssrCount, srCount, rating };
  }, [results]);

  // 粒子数据（SSR 紫霞花瓣 36 枚 / SP 金箔撒花 44 枚）
  const purplePetals = useMemo(
    () =>
      Array.from({ length: 36 }, (_, idx) => ({
        id: idx,
        leftPct: 2 + ((idx * 31) % 96),
        driftX: (idx % 2 === 0 ? 1 : -1) * (20 + ((idx * 17) % 48)),
        spin: (idx % 2 === 0 ? 1 : -1) * (260 + ((idx * 43) % 360)),
        dur: 2.1 + ((idx * 19) % 105) / 100,
        delay: ((idx * 13) % 48) / 100,
        w: idx % 3 === 0 ? 12 : idx % 2 === 0 ? 9 : 6,
        h: idx % 3 === 0 ? 8 : idx % 2 === 0 ? 6 : 10,
        color:
          idx % 4 === 0
            ? '#E9D5FF'
            : idx % 3 === 0
              ? '#C084FC'
              : idx % 2 === 0
                ? '#A855F7'
                : '#6E2EA8',
      })),
    [],
  );

  const goldLeaves = useMemo(
    () =>
      Array.from({ length: 44 }, (_, idx) => ({
        id: idx,
        leftPct: 1 + ((idx * 27) % 98),
        driftX: (idx % 2 === 0 ? 1 : -1) * (24 + ((idx * 23) % 58)),
        spin: (idx % 2 === 0 ? 1 : -1) * (320 + ((idx * 59) % 400)),
        dur: 2.15 + ((idx * 17) % 115) / 100,
        delay: ((idx * 11) % 42) / 100,
        w: idx % 4 === 0 ? 11 : idx % 2 === 0 ? 8 : 5,
        h: idx % 4 === 0 ? 15 : idx % 2 === 0 ? 11 : 8,
        color:
          idx % 4 === 0
            ? '#FFF4B8'
            : idx % 3 === 0
              ? '#D89C24'
              : idx % 5 === 0
                ? '#C62F24'
                : '#F5C451',
      })),
    [],
  );

  const spGlassShards = useMemo(() => buildGlassShards(20), []);
  const ssrGlassShards = useMemo(() => buildGlassShards(16), []);

  // 左右手指滑动翻页处理
  const handleSwipeStart = (e: React.PointerEvent<HTMLDivElement>) => {
    swipeStartRef.current = { x: e.clientX, y: e.clientY, active: true };
  };

  const handleSwipeEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || !start.active || !isTen || viewMode !== 'pages') return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) {
        goToPage(pageIdx + 1);
      } else {
        goToPage(pageIdx - 1);
      }
    }
  };

  // 当前页统计（供底部「翻开本页」文案与页码点指示使用）
  const [curStart, curEnd] = PAGE_RANGES[pageIdx];
  const curPageUnflippedCount = useMemo(() => {
    let n = 0;
    for (let i = curStart; i < curEnd; i++) {
      if (!flipped[i]) n += 1;
    }
    return n;
  }, [curEnd, curStart, flipped]);

  const nextPageWithUnflipped = useMemo(() => {
    return PAGE_RANGES.findIndex(([s, e], p) => {
      if (p === pageIdx) return false;
      for (let i = s; i < e; i++) {
        if (!flipped[i]) return true;
      }
      return false;
    });
  }, [flipped, pageIdx]);

  const renderTalismanBack = (
    rarity: Rarity,
    isBigCard: boolean,
    isFlipped: boolean,
    fakeout?: FakeoutStage,
  ) => {
    const v = RARITY_V2[rarity];
    const isDecoy = fakeout === 'decoy';
    const isCrack = fakeout === 'crack';
    const fakeoutShatterSrc = rarity === 'SP' ? SP_SHATTER_SRC : SSR_SHATTER_SRC;

    // 外层 .gacha-card-back 保持纯净 3D 平面，绝不挂载 overflow-hidden / relative / animation
    return (
      <div className="gacha-card-back" aria-hidden={isFlipped}>
        <div
          className={`relative flex h-full w-full flex-col items-center justify-between overflow-hidden rounded-[14px] border-[1.5px] ${
            isBigCard ? 'p-3.5' : 'p-2'
          } ${!fakeout && !isFlipped ? v.backBreathe : ''} ${isDecoy ? 'gacha-fakeout-jitter' : ''} ${
            isCrack ? 'gacha-fakeout-crack' : ''
          }`}
          style={{
            background: isDecoy
              ? 'linear-gradient(180deg, #EBF4FA 0%, #D4E6DF 100%)'
              : 'linear-gradient(180deg, #F6EED9 0%, #ECE0C2 55%, #E4D4AE 100%)',
            borderColor: isDecoy
              ? '#3FB896'
              : isCrack
                ? rarity === 'SP'
                  ? '#D89C24'
                  : '#A855F7'
                : 'rgba(198, 47, 36, 0.56)',
          }}
        >
          {/* 统一古朴朱墨内框（不剧透“金印/太古”字样） */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-[6px] rounded-[9px] border border-[#C62F24]/30"
          />

          {/* Fake-out 破封裂纹：接入真实半透明裂屏贴图 */}
          {isCrack ? (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
              <div
                className="absolute inset-0"
                style={{
                  background:
                    rarity === 'SP'
                      ? 'radial-gradient(circle at 61% 50%, rgba(255,244,184,0.48) 0%, rgba(20,12,6,0.52) 100%)'
                      : 'radial-gradient(circle at 50% 50%, rgba(233,213,255,0.46) 0%, rgba(26,12,42,0.5) 100%)',
                }}
              />
              <img
                src={fakeoutShatterSrc}
                alt=""
                draggable={false}
                decoding="sync"
                className="gacha-fakeout-shatter-img pointer-events-none absolute inset-0 h-full w-full object-cover select-none"
              />
            </div>
          ) : null}

          <span className="font-display relative text-[11px] font-bold tracking-[0.26em] text-[#9E241C]/78">
            太古灵符
          </span>

          <div className="relative flex items-center justify-center">
            <svg
              viewBox="0 0 120 120"
              className={isBigCard ? 'h-[104px] w-[104px]' : 'h-[78px] w-[78px]'}
              fill="none"
              aria-hidden="true"
            >
              <circle
                cx="60"
                cy="60"
                r="48"
                stroke="#B4251B"
                strokeWidth="1.2"
                strokeOpacity="0.42"
              />
              <circle
                cx="60"
                cy="60"
                r="38"
                stroke="#B4251B"
                strokeWidth="1"
                strokeDasharray="4 4"
                strokeOpacity="0.46"
              />
              <path
                d="M60 16 L104 60 L60 104 L16 60 Z"
                stroke="#171614"
                strokeWidth="0.9"
                strokeOpacity="0.24"
              />
            </svg>
            <span
              className={`font-display absolute font-bold leading-none text-[#B4251B]/85 ${
                isBigCard ? 'text-[44px]' : 'text-[34px]'
              }`}
            >
              符
            </span>
          </div>

          <span className="relative rounded-full border border-[#171614]/14 bg-[#FAF7F0]/75 px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.12em] text-[#4B453C]">
            轻点启封
          </span>
        </div>
      </div>
    );
  };

  const renderCardFace = (item: SummonPullOutcome, spirit: SpiritDef, isFlipped: boolean) => {
    const v = RARITY_V2[item.rarity];
    const isSp = item.rarity === 'SP';
    const isSsr = item.rarity === 'SSR';
    const isZhulong = spirit.id === 'zhulong';
    const factionTone = FACTION_PRINT_TONES[spirit.faction];

    const faceContent = (
      <div
        className={`relative flex h-full w-full flex-col overflow-hidden bg-[#FAF7F0] ${
          isZhulong && isSp ? 'rounded-[12px]' : 'rounded-[14px]'
        }`}
      >
        <div className="absolute inset-0">
          <LuxuryPortrait spirit={spirit} size="big" />
        </div>

        {/* 顶部角标：品质 + 阵营 */}
        <div className="pointer-events-none absolute top-2 right-2 left-2 z-20 flex items-center justify-between gap-1">
          <span
            className="rounded-[6px] border px-1.5 py-[2px] text-[10px] font-bold leading-none tracking-[0.06em]"
            style={{
              backgroundColor: v.badgeBg,
              color: v.badgeFg,
              borderColor: v.badgeBorder,
              boxShadow: '0 2px 6px rgba(23,22,20,0.22)',
            }}
          >
            {item.rarity}
          </span>
          <span
            className="rounded-[6px] border px-1.5 py-[2px] text-[9.5px] font-bold leading-none"
            style={{
              backgroundColor: 'rgba(250, 247, 240, 0.94)',
              color: factionTone.ink,
              borderColor: `${factionTone.ink}55`,
            }}
          >
            {FACTIONS[spirit.faction].shortName}·{ROLE_META[spirit.role].short}
          </span>
        </div>

        {/* 底部墨影铭牌 */}
        <div
          className="relative z-10 mt-auto shrink-0 px-2.5 pt-8 pb-2.5 text-[#FAF7F0]"
          style={{
            background: isSp
              ? 'linear-gradient(180deg, rgba(20,16,12,0) 0%, rgba(20,16,12,0.72) 44%, rgba(20,16,12,0.94) 100%)'
              : isSsr
                ? 'linear-gradient(180deg, rgba(38,16,58,0) 0%, rgba(38,16,58,0.72) 44%, rgba(28,12,44,0.94) 100%)'
                : 'linear-gradient(180deg, rgba(23,22,20,0) 0%, rgba(23,22,20,0.68) 44%, rgba(23,22,20,0.9) 100%)',
          }}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="font-display truncate text-[15px] font-bold leading-tight text-[#FAF7F0]">
              {spirit.name}
            </span>
            <span
              className={`shrink-0 rounded-[5px] px-1.5 py-[2px] text-[9px] font-bold leading-none whitespace-nowrap ${
                item.isNew
                  ? 'bg-[#C62F24] text-[#FFF4B8]'
                  : 'bg-[#FAF7F0]/22 text-[#FAF7F0]'
              }`}
            >
              {item.isNew ? '新收录' : `+${item.shardsGained}片`}
            </span>
          </div>
          <div className="mt-1 truncate text-[10px] text-[#E6DDD0]/92">
            {spirit.archetypeTag}
          </div>
        </div>
      </div>
    );

    // 外层 .gacha-card-front 保持纯净 3D 平面，框体/overflow-hidden/发光动画全部内移至子容器
    if (isZhulong && isSp) {
      return (
        <div className="gacha-card-front" aria-hidden={!isFlipped}>
          <div className="gacha-zhulong-aurora gacha-frame-sp h-full w-full rounded-[14px] p-[2.5px]">
            {faceContent}
          </div>
        </div>
      );
    }

    return (
      <div className="gacha-card-front" aria-hidden={!isFlipped}>
        <div
          className={`h-full w-full overflow-hidden rounded-[14px] border-[1.5px] ${
            isSp ? 'gacha-frame-sp' : isSsr ? 'gacha-frame-ssr' : ''
          }`}
          style={{
            borderColor: v.border,
            boxShadow: isSp || isSsr ? undefined : v.glow,
          }}
        >
          {faceContent}
        </div>
      </div>
    );
  };

  const singleItem = results[0];
  const singleSpirit = singleItem ? SPIRIT_MAP[singleItem.spiritId] : null;
  const showcaseSpirit = showcaseItem ? SPIRIT_MAP[showcaseItem.spiritId] : null;
  const isShowcaseSp = showcaseItem?.rarity === 'SP';
  const isShowcaseZhulong = showcaseSpirit?.id === 'zhulong';

  const overlayContent = (
    <div
      className={`absolute inset-0 z-[45] flex flex-col overflow-hidden bg-[#F5F1E8] ${shakeClass}`}
      style={{
        backgroundImage:
          'radial-gradient(ellipse 88% 76% at 50% 42%, #FAF7F0 0%, #F5F1E8 64%, #E8DEC9 100%)',
        paddingTop: 'max(14px, var(--sat))',
        paddingBottom: 'max(12px, var(--sab))',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="召唤启阵结果"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-[6px] rounded-[12px] border border-[#171614]/12"
      />

      {/* SP 0.22s 深墨暗场屏息 + 真贴图裂纹蓄力 */}
      {spDarkHold ? (
        <div
          aria-hidden="true"
          className="gacha-dark-hold pointer-events-none absolute inset-0 z-[45] overflow-hidden bg-[#120E0A]"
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
            className="pointer-events-none absolute top-[50%] left-[61%] h-[168px] w-[168px] -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(255,253,240,0.92) 0%, rgba(255,214,102,0.46) 38%, rgba(216,156,36,0) 72%)',
            }}
          />
        </div>
      ) : null}

      {/* 全屏 SSR 满屏飘紫霞 + 真半透明紫雷裂屏 / SP 满屏金光乍现 + 真半透明熔金裂屏 */}
      {atmosphere === 'ssr' ? (
        <div
          key={`atm-ssr-${atmosphereKey}`}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[32] overflow-hidden"
          style={
            {
              '--shatter-ox': '50%',
              '--shatter-oy': '50%',
              '--shatter-dur': '1120ms',
            } as React.CSSProperties
          }
        >
          <div
            className="gacha-shatter-scrim absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 92% 78% at 50% 50%, rgba(26,12,42,0.28) 0%, rgba(18,8,32,0.5) 100%)',
            }}
          />
          <div
            className="gacha-purple-mist absolute inset-0"
            style={
              {
                '--mist-dur': '2800ms',
                background:
                  'radial-gradient(ellipse 90% 55% at 22% 24%, rgba(168,85,247,0.44) 0%, rgba(110,46,168,0) 68%), radial-gradient(ellipse 84% 58% at 78% 72%, rgba(233,213,255,0.48) 0%, rgba(168,85,247,0.22) 48%, rgba(110,46,168,0) 76%)',
              } as React.CSSProperties
            }
          />
          <div
            className="gacha-purple-flash absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 50%, rgba(233,213,255,0.72) 0%, rgba(168,85,247,0.34) 48%, rgba(110,46,168,0) 80%)',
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
                'radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(233,213,255,0.82) 24%, rgba(168,85,247,0.42) 52%, rgba(110,46,168,0) 76%)',
            }}
          />
          {ssrGlassShards.map((shard) => (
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
          {purplePetals.map((p) => (
            <span
              key={p.id}
              className="gacha-petal absolute top-0 rounded-[40%_60%_50%_50%]"
              style={
                {
                  left: `${p.leftPct}%`,
                  width: `${p.w}px`,
                  height: `${p.h}px`,
                  backgroundColor: p.color,
                  animationDelay: `${p.delay}s`,
                  '--drift-x': `${p.driftX}px`,
                  '--spin': `${p.spin}deg`,
                  '--dur': `${p.dur}s`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      ) : null}

      {atmosphere === 'sp' ? (
        <div
          key={`atm-sp-${atmosphereKey}`}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[32] overflow-hidden"
          style={
            {
              '--shatter-ox': '61%',
              '--shatter-oy': '50%',
              '--shatter-dur': '1180ms',
            } as React.CSSProperties
          }
        >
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
                'radial-gradient(circle at 61% 50%, #FFFDF0 0%, #FFF4B8 28%, rgba(216,156,36,0.72) 56%, rgba(198,47,36,0.32) 100%)',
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
          {spGlassShards.map((shard) => (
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
          {goldLeaves.map((p) => (
            <span
              key={p.id}
              className="gacha-gold-leaf absolute top-0 rounded-[2px]"
              style={
                {
                  left: `${p.leftPct}%`,
                  width: `${p.w}px`,
                  height: `${p.h}px`,
                  backgroundColor: p.color,
                  animationDelay: `${p.delay}s`,
                  '--drift-x': `${p.driftX}px`,
                  '--spin': `${p.spin}deg`,
                  '--dur': `${p.dur}s`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      ) : null}

      {/* 顶栏标题（明确避开灵动岛） */}
      <header className="relative z-10 flex shrink-0 flex-col items-center px-4 pt-1 pb-2 text-center">
        <div className="flex items-center justify-center gap-1.5">
          <IconSpark className="h-3.5 w-3.5 text-[#B4251B]" />
          <h2 className="font-display text-[18px] font-bold tracking-[0.08em] text-[#171614]">
            {isTen
              ? viewMode === 'overview'
                ? '十连欧气总览'
                : '十连启阵 · 灵符揭晓'
              : '祈灵揭晓'}
          </h2>
          <IconSpark className="h-3.5 w-3.5 text-[#B4251B]" />
        </div>
        <p className="mt-0.5 text-[11px] font-medium text-[#4B453C]">
          {isTen && viewMode === 'pages' ? (
            <>
              第 <strong className="tabular-nums text-[#171614]">{pageIdx + 1}</strong> / 3 页 · 已揭晓{' '}
              <strong className="tabular-nums text-[#171614]">{flippedCount}</strong> / 10 枚灵符
            </>
          ) : (
            pool.name
          )}
        </p>
      </header>

      {/* 主舞台：单抽 / 十连 2×2 大卡翻页 / 十连欧气总览 */}
      <main
        className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center px-3.5 py-1"
        onPointerDown={handleSwipeStart}
        onPointerUp={handleSwipeEnd}
        onPointerCancel={() => {
          swipeStartRef.current = null;
        }}
        style={{ touchAction: 'pan-y' }}
      >
        {!isTen && singleItem && singleSpirit ? (
          /* 单抽超大号 3D 翻牌 */
          <div className="flex h-full w-full items-center justify-center">
            <button
              type="button"
              onClick={() => handleFlipCard(0)}
              className="gacha-card-3d aspect-[2/3] h-[368px] max-h-[54dvh] w-auto max-w-[78%] rounded-[14px] text-left focus-visible:outline-[#C62F24]"
              aria-label={flipped[0] ? singleSpirit.name : '点击翻开灵符'}
            >
              <div
                className="gacha-card-inner"
                data-flipped={flipped[0] ? 'true' : 'false'}
              >
                {!settledFlipped[0]
                  ? renderTalismanBack(singleItem.rarity, true, flipped[0], fakeoutMap[0])
                  : null}
                {renderCardFace(singleItem, singleSpirit, flipped[0])}
              </div>
            </button>
          </div>
        ) : viewMode === 'pages' ? (
          /* 十连：2×2 豪华大卡翻页（第 1 页 4 张、第 2 页 4 张、第 3 页 2 张居中） */
          <div
            key={`page-${pageIdx}`}
            className={`flex min-h-0 h-full w-full max-w-[366px] items-center justify-center ${
              pageDir === 'next' ? 'gacha-page-next' : 'gacha-page-prev'
            }`}
          >
            <div
              className={`grid w-full gap-3 ${
                pageIdx === 2
                  ? 'grid-cols-2 items-center h-[52%] max-h-[270px]'
                  : 'grid-cols-2 grid-rows-2 h-full max-h-[516px]'
              }`}
            >
              {results.slice(curStart, curEnd).map((item, localIdx) => {
                const idx = curStart + localIdx;
                const spirit = SPIRIT_MAP[item.spiritId];
                if (!spirit) return null;
                const isFlipped = flipped[idx];
                const fakeout = fakeoutMap[idx];

                return (
                  <button
                    key={`${item.spiritId}-${item.pullIndex}`}
                    type="button"
                    onClick={() => {
                      if (isFlipped && (item.rarity === 'SSR' || item.rarity === 'SP')) {
                        playTap();
                        setShowcaseKey((k) => k + 1);
                        setShowcaseItem(item);
                      } else {
                        handleFlipCard(idx);
                      }
                    }}
                    className="gacha-card-3d min-h-0 min-w-0 h-full w-full rounded-[14px] text-left focus-visible:outline-[#C62F24]"
                    aria-label={
                      isFlipped
                        ? `${spirit.name} ${item.rarity}`
                        : `第 ${idx + 1} 枚灵符，点击翻开`
                    }
                  >
                    <div
                      className="gacha-card-inner"
                      data-flipped={isFlipped ? 'true' : 'false'}
                    >
                      {!settledFlipped[idx]
                        ? renderTalismanBack(item.rarity, true, isFlipped, fakeout)
                        : null}
                      {renderCardFace(item, spirit, isFlipped)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          /* 十连欧气总览（战利品墙 + 欧气评级印章 + 幽默白嫖签） */
          <div className="flex h-full w-full max-w-[366px] flex-col items-center justify-center gap-2.5">
            {/* 欧气评级印章 & 白嫖省钱签 */}
            <div
              className={`flex w-full items-center justify-between gap-2.5 rounded-[12px] border px-3 py-2.5 shadow-[0_4px_14px_rgba(34,27,19,0.08)] ${
                highestRarity === 'SP'
                  ? 'border-[#D89C24]/65 bg-[#FFFDF4]'
                  : highestRarity === 'SSR'
                    ? 'border-[#A855F7]/50 bg-[#FBF7FF]'
                    : 'border-[#171614]/14 bg-[#FAF7F0]'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-display text-[15px] font-bold tracking-[0.04em] text-[#171614]">
                    {summary.rating.sub}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-[#4B453C]">
                  <span>
                    新收录 <strong className="tabular-nums text-[#B4251B]">{summary.newCount}</strong> 尊
                  </span>
                  <span aria-hidden="true" className="text-[#171614]/25">|</span>
                  <span>
                    碎片 <strong className="tabular-nums text-[#1C634D]">+{summary.totalShards}</strong>
                  </span>
                </div>
                <div className="mt-1 inline-flex items-center gap-1 rounded-[5px] bg-[#F5E0DC]/75 px-1.5 py-[2px] text-[10px] font-bold text-[#B4251B]">
                  本次十连白嫖省下 ¥168
                </div>
              </div>
              <div
                className="gacha-stamp-slam shrink-0 rounded-[9px] border-[2px] px-2.5 py-1.5 text-center font-display"
                style={{
                  backgroundColor: summary.rating.bg,
                  color: summary.rating.fg,
                  borderColor: summary.rating.border,
                  boxShadow: '0 4px 12px rgba(23,22,20,0.16)',
                }}
              >
                <div className="text-[14px] font-bold leading-tight tracking-[0.08em]">
                  {summary.rating.title.slice(0, 2)}
                </div>
                <div className="text-[14px] font-bold leading-tight tracking-[0.08em]">
                  {summary.rating.title.slice(2)}
                </div>
              </div>
            </div>

            {/* 10 张紧凑战利品墙（5×2，收敛纵横比防止瘦长拉伸） */}
            <div className="grid h-[256px] max-h-[38dvh] w-full grid-cols-5 grid-rows-2 gap-1.5">
              {results.map((item, idx) => {
                const spirit = SPIRIT_MAP[item.spiritId];
                if (!spirit) return null;
                const v = RARITY_V2[item.rarity];
                const isZhulongSp = item.rarity === 'SP' && spirit.id === 'zhulong';

                return (
                  <button
                    key={`overview-${item.spiritId}-${item.pullIndex}`}
                    type="button"
                    onClick={() => {
                      playTap();
                      setShowcaseKey((k) => k + 1);
                      setShowcaseItem(item);
                    }}
                    className={`gacha-trophy-pop relative flex min-h-0 min-w-0 flex-col overflow-hidden rounded-[9px] text-left transition-transform active:scale-[0.95] ${
                      isZhulongSp ? 'gacha-zhulong-aurora p-[2px]' : 'border'
                    }`}
                    style={{
                      borderColor: isZhulongSp ? undefined : v.border,
                      animationDelay: `${idx * 35}ms`,
                      boxShadow:
                        item.rarity === 'SP' || item.rarity === 'SSR'
                          ? v.glow
                          : '0 2px 6px rgba(23,22,20,0.08)',
                    }}
                    aria-label={`查看 ${spirit.name} 详卡`}
                  >
                    <div
                      className={`relative flex h-full w-full flex-col overflow-hidden bg-[#FAF7F0] ${
                        isZhulongSp ? 'rounded-[7px]' : 'rounded-[8px]'
                      }`}
                    >
                      <div className="relative min-h-0 flex-1">
                        <LuxuryPortrait spirit={spirit} size="mini" />
                        <span
                          className="absolute top-[3px] left-[3px] rounded-[4px] border px-1 py-[1px] text-[7.5px] font-bold leading-none"
                          style={{
                            backgroundColor: v.badgeBg,
                            color: v.badgeFg,
                            borderColor: v.badgeBorder,
                          }}
                        >
                          {item.rarity}
                        </span>
                        {item.isNew ? (
                          <span className="absolute top-[3px] right-[3px] rounded-[4px] bg-[#C62F24] px-1 py-[1px] text-[7.5px] font-bold leading-none text-[#FFF4B8]">
                            新
                          </span>
                        ) : null}
                      </div>
                      <div className="shrink-0 bg-[#FAF7F0] px-0.5 py-1 text-center">
                        <div className="font-display truncate text-[9.5px] font-bold leading-none text-[#171614]">
                          {spirit.name.length > 3 ? spirit.name.slice(-3) : spirit.name}
                        </div>
                        <div className="mt-0.5 text-[8px] font-medium leading-none text-[#6A6256] tabular-nums">
                          {item.isNew ? '新入册' : `+${item.shardsGained}片`}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="text-[10px] text-[#6A6256]">轻点任意战利品可赏阅原典特写</p>
          </div>
        )}
      </main>

      {/* 十连分页导航条（仅在 2×2 翻页模式展示） */}
      {isTen && viewMode === 'pages' ? (
        <div className="relative z-10 flex shrink-0 items-center justify-between gap-2 px-4 pt-1 pb-2">
          <button
            type="button"
            disabled={pageIdx === 0}
            onClick={() => goToPage(pageIdx - 1)}
            className="btn-chop-paper rounded-full px-3 py-1 text-[11px] font-semibold whitespace-nowrap disabled:opacity-35"
          >
            ‹ 上一页
          </button>

          <div className="flex items-center gap-2" role="tablist" aria-label="十连翻页">
            {PAGE_RANGES.map(([start, end], p) => {
              const active = p === pageIdx;
              const pageSlice = results.slice(start, end);
              const hasUnflipped = flipped.slice(start, end).some((v) => !v);
              const revealedHasSp = pageSlice.some(
                (item, li) => flipped[start + li] && item.rarity === 'SP',
              );
              const revealedHasSsr = pageSlice.some(
                (item, li) => flipped[start + li] && item.rarity === 'SSR',
              );

              return (
                <button
                  key={p}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => goToPage(p)}
                  className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] font-bold transition-all ${
                    active
                      ? 'border-[#171614] bg-[#171614] text-[#FAF7F0] shadow-[0_2px_6px_rgba(23,22,20,0.2)]'
                      : 'border-[#171614]/20 bg-[#FAF7F0] text-[#4B453C]'
                  }`}
                >
                  <span className="tabular-nums">{p + 1}</span>
                  {revealedHasSp ? (
                    <span
                      aria-label="含已揭晓SP"
                      className="h-2 w-2 rounded-full border border-[#FFF4B8] bg-[#D89C24]"
                    />
                  ) : revealedHasSsr ? (
                    <span
                      aria-label="含已揭晓SSR"
                      className="h-2 w-2 rounded-full bg-[#A855F7]"
                    />
                  ) : hasUnflipped ? (
                    <span
                      aria-label="尚有未翻灵符"
                      className={`h-1.5 w-1.5 rounded-full ${
                        active ? 'bg-[#FDE68A]' : 'bg-[#C62F24]/70'
                      }`}
                    />
                  ) : null}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={pageIdx === PAGE_RANGES.length - 1}
            onClick={() => goToPage(pageIdx + 1)}
            className="btn-chop-paper rounded-full px-3 py-1 text-[11px] font-semibold whitespace-nowrap disabled:opacity-35"
          >
            下一页 ›
          </button>
        </div>
      ) : null}

      {/* 底部操作区 */}
      <footer className="relative z-10 shrink-0 space-y-2 px-4 pt-1 pb-1">
        {allFlipped && isTen ? (
          <div className="grid grid-cols-2 gap-1.5 rounded-[10px] border border-[#171614]/14 bg-[#EDE6D8] p-1">
            <button
              type="button"
              onClick={() => {
                playTap();
                setViewMode('pages');
              }}
              className={`rounded-[7px] py-1.5 text-[11.5px] font-bold transition-colors ${
                viewMode === 'pages'
                  ? 'bg-[#FAF7F0] text-[#171614] shadow-[0_2px_6px_rgba(23,22,20,0.08)]'
                  : 'text-[#6A6256]'
              }`}
            >
              2×2 大卡翻页
            </button>
            <button
              type="button"
              onClick={() => {
                playTap();
                setViewMode('overview');
              }}
              className={`rounded-[7px] py-1.5 text-[11.5px] font-bold transition-colors ${
                viewMode === 'overview'
                  ? 'bg-[#FAF7F0] text-[#B4251B] shadow-[0_2px_6px_rgba(23,22,20,0.08)]'
                  : 'text-[#6A6256]'
              }`}
            >
              十连欧气总览
            </button>
          </div>
        ) : !isTen && allFlipped && singleItem ? (
          <div className="flex items-center justify-center gap-2 rounded-[9px] border border-[#171614]/14 bg-[#EDE6D8]/75 px-3 py-1.5 text-[11px]">
            <SealBadge
              tone={
                singleItem.rarity === 'SP'
                  ? 'cinnabar'
                  : singleItem.rarity === 'SSR'
                    ? 'gold'
                    : singleItem.rarity === 'SR'
                      ? 'jade'
                      : 'ink'
              }
            >
              {singleItem.rarity} · {RARITY_V2[singleItem.rarity].labelText}
            </SealBadge>
            <span className="font-medium text-[#171614]">
              {singleItem.isNew ? '新收录入册' : `重复转化 +${singleItem.shardsGained} 碎片`}
            </span>
          </div>
        ) : null}

        {!allFlipped && isTen ? (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={revealingAll || hasPending}
              onClick={handleFlipPage}
              className="btn-chop-paper py-2.5 text-[13px]"
            >
              {curPageUnflippedCount > 0
                ? '翻开本页'
                : nextPageWithUnflipped !== -1
                  ? `前往第 ${nextPageWithUnflipped + 1} 页`
                  : '本页已翻'}
            </button>
            <button
              type="button"
              disabled={revealingAll || hasPending}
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
                {isTen ? '再抽十连' : '再抽一次'}
              </span>
              <span className="tabular-nums text-[9.5px] font-medium text-[#FAF7F0]/88">
                {againCostLabel}
              </span>
            </button>
          </div>
        )}
      </footer>

      {/* SSR / SP 破框降临特写卡（轻触任意处秒关继续） */}
      {showcaseItem && showcaseSpirit ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${showcaseSpirit.name} 降临特写`}
          onClick={() => {
            playTap();
            setShowcaseItem(null);
          }}
          className="absolute inset-0 z-[48] flex cursor-pointer flex-col items-center justify-center px-5"
          style={{
            paddingTop: 'max(20px, var(--sat))',
            paddingBottom: 'max(20px, var(--sab))',
            backgroundColor: isShowcaseSp
              ? 'rgba(20, 14, 10, 0.88)'
              : showcaseItem.rarity === 'SSR'
                ? 'rgba(26, 12, 42, 0.86)'
                : 'rgba(20, 22, 24, 0.82)',
          }}
        >
          {/* 特写背景射线或紫霞雾 */}
          {isShowcaseSp ? (
            <div
              aria-hidden="true"
              className="gacha-sun-rays pointer-events-none absolute top-1/2 left-1/2 h-[760px] w-[760px] opacity-65"
            />
          ) : showcaseItem.rarity === 'SSR' ? (
            <div
              aria-hidden="true"
              className="gacha-purple-mist-ambient pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 84% 58% at 50% 42%, rgba(168,85,247,0.46) 0%, rgba(110,46,168,0.16) 52%, rgba(26,12,42,0) 80%)',
              }}
            />
          ) : null}

          {/* 全屏降临特写前 0.6s 真半透明裂屏冲破 */}
          {isShowcaseSp || showcaseItem.rarity === 'SSR' ? (
            <div
              key={`showcase-shatter-${showcaseKey}`}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
              style={
                {
                  '--shatter-ox': isShowcaseSp ? '61%' : '50%',
                  '--shatter-oy': '50%',
                } as React.CSSProperties
              }
            >
              <img
                src={isShowcaseSp ? SP_SHATTER_SRC : SSR_SHATTER_SRC}
                alt=""
                draggable={false}
                decoding="sync"
                className="gacha-showcase-shatter pointer-events-none absolute inset-0 h-full w-full object-cover select-none"
              />
            </div>
          ) : null}

          <div className="gacha-showcase-enter relative z-10 flex w-full max-w-[318px] flex-col items-center">
            {/* 顶部印签轰然盖下 */}
            <div
              className="gacha-stamp-slam mb-2.5 inline-flex items-center gap-1.5 rounded-[8px] border-[1.5px] px-3 py-1 font-display text-[13px] font-bold tracking-[0.14em]"
              style={{
                backgroundColor: RARITY_V2[showcaseItem.rarity].badgeBg,
                color: RARITY_V2[showcaseItem.rarity].badgeFg,
                borderColor: RARITY_V2[showcaseItem.rarity].badgeBorder,
                boxShadow: RARITY_V2[showcaseItem.rarity].glow,
              }}
            >
              <span>{showcaseItem.rarity}</span>
              <span>·</span>
              <span>
                {isShowcaseSp
                  ? isShowcaseZhulong
                    ? '昼夜极光 · 烛阴显圣'
                    : '太古显圣'
                  : showcaseItem.rarity === 'SSR'
                    ? '紫霞降临'
                    : showcaseItem.rarity === 'SR'
                      ? '翠青玉辉'
                      : '灵契入册'}
              </span>
            </div>

            {/* 破框立绘主卡（SP 烛龙专属昼夜极光鎏金边框） */}
            <div
              className={`relative w-[228px] overflow-hidden rounded-[16px] ${
                isShowcaseZhulong && isShowcaseSp
                  ? 'gacha-zhulong-aurora gacha-frame-sp p-[3px]'
                  : isShowcaseSp
                    ? 'gacha-frame-sp border-[2px] border-[#D89C24]'
                    : showcaseItem.rarity === 'SSR'
                      ? 'gacha-frame-ssr border-[2px] border-[#A855F7]'
                      : 'border-[1.5px] border-[#FAF7F0]/35'
              }`}
            >
              <div
                className={`relative aspect-[3/4] w-full overflow-hidden bg-[#171614] ${
                  isShowcaseZhulong && isShowcaseSp ? 'rounded-[13px]' : 'rounded-[14px]'
                }`}
              >
                <LuxuryPortrait spirit={showcaseSpirit} size="showcase" />
                <div
                  className="pointer-events-none absolute inset-x-0 bottom-0 px-3 pt-12 pb-3 text-[#FAF7F0]"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(23,22,20,0) 0%, rgba(23,22,20,0.72) 48%, rgba(23,22,20,0.95) 100%)',
                  }}
                >
                  <div className="flex items-end justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-semibold tracking-[0.12em] text-[#FDE68A]/92">
                        {showcaseSpirit.title}
                      </div>
                      <h3 className="font-display text-[24px] font-bold leading-tight text-[#FFFDF5]">
                        {showcaseSpirit.name}
                      </h3>
                    </div>
                    <span
                      className={`mb-1 shrink-0 rounded-[5px] px-1.5 py-[2px] text-[9.5px] font-bold ${
                        showcaseItem.isNew
                          ? 'bg-[#C62F24] text-[#FFF4B8]'
                          : 'bg-[#FAF7F0]/22 text-[#FAF7F0]'
                      }`}
                    >
                      {showcaseItem.isNew ? '新收录' : `+${showcaseItem.shardsGained}片`}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 原典经典古文铭牌 */}
            <div className="mt-3 w-full rounded-[12px] border border-[#FAF7F0]/22 bg-[#FAF7F0]/95 px-3.5 py-2.5 text-left text-[#171614] shadow-[0_10px_28px_rgba(0,0,0,0.34)]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-bold text-[#4B453C]">
                  {FACTIONS[showcaseSpirit.faction].name} · {ROLE_META[showcaseSpirit.role].label}
                </span>
                <span className="text-[10px] font-semibold text-[#B4251B]">
                  {showcaseSpirit.classicSource}
                </span>
              </div>
              <p className="font-display mt-1.5 text-[12px] leading-relaxed text-[#171614]">
                「{showcaseSpirit.classicQuote}」
              </p>
            </div>

            <div className="mt-3 text-[11px] font-medium tracking-[0.14em] text-[#FAF7F0]/78">
              轻触任意处继续
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );

  const portalTarget =
    typeof document !== 'undefined'
      ? (document.querySelector('.phone-frame') as HTMLElement | null)
      : null;

  return portalTarget ? createPortal(overlayContent, portalTarget) : overlayContent;
}
