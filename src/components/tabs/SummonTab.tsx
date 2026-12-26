import { useCallback, useId, useState } from 'react';
import { SealBadge } from '@/components/common/SealBadge';
import {
  IconBook,
  IconCheck,
  IconScroll,
  IconSpark,
  IconTalisman,
} from '@/components/common/WoodcutIcons';
import { GachaHistoryModal } from '@/components/summon/GachaHistoryModal';
import { SummonResultOverlay } from '@/components/summon/SummonResultOverlay';
import { TalismanDrawOverlay } from '@/components/summon/TalismanDrawOverlay';
import { WishlistModal } from '@/components/summon/WishlistModal';
import { GACHA_POOLS, GM_RATE_PRESETS } from '@/data/gacha';
import { SPIRIT_MAP } from '@/data/spirits';
import type { SummonPullOutcome } from '@/engine/gacha';
import { useGameStore } from '@/store/useGameStore';
import type { GachaPoolId, Rarity } from '@/types/game';
import { playTap } from '@/utils/sfx';

const POOL_IDS: GachaPoolId[] = ['limited_up', 'standard'];
const PITY_RULER_MARKS = [10, 20, 30, 39, 50];

const ALTAR_MOTES = [
  { top: '22%', left: '22%', size: 5, color: '#61D4B7', glow: 'rgba(97, 212, 183, 0.5)', delay: '0.2s', duration: '4.6s' },
  { top: '30%', left: '78%', size: 5.5, color: '#E89566', glow: 'rgba(232, 149, 102, 0.48)', delay: '1.4s', duration: '5.1s' },
  { top: '74%', left: '70%', size: 4.5, color: '#7BE5CB', glow: 'rgba(123, 229, 203, 0.46)', delay: '2.5s', duration: '4.8s' },
];

interface SummonSession {
  seq: number;
  phase: 'draw' | 'result';
  poolId: GachaPoolId;
  count: 1 | 10;
  results: SummonPullOutcome[];
  highestRarity: Rarity;
}

function formatRatePct(rate: number, fixedDecimal: boolean): string {
  const pct = Math.max(0, rate * 100);
  if (fixedDecimal) return `${pct.toFixed(1)}%`;
  const rounded = Math.round(pct * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
}

export function SummonTab() {
  const save = useGameStore((s) => s.save);
  const performSummon = useGameStore((s) => s.performSummon);
  const showToast = useGameStore((s) => s.showToast);

  const [poolId, setPoolId] = useState<GachaPoolId>('limited_up');
  const [altarFailed, setAltarFailed] = useState(false);
  const [altarLoaded, setAltarLoaded] = useState(false);
  const [skipDraw, setSkipDraw] = useState(false);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [session, setSession] = useState<SummonSession | null>(null);
  const uid = useId().replace(/:/g, '');

  const pool = GACHA_POOLS[poolId];
  const isLimited = poolId === 'limited_up';
  const pityUsed = isLimited ? save.gacha.limitedPity : save.gacha.standardPity;
  const pityRemain = Math.max(0, pool.hardPity - pityUsed);
  const softPityMark = Math.min(pool.hardPity, pool.softPityStart + 1);
  const pityPct = Math.min(100, Math.max(0, (pityUsed / Math.max(1, pool.hardPity)) * 100));
  const pityCursorPct = Math.min(97.5, Math.max(2.5, pityPct));
  const softPityPct = (softPityMark / Math.max(1, pool.hardPity)) * 100;
  const featured = pool.featuredSpiritId ? SPIRIT_MAP[pool.featuredSpiritId] : null;
  const wishlist = save.gacha.wishlistSpiritId ? SPIRIT_MAP[save.gacha.wishlistSpiritId] : null;
  const axisColor = isLimited ? '#C62F24' : '#3C544E';
  const auraId = `altar-aura-${uid}`;

  // 真实生效爆率（联动 GM 预设）
  const gmRateActive = save.settings.gmMode && save.settings.gmRatePreset !== 'normal';
  const effectiveRates = gmRateActive
    ? {
        SP: GM_RATE_PRESETS[save.settings.gmRatePreset].sp,
        SSR: GM_RATE_PRESETS[save.settings.gmRatePreset].ssr,
        SR: GM_RATE_PRESETS[save.settings.gmRatePreset].sr,
        R: Math.max(
          0,
          1 -
            GM_RATE_PRESETS[save.settings.gmRatePreset].sp -
            GM_RATE_PRESETS[save.settings.gmRatePreset].ssr -
            GM_RATE_PRESETS[save.settings.gmRatePreset].sr,
        ),
      }
    : pool.rates;

  // 第一套抽卡品质色阶：SP 朱金 / SSR 紫霞 / SR 翠青 / R 苍蓝
  const rateRows = [
    { key: 'SP', value: formatRatePct(effectiveRates.SP, true), labelClass: 'text-[#B4251B]', dotColor: '#D89C24' },
    { key: 'SSR', value: formatRatePct(effectiveRates.SSR, true), labelClass: 'text-[#6E2EA8]', dotColor: '#A855F7' },
    { key: 'SR', value: formatRatePct(effectiveRates.SR, false), labelClass: 'text-[#1C634D]', dotColor: '#3FB896' },
    { key: 'R', value: formatRatePct(effectiveRates.R, false), labelClass: 'text-[#284B6E]', dotColor: '#4D82B8' },
  ];

  const startSummon = useCallback(
    (targetPoolId: GachaPoolId, count: 1 | 10) => {
      const res = performSummon(targetPoolId, count);
      if (!res.ok) {
        showToast(res.error);
        return;
      }
      playTap();
      setSession((prev) => ({
        seq: (prev?.seq ?? 0) + 1,
        phase: skipDraw ? 'result' : 'draw',
        poolId: res.poolId,
        count: res.count,
        results: res.results,
        highestRarity: res.highestRarity,
      }));
    },
    [performSummon, showToast, skipDraw],
  );

  const handleDrawComplete = useCallback(() => {
    setSession((prev) => (prev ? { ...prev, phase: 'result' } : null));
  }, []);

  const handleCloseResult = useCallback(() => {
    playTap();
    setSession(null);
  }, []);

  const handlePullAgain = useCallback(() => {
    if (!session) return;
    startSummon(session.poolId, session.count);
  }, [session, startSummon]);

  const againCostLabel = (() => {
    if (!session) return '';
    const targetPool = GACHA_POOLS[session.poolId];
    if (save.currencies.summonTicket >= session.count) {
      return `${session.count} ${targetPool.ticketItemName}`;
    }
    const jadeNeed =
      session.count === 1 ? targetPool.singleCostJade : targetPool.tenCostJade;
    return `${jadeNeed.toLocaleString('zh-CN')} 仙玉`;
  })();

  return (
    <div className="scroll-pane h-full px-3.5 py-3 space-y-3">
      {/* 顶部两枚温润池签 */}
      <div className="grid grid-cols-2 gap-2">
        {POOL_IDS.map((id) => {
          const active = poolId === id;
          const limited = id === 'limited_up';
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (poolId !== id) {
                  playTap();
                  setPoolId(id);
                }
              }}
              aria-pressed={active}
              className={`relative rounded-[11px] border px-2.5 py-2.5 text-left transition-[transform,background-color,box-shadow,border-color] duration-150 active:translate-y-[1px] active:scale-[0.98] ${
                active
                  ? 'border-[#171614]/75 bg-gradient-to-b from-[#2A2621] to-[#171614] text-[#FAF7F0] shadow-[0_4px_12px_rgba(23,22,20,0.18)]'
                  : 'border-[#171614]/18 bg-[#FAF7F0] text-[#171614] shadow-[0_2px_8px_rgba(34,27,19,0.05)] hover:bg-[#EFE8DA]'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-display text-[13px] font-bold tracking-[0.04em] whitespace-nowrap">
                  {limited ? '限定 UP 灵坛' : '山海常驻池'}
                </span>
                <span
                  className={`inline-flex shrink-0 items-center justify-center rounded-[5px] px-1.5 py-[2px] text-[9px] font-bold leading-none tracking-[0.04em] ${
                    limited
                      ? 'bg-[#C62F24] text-[#FAF7F0]'
                      : active
                        ? 'border border-[#D8CEBC]/55 text-[#F5F1E8]'
                        : 'border border-[#171614]/28 text-[#4B453C]'
                  }`}
                >
                  {limited ? 'UP' : '常'}
                </span>
              </div>
              <div
                className={`mt-1 text-[10px] leading-tight whitespace-nowrap ${
                  active ? 'text-[#D8CEBC]' : 'text-[#4B453C]'
                }`}
              >
                {limited ? 'SP 祝融 / 烛龙 / 句芒 UP' : '万灵共聚 · 自选心愿单'}
              </div>
            </button>
          );
        })}
      </div>

      {/* 祈灵祭坛主版 */}
      <section className="folio-frame p-3.5">
        <div className="relative z-[2] flex flex-col items-center text-center">
          {/* 祭坛主视觉舞台：优先加载水墨画作，失败平滑降级为精致同心灵阵 SVG */}
          <div className="relative flex h-[160px] w-full items-center justify-center overflow-hidden rounded-[10px] bg-[#FAF7F0]">
            {!altarLoaded || altarFailed ? (
              <svg
                width="160"
                height="160"
                viewBox="0 0 160 160"
                fill="none"
                aria-hidden="true"
                className="relative h-[156px] w-[156px]"
              >
                <defs>
                  <radialGradient id={auraId} cx="50%" cy="50%" r="50%">
                    <stop
                      offset="0%"
                      stopColor={isLimited ? '#D64937' : '#4C7A6E'}
                      stopOpacity="0.22"
                    />
                    <stop
                      offset="58%"
                      stopColor={isLimited ? '#E9A286' : '#A9C8BE'}
                      stopOpacity="0.1"
                    />
                    <stop offset="100%" stopColor="#FAF7F0" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* 柔和灵晕 */}
                <circle cx="80" cy="80" r="76" fill={`url(#${auraId})`} />

                {/* 温润同心灵阵环 */}
                <circle
                  cx="80"
                  cy="80"
                  r="64"
                  stroke={axisColor}
                  strokeOpacity="0.28"
                  strokeWidth="1.2"
                />
                <circle
                  cx="80"
                  cy="80"
                  r="56"
                  stroke={axisColor}
                  strokeOpacity="0.4"
                  strokeWidth="0.9"
                  strokeDasharray="4 4"
                />
                <circle
                  cx="80"
                  cy="80"
                  r="46"
                  fill="#FAF7F0"
                  fillOpacity="0.6"
                  stroke="#171614"
                  strokeOpacity="0.16"
                  strokeWidth="1"
                />
                <circle
                  cx="80"
                  cy="80"
                  r="38"
                  stroke={axisColor}
                  strokeOpacity="0.22"
                  strokeWidth="0.8"
                  strokeDasharray="2 3"
                />

                {/* 四瓣柔和弧叶 */}
                <path
                  d="M80 18 C92 34, 92 46, 80 54 C68 46, 68 34, 80 18 Z"
                  fill={axisColor}
                  fillOpacity="0.08"
                  stroke={axisColor}
                  strokeOpacity="0.3"
                  strokeWidth="0.9"
                />
                <path
                  d="M80 142 C92 126, 92 114, 80 106 C68 114, 68 126, 80 142 Z"
                  fill={axisColor}
                  fillOpacity="0.08"
                  stroke={axisColor}
                  strokeOpacity="0.3"
                  strokeWidth="0.9"
                />
                <path
                  d="M18 80 C34 68, 46 68, 54 80 C46 92, 34 92, 18 80 Z"
                  fill={axisColor}
                  fillOpacity="0.08"
                  stroke={axisColor}
                  strokeOpacity="0.3"
                  strokeWidth="0.9"
                />
                <path
                  d="M142 80 C126 68, 114 68, 106 80 C114 92, 126 92, 142 80 Z"
                  fill={axisColor}
                  fillOpacity="0.08"
                  stroke={axisColor}
                  strokeOpacity="0.3"
                  strokeWidth="0.9"
                />

                {/* 四向玉珠星点 */}
                <circle cx="80" cy="16" r="3" fill={axisColor} fillOpacity="0.72" />
                <circle cx="80" cy="144" r="3" fill={axisColor} fillOpacity="0.72" />
                <circle cx="16" cy="80" r="3" fill={axisColor} fillOpacity="0.72" />
                <circle cx="144" cy="80" r="3" fill={axisColor} fillOpacity="0.72" />
              </svg>
            ) : null}

            {!altarFailed ? (
              <img
                src="./assets/scenes/summon-altar.webp"
                alt={pool.name}
                onLoad={() => setAltarLoaded(true)}
                onError={() => setAltarFailed(true)}
                className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500 ${
                  altarLoaded ? 'opacity-100' : 'opacity-0'
                }`}
              />
            ) : null}

            {/* 四周柔融宣纸边晕 */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 76% 74% at 50% 50%, rgba(250,247,240,0) 48%, #FAF7F0 98%)',
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-8"
              style={{
                background: 'linear-gradient(180deg, #FAF7F0 0%, rgba(250,247,240,0) 100%)',
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-9"
              style={{
                background: 'linear-gradient(0deg, #FAF7F0 0%, rgba(250,247,240,0) 100%)',
              }}
            />

            {/* 灵萤微点 */}
            {ALTAR_MOTES.map((mote, i) => (
              <span
                key={i}
                aria-hidden="true"
                className="spirit-mote pointer-events-none absolute rounded-full"
                style={{
                  top: mote.top,
                  left: mote.left,
                  width: `${mote.size}px`,
                  height: `${mote.size}px`,
                  backgroundColor: mote.color,
                  boxShadow: `0 0 8px 2px ${mote.glow}`,
                  animationDelay: mote.delay,
                  animationDuration: mote.duration,
                }}
              />
            ))}

            <span
              className={`font-display absolute text-[46px] font-bold leading-none ${
                isLimited ? 'text-[#C62F24]' : 'text-[#171614]'
              } ${altarLoaded && !altarFailed ? 'opacity-0' : 'opacity-100'}`}
            >
              {featured ? featured.glyph : '符'}
            </span>
          </div>

          <h1 className="font-display mt-2 text-[19px] font-bold tracking-[0.08em] text-[#171614]">
            {pool.name}
          </h1>
          <p className="mt-1 text-[11px] text-[#4B453C]">
            {pool.subtitle}
          </p>

          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
            <SealBadge tone="cinnabar">
              <span className="tabular-nums">再 {pityRemain} 抽必出 SSR / SP</span>
            </SealBadge>

            {/* 可点击心愿单按钮 */}
            <button
              type="button"
              onClick={() => {
                playTap();
                setWishlistOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-[5px] border border-[#171614]/26 bg-[#FAF7F0] px-1.5 py-[1.5px] text-[10px] font-semibold leading-tight tracking-[0.03em] text-[#171614] transition-colors hover:border-[#C62F24]/55 hover:bg-[#F5E0DC]/60 active:scale-[0.97]"
            >
              <span>心愿单：{wishlist ? wishlist.name : '点击自选'}</span>
              <span aria-hidden="true" className="text-[#B4251B]">›</span>
            </button>
          </div>

          {/* 单轨 50 抽柔角保底刻度进度条 */}
          <div className="mt-3.5 w-full border-t border-[#171614]/14 pt-3 text-left">
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="font-display text-[12px] font-bold text-[#171614]">
                  保底刻度
                </span>
                <span className="text-[10px] text-[#6A6256]">
                  第 {softPityMark} 抽起软保底递增
                </span>
              </div>
              <span className="tabular-nums text-[12px] font-bold text-[#171614]">
                {pityUsed} / {pool.hardPity}
              </span>
            </div>

            <div className="relative mt-2 h-2.5 w-full rounded-full border border-[#171614]/18 bg-[#EDE6D8]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#D53A2E] to-[#B7261C] transition-[width] duration-300"
                style={{ width: `${pityPct}%` }}
              />
              {/* 软保底刻度线 */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-[-3px] bottom-[-3px] w-[2px] rounded-full bg-[#171614]/55"
                style={{ left: `${softPityPct}%` }}
              />
              {/* 前沿灵珠游标 */}
              <span
                aria-hidden="true"
                className="rail-cursor-pulse pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-[#FAF7F0] bg-[#C62F24] shadow-[0_1px_5px_rgba(180,37,27,0.42)]"
                style={{ left: `${pityCursorPct}%` }}
              />
            </div>

            <div className="relative mt-1.5 h-3 text-[9px] tabular-nums text-[#6A6256]">
              <span className="absolute left-0">0</span>
              {PITY_RULER_MARKS.map((mark) => {
                const pos = (mark / Math.max(1, pool.hardPity)) * 100;
                const isSoft = mark === softPityMark;
                const isLast = mark === pool.hardPity;
                return (
                  <span
                    key={mark}
                    className={`absolute ${
                      isLast ? 'right-0' : '-translate-x-1/2'
                    } ${isSoft ? 'font-bold text-[#B4251B]' : ''}`}
                    style={isLast ? undefined : { left: `${pos}%` }}
                  >
                    {mark}
                  </span>
                );
              })}
            </div>
          </div>

          {/* 温润四档概率条（GM 爆率激活时实时切换并标出朱印） */}
          <div className="mt-3 w-full space-y-1.5">
            {gmRateActive ? (
              <div className="flex items-center justify-between gap-2 px-0.5">
                <SealBadge tone="cinnabar">GM 爆率生效中</SealBadge>
                <span className="truncate text-[10px] font-medium text-[#B4251B]">
                  {GM_RATE_PRESETS[save.settings.gmRatePreset].label.split('（')[0]}
                </span>
              </div>
            ) : pityUsed >= pool.softPityStart ? (
              <div className="flex items-center justify-between gap-2 px-0.5">
                <SealBadge tone="gold">软保底加成中</SealBadge>
                <span className="text-[10px] text-[#6A6256]">
                  SSR / SP 概率随抽数递增
                </span>
              </div>
            ) : null}

            <div
              className={`grid w-full grid-cols-4 divide-x divide-[#D0C4AE]/70 rounded-[9px] border py-2 text-center ${
                gmRateActive
                  ? 'border-[#C62F24]/45 bg-[#F5E0DC]/45'
                  : 'border-[#171614]/14 bg-[#EDE6D8]/55'
              }`}
            >
              {rateRows.map((row) => (
                <div key={row.key} className="flex items-center justify-center gap-1 px-1">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: row.dotColor }}
                  />
                  <span className={`text-[10px] font-bold tracking-[0.03em] ${row.labelClass}`}>
                    {row.key}
                  </span>
                  <span className="tabular-nums text-[10.5px] font-semibold text-[#171614]">
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* 召唤 twin 印章按钮 */}
          <div className="mt-3.5 grid w-full grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => startSummon(poolId, 1)}
              className="btn-chop-paper flex flex-col items-center px-2 py-2.5"
            >
              <span className="flex items-center gap-1 text-[13px] font-bold text-[#171614]">
                <IconScroll className="h-3.5 w-3.5 text-[#171614]" />
                召唤一次
              </span>
              <span className="mt-0.5 tabular-nums text-[10px] font-medium text-[#4B453C]">
                1 {pool.ticketItemName} / {pool.singleCostJade} 仙玉
              </span>
            </button>

            <button
              type="button"
              onClick={() => startSummon(poolId, 10)}
              className="btn-chop-cinnabar flex flex-col items-center px-2 py-2.5"
            >
              <span className="flex items-center gap-1 text-[13px] font-bold">
                <IconTalisman className="h-3.5 w-3.5" />
                十连启阵
              </span>
              <span className="mt-0.5 tabular-nums text-[10px] font-medium text-[#FAF7F0]/90">
                10 {pool.ticketItemName} / {pool.tenCostJade} 仙玉
              </span>
            </button>
          </div>

          {/* 跳过画符开关 & 抽卡记录入口 */}
          <div className="mt-2.5 flex w-full items-center justify-between gap-2 px-0.5 text-[11px]">
            <label className="inline-flex cursor-pointer items-center gap-1.5 select-none text-[#4B453C] hover:text-[#171614]">
              <input
                type="checkbox"
                checked={skipDraw}
                onChange={(e) => {
                  playTap();
                  setSkipDraw(e.target.checked);
                }}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className={`flex h-4 w-4 items-center justify-center rounded-[5px] border transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#C62F24] ${
                  skipDraw
                    ? 'border-[#8D1D15] bg-[#C62F24] text-[#FAF7F0]'
                    : 'border-[#171614]/28 bg-[#FAF7F0] text-transparent'
                }`}
              >
                <IconCheck className="h-2.5 w-2.5" />
              </span>
              <span className="font-medium">跳过画符动画</span>
            </label>

            <button
              type="button"
              onClick={() => {
                playTap();
                setHistoryOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-[7px] border border-[#171614]/18 bg-[#FAF7F0] px-2 py-1 text-[11px] font-medium text-[#4B453C] transition-colors hover:bg-[#EDE6D8] hover:text-[#171614] active:scale-[0.97]"
            >
              <IconBook className="h-3.5 w-3.5 text-[#171614]" />
              <span>抽卡记录</span>
              {save.gacha.totalPulls > 0 ? (
                <span className="tabular-nums text-[10px] text-[#6A6256]">
                  ({save.gacha.totalPulls})
                </span>
              ) : null}
            </button>
          </div>
        </div>
      </section>

      {/* 眉批细线保底规则 */}
      <footer className="border-t border-[#171614]/14 px-1 pt-2.5 text-[11px] leading-relaxed text-[#4B453C]">
        <IconSpark className="mr-1 -mt-0.5 inline h-3 w-3 text-[#B4251B]" />
        <span className="font-display mr-1.5 font-bold text-[#171614]">保底规则</span>
        <span>
          十连必出 SR 或以上；第 {softPityMark} 抽起进入软保底递增，第 {pool.hardPity} 抽必出 SSR / SP；重复神兽自动转化为星魂碎片，用于白→蓝→紫→金→红→彩星进阶。
        </span>
      </footer>

      {/* 心愿单弹窗 */}
      <WishlistModal open={wishlistOpen} onClose={() => setWishlistOpen(false)} />

      {/* 抽卡记录弹窗 */}
      <GachaHistoryModal open={historyOpen} onClose={() => setHistoryOpen(false)} />

      {/* 画符启阵演出 */}
      {session && session.phase === 'draw' ? (
        <TalismanDrawOverlay
          key={`draw-${session.seq}`}
          highestRarity={session.highestRarity}
          poolName={GACHA_POOLS[session.poolId].name}
          count={session.count}
          onComplete={handleDrawComplete}
        />
      ) : null}

      {/* 3D 翻牌开奖结果 */}
      {session && session.phase === 'result' ? (
        <SummonResultOverlay
          key={`result-${session.seq}`}
          poolId={session.poolId}
          count={session.count}
          results={session.results}
          highestRarity={session.highestRarity}
          againCostLabel={againCostLabel}
          onClose={handleCloseResult}
          onPullAgain={handlePullAgain}
        />
      ) : null}
    </div>
  );
}
