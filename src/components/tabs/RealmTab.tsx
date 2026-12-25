import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { BattleArenaOverlay } from '@/components/battle/BattleArenaOverlay';
import { FolioDivider } from '@/components/common/FolioDivider';
import { SealBadge } from '@/components/common/SealBadge';
import {
  IconClose,
  IconRelic,
  IconSpark,
  IconSword,
} from '@/components/common/WoodcutIcons';
import { ArtifactForgeModal } from '@/components/realm/ArtifactForgeModal';
import {
  ARTIFACT_SETS,
  ARTIFACT_SET_MAP,
  ARTIFACT_SLOT_META,
  ARTIFACT_STAT_LABELS,
} from '@/data/artifacts';
import { RARITY_META } from '@/data/factions';
import { SPIRIT_MAP } from '@/data/spirits';
import {
  formatArtifactStatValue,
  REALM_TIERS,
} from '@/engine/artifactForge';
import { calcVipTier, formatNumber } from '@/engine/formulas';
import {
  selectFormationPower,
  useGameStore,
  type RealmRewardReceipt,
} from '@/store/useGameStore';
import type {
  ArtifactInstance,
  ArtifactSetId,
  ArtifactSlot,
  Rarity,
} from '@/types/game';
import { playTap, playUpgrade } from '@/utils/sfx';

type RealmSubTab = 'challenge' | 'bag';
type SlotFilter = 'all' | ArtifactSlot;
type SetFilter = 'all' | ArtifactSetId;

const SET_MINERAL_WASH: Record<ArtifactSetId, string> = {
  xuanyuan: '#F1E6CC',
  nvwa: '#DCECE5',
  donghuang: '#DDE7F0',
  shennong: '#F4DFDC',
  hundun: '#EDE4F5',
  pangu: '#E6E0D3',
};

const SLOT_ORDER: ArtifactSlot[] = ['seal', 'blade', 'armor', 'jade'];
const RARITY_ORDER: Record<Rarity, number> = { SP: 4, SSR: 3, SR: 2, R: 1 };
const SUBSTAT_POOL = ['暴击率', '暴伤', '攻击%', '生命%', '急速', '吸血', '防御%'];

function LockDot({ className = 'h-3 w-3' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
    >
      <rect x="5" y="10.5" width="14" height="10" rx="1.5" />
      <path d="M8.5 10.5 V7.5 A3.5 3.5 0 0 1 15.5 7.5 V10.5" />
    </svg>
  );
}

function renderRarityBadge(rarity: Rarity) {
  if (rarity === 'SP') return <SealBadge tone="cinnabar">{RARITY_META.SP.label}</SealBadge>;
  if (rarity === 'SSR') return <SealBadge tone="gold">{RARITY_META.SSR.label}</SealBadge>;
  if (rarity === 'SR') {
    return (
      <span className="inline-flex items-center justify-center rounded-[5px] border border-[#5B337A]/35 bg-[#EDE4F5] px-1.5 py-[1.5px] text-[10px] font-semibold leading-tight tracking-[0.03em] text-[#5B337A] whitespace-nowrap">
        {RARITY_META.SR.label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center justify-center rounded-[5px] border border-[#284B6E]/32 bg-[#E4ECF2] px-1.5 py-[1.5px] text-[10px] font-semibold leading-tight tracking-[0.03em] text-[#284B6E] whitespace-nowrap">
      {RARITY_META.R.label}
    </span>
  );
}

export function RealmTab() {
  const save = useGameStore((s) => s.save);
  const completeRealmVictory = useGameStore((s) => s.completeRealmVictory);
  const salvageArtifacts = useGameStore((s) => s.salvageArtifacts);
  const showToast = useGameStore((s) => s.showToast);

  const [subTab, setSubTab] = useState<RealmSubTab>('challenge');
  const [selectedTierNum, setSelectedTierNum] = useState<number>(1);
  const [focusSetId, setFocusSetId] = useState<ArtifactSetId | null>(null);
  const [battleOpen, setBattleOpen] = useState(false);
  const [battleRunKey, setBattleRunKey] = useState(0);
  const [sweepReceipt, setSweepReceipt] = useState<RealmRewardReceipt | null>(null);
  const [activeArtifactId, setActiveArtifactId] = useState<string | null>(null);

  const [slotFilter, setSlotFilter] = useState<SlotFilter>('all');
  const [setFilter, setSetFilter] = useState<SetFilter>('all');

  useEffect(() => {
    if (!sweepReceipt) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !activeArtifactId) {
        setSweepReceipt(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sweepReceipt, activeArtifactId]);

  const selectedTier =
    REALM_TIERS.find((t) => t.tier === selectedTierNum) ?? REALM_TIERS[0];
  const { totalPower } = useMemo(() => selectFormationPower(save), [save]);
  const vipTier = useMemo(
    () => calcVipTier(save.mall.totalSimulatedRmb),
    [save.mall.totalSimulatedRmb],
  );
  const sweepUnlocked = vipTier.level >= 4 || save.settings.gmMode;
  const deployedCount = save.formation.slots.filter(
    (id) => Boolean(id && save.spirits[id]),
  ).length;

  const allArtifacts = useMemo(() => {
    return Object.values(save.artifacts).sort((a, b) => {
      const rarDiff = RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity];
      if (rarDiff !== 0) return rarDiff;
      if (b.level !== a.level) return b.level - a.level;
      if (a.equippedBy && !b.equippedBy) return -1;
      if (!a.equippedBy && b.equippedBy) return 1;
      return a.setId.localeCompare(b.setId);
    });
  }, [save.artifacts]);

  const filteredArtifacts = useMemo(() => {
    return allArtifacts.filter((art) => {
      if (slotFilter !== 'all' && art.slot !== slotFilter) return false;
      if (setFilter !== 'all' && art.setId !== setFilter) return false;
      return true;
    });
  }, [allArtifacts, slotFilter, setFilter]);

  const salvageableLowIds = useMemo(() => {
    return allArtifacts
      .filter(
        (art) =>
          !art.locked &&
          !art.equippedBy &&
          (art.rarity === 'R' || art.rarity === 'SR'),
      )
      .map((art) => art.id);
  }, [allArtifacts]);

  const handleStartBattle = () => {
    if (deployedCount === 0) {
      showToast('战阵中至少需上阵 1 尊神兽');
      return;
    }
    playTap();
    setBattleRunKey((k) => k + 1);
    setBattleOpen(true);
  };

  const handleSweep = (runs: 1 | 5) => {
    if (!sweepUnlocked) {
      showToast('VIP 4 解锁扫荡（可在珍宝阁免费升 VIP，或启 GM 模式）');
      return;
    }
    const receipt = completeRealmVictory(selectedTier.tier, focusSetId, runs);
    playUpgrade();
    setSweepReceipt(receipt);
  };

  const handleBulkSalvageLow = () => {
    if (salvageableLowIds.length === 0) {
      showToast('背囊中暂无未锁且未穿戴的 R/SR 器魂');
      return;
    }
    playTap();
    salvageArtifacts(salvageableLowIds);
  };

  const powerOk = totalPower >= selectedTier.recommendedPower;

  const renderArtifactCard = (art: ArtifactInstance) => {
    const setDef = ARTIFACT_SET_MAP[art.setId];
    const slotLabel = ARTIFACT_SLOT_META[art.slot].label;
    const wearer = art.equippedBy ? SPIRIT_MAP[art.equippedBy] : undefined;
    return (
      <button
        key={art.id}
        type="button"
        onClick={() => {
          playTap();
          setActiveArtifactId(art.id);
        }}
        className="card-interactive flex flex-col justify-between rounded-[11px] border border-[#171614]/18 bg-[#FAF7F0] p-2 text-left shadow-[0_2px_8px_rgba(34,27,19,0.06)] hover:border-[#C62F24]/50"
      >
        <div className="flex w-full items-start justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <div
              className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[#171614]/18 font-display text-[15px] font-bold text-[#171614]"
              style={{ backgroundColor: SET_MINERAL_WASH[art.setId] }}
              aria-hidden="true"
            >
              {setDef.glyph}
            </div>
            <div className="min-w-0">
              <div className="font-display truncate text-[12px] font-bold text-[#171614]">
                {setDef.shortName} · {slotLabel}
              </div>
              <div className="mt-0.5 flex items-center gap-1">
                {renderRarityBadge(art.rarity)}
                <span className="tabular-nums text-[10px] font-bold text-[#B4251B]">
                  +{art.level}
                </span>
              </div>
            </div>
          </div>
          {art.locked ? (
            <span className="shrink-0 rounded-[5px] bg-[#F6E9C8] p-1 text-[#8A5C0C]" aria-label="已锁定">
              <LockDot className="h-2.5 w-2.5" />
            </span>
          ) : null}
        </div>

        <div className="mt-2 flex w-full items-baseline justify-between gap-1 border-t border-[#171614]/10 pt-1.5">
          <span className="truncate text-[10px] text-[#4B453C]">
            {ARTIFACT_STAT_LABELS[art.mainStat].label}
          </span>
          <span className="tabular-nums shrink-0 text-[12px] font-bold text-[#171614]">
            {formatArtifactStatValue(art.mainStat, art.mainValue)}
          </span>
        </div>

        <div className="mt-1 flex w-full items-center justify-between gap-1 text-[9.5px] text-[#6A6256]">
          <span className="tabular-nums">{art.substats.length} 副词条</span>
          {wearer ? (
            <span className="max-w-[78px] truncate rounded-[4px] bg-[#DCECE5] px-1 py-[0.5px] font-semibold text-[#1C634D]">
              {wearer.name}
            </span>
          ) : (
            <span className="text-[#8A8174]">未穿戴</span>
          )}
        </div>
      </button>
    );
  };

  const portalTarget =
    typeof document !== 'undefined'
      ? (document.querySelector('.phone-frame') as HTMLElement | null)
      : null;

  const sweepModalContent = sweepReceipt ? (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center p-3"
      style={{ backgroundColor: 'rgba(23,22,20,0.62)' }}
      onClick={() => setSweepReceipt(null)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="秘境扫荡战果"
        className="flex max-h-[86%] w-full flex-col overflow-hidden rounded-[14px] border border-[#171614]/22 bg-[#FAF7F0] shadow-[0_18px_42px_rgba(23,22,20,0.34)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b-[2px] border-[#C62F24] bg-gradient-to-b from-[#2A2520] to-[#171614] px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-[16px] font-bold tracking-[0.05em] text-[#FAF7F0]">
                扫荡大捷 · ×{sweepReceipt.runs}
              </h2>
              <SealBadge tone="gold">
                {REALM_TIERS.find((t) => t.tier === sweepReceipt.tier)?.name ?? `第${sweepReceipt.tier}阶`}
              </SealBadge>
            </div>
            <p className="mt-0.5 text-[10px] text-[#D8CEBC]">
              点击任意器魂可直开淬炼赌副词条
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              playTap();
              setSweepReceipt(null);
            }}
            aria-label="关闭扫荡回执"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-[#FAF7F0]/35 bg-transparent text-[#FAF7F0] transition-colors hover:border-[#C62F24] hover:bg-[#C62F24]"
          >
            <IconClose className="h-4 w-4" />
          </button>
        </div>

        <div className="scroll-pane flex-1 space-y-2.5 bg-[#FAF7F0] p-3">
          <div className="grid grid-cols-3 gap-1.5 rounded-[10px] border border-[#171614]/14 bg-[#EDE6D8] p-2 text-center tabular-nums">
            <div>
              <div className="text-[9.5px] text-[#4B453C]">淬器晶砂</div>
              <div className="mt-0.5 text-[13px] font-bold text-[#B4251B]">
                +{formatNumber(sweepReceipt.essence)}
              </div>
            </div>
            <div className="border-x border-[#171614]/12">
              <div className="text-[9.5px] text-[#4B453C]">铜钱</div>
              <div className="mt-0.5 text-[13px] font-bold text-[#171614]">
                +{formatNumber(sweepReceipt.copper)}
              </div>
            </div>
            <div>
              <div className="text-[9.5px] text-[#4B453C]">器魂收获</div>
              <div className="mt-0.5 text-[13px] font-bold text-[#1C634D]">
                +{sweepReceipt.artifacts.length} 件
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {sweepReceipt.artifacts.map((art) => {
              const liveArt = save.artifacts[art.id] ?? art;
              const removed = !save.artifacts[art.id];
              const setDef = ARTIFACT_SET_MAP[liveArt.setId];
              const slotLabel = ARTIFACT_SLOT_META[liveArt.slot].label;
              return (
                <button
                  key={art.id}
                  type="button"
                  disabled={removed}
                  onClick={() => {
                    playTap();
                    setActiveArtifactId(art.id);
                  }}
                  className={`flex flex-col rounded-[10px] border p-2 text-left transition-all ${
                    removed
                      ? 'border-[#171614]/10 bg-[#EDE6D8]/60 opacity-55'
                      : 'card-interactive border-[#171614]/18 bg-[#FAF7F0] hover:border-[#C62F24]/55'
                  }`}
                >
                  <div className="flex w-full items-center gap-1.5">
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] border border-[#171614]/16 font-display text-[14px] font-bold text-[#171614]"
                      style={{ backgroundColor: SET_MINERAL_WASH[liveArt.setId] }}
                    >
                      {setDef.glyph}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="font-display truncate text-[11px] font-bold text-[#171614]">
                        {setDef.shortName} · {slotLabel}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1">
                        {renderRarityBadge(liveArt.rarity)}
                        <span className="tabular-nums text-[9.5px] font-bold text-[#B4251B]">
                          +{liveArt.level}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-1.5 flex w-full items-baseline justify-between text-[10px]">
                    <span className="text-[#4B453C]">
                      {ARTIFACT_STAT_LABELS[liveArt.mainStat].label}
                    </span>
                    <span className="tabular-nums font-bold text-[#171614]">
                      {removed
                        ? '已分解'
                        : formatArtifactStatValue(liveArt.mainStat, liveArt.mainValue)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 border-t border-[#171614]/12 bg-[#F5F1E8] px-3 py-2.5">
          <button
            type="button"
            onClick={() => {
              playTap();
              setSweepReceipt(null);
              setSubTab('bag');
            }}
            className="btn-chop-paper flex-1 py-2 text-[11.5px]"
          >
            去器魂背囊
          </button>
          <button
            type="button"
            onClick={() => {
              playTap();
              setSweepReceipt(null);
            }}
            className="btn-chop-cinnabar flex-1 py-2 text-[11.5px]"
          >
            收下战利品
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div className="scroll-pane h-full px-3.5 py-3 space-y-3">
      {/* 头部标题 + 淬器晶砂余额 */}
      <header className="flex items-end justify-between gap-2 px-0.5">
        <div className="min-w-0">
          <h1 className="font-display text-[19px] font-bold tracking-[0.06em] text-[#171614]">
            秘境 · 上古器魂
          </h1>
          <p className="mt-0.5 text-[11px] text-[#4B453C]">
            刷专属秘境掉落器魂，强化赌随机副词条
          </p>
        </div>
        <div className="inline-flex shrink-0 items-center gap-1 rounded-[8px] border border-[#171614]/20 bg-[#FAF7F0] px-2 py-1 shadow-[0_2px_6px_rgba(34,27,19,0.05)]">
          <IconRelic className="h-3.5 w-3.5 text-[#B4251B]" />
          <span className="text-[9.5px] font-semibold text-[#4B453C]">晶砂</span>
          <span className="tabular-nums text-[12px] font-bold text-[#171614]">
            {formatNumber(save.currencies.enhanceEssence)}
          </span>
        </div>
      </header>

      {/* 双切签页：秘境挑战 | 器魂背囊 */}
      <div
        role="tablist"
        aria-label="秘境与器魂背囊"
        className="grid grid-cols-2 gap-1 rounded-[10px] border border-[#171614]/14 bg-[#EDE6D8] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'challenge'}
          onClick={() => {
            if (subTab !== 'challenge') {
              playTap();
              setSubTab('challenge');
            }
          }}
          className={`rounded-[7px] py-1.5 text-[12px] font-bold tracking-[0.06em] transition-all duration-150 ${
            subTab === 'challenge'
              ? 'bg-[#FAF7F0] text-[#B4251B] shadow-[0_2px_6px_rgba(34,27,19,0.08)]'
              : 'text-[#4B453C] hover:text-[#171614]'
          }`}
        >
          秘境挑战
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'bag'}
          onClick={() => {
            if (subTab !== 'bag') {
              playTap();
              setSubTab('bag');
            }
          }}
          className={`flex items-center justify-center gap-1 rounded-[7px] py-1.5 text-[12px] font-bold tracking-[0.06em] transition-all duration-150 ${
            subTab === 'bag'
              ? 'bg-[#FAF7F0] text-[#B4251B] shadow-[0_2px_6px_rgba(34,27,19,0.08)]'
              : 'text-[#4B453C] hover:text-[#171614]'
          }`}
        >
          <span>器魂背囊</span>
          <span className="tabular-nums rounded-[5px] bg-[#171614]/8 px-1.5 py-[0.5px] text-[10px] font-semibold">
            {allArtifacts.length}
          </span>
        </button>
      </div>

      {subTab === 'challenge' ? (
        <div className="space-y-3">
          {/* 5 阶秘境选择条 */}
          <div className="grid grid-cols-5 gap-1" role="group" aria-label="选择秘境阶数">
            {REALM_TIERS.map((tierDef) => {
              const active = tierDef.tier === selectedTier.tier;
              return (
                <button
                  key={tierDef.tier}
                  type="button"
                  onClick={() => {
                    playTap();
                    setSelectedTierNum(tierDef.tier);
                  }}
                  aria-pressed={active}
                  className={`flex flex-col items-center justify-center rounded-[9px] border px-0.5 py-1.5 text-center transition-all duration-150 active:scale-[0.96] ${
                    active
                      ? 'border-[#8D1D15] bg-gradient-to-b from-[#D53A2E] to-[#B7261C] text-[#FAF7F0] shadow-[0_3px_10px_rgba(198,47,36,0.22)]'
                      : 'border-[#171614]/16 bg-[#FAF7F0] text-[#4B453C] hover:border-[#C62F24]/45 hover:text-[#171614]'
                  }`}
                >
                  <span
                    className={`tabular-nums text-[9px] font-semibold leading-none ${
                      active ? 'text-[#F5E0DC]' : 'text-[#6A6256]'
                    }`}
                  >
                    {tierDef.tier}阶
                  </span>
                  <span className="font-display mt-1 whitespace-nowrap text-[10px] font-bold leading-none">
                    {tierDef.name}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 当前阶详情与开战操作匣 */}
          <section className="folio-frame p-3">
            <div className="relative z-[2] space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[#8D1D15]/45 bg-gradient-to-b from-[#D53A2E] to-[#B7261C] text-[#FAF7F0] shadow-[0_4px_10px_rgba(198,47,36,0.2)]">
                    <IconRelic className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h2 className="font-display truncate text-[15px] font-bold tracking-[0.04em] text-[#171614]">
                        {selectedTier.name}
                      </h2>
                      <SealBadge tone="ink">第{selectedTier.tier}阶</SealBadge>
                    </div>
                    <p className="mt-0.5 text-[10.5px] text-[#4B453C]">
                      {selectedTier.subtitle}
                    </p>
                  </div>
                </div>

                <div className="shrink-0 text-right tabular-nums">
                  <div className="text-[9px] text-[#6A6256]">推荐战力</div>
                  <div
                    className={`text-[12px] font-bold ${
                      powerOk ? 'text-[#1C634D]' : 'text-[#B4251B]'
                    }`}
                  >
                    {formatNumber(selectedTier.recommendedPower)}
                  </div>
                </div>
              </div>

              {/* 产出与掉率 */}
              <div className="rounded-[9px] border border-[#171614]/12 bg-[#F5F1E8] px-2.5 py-2 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10.5px] tabular-nums">
                  <span className="font-semibold text-[#171614]">
                    单次掉落：{selectedTier.dropCount[0]}
                    {selectedTier.dropCount[1] > selectedTier.dropCount[0]
                      ? `–${selectedTier.dropCount[1]}`
                      : ''}{' '}
                    件器魂
                  </span>
                  <span className="text-[#4B453C]">
                    晶砂 <strong className="text-[#B4251B]">+{selectedTier.essenceReward}</strong>
                    <span className="mx-1 text-[#6A6256]">·</span>
                    铜钱 <strong className="text-[#171614]">+{formatNumber(selectedTier.copperReward)}</strong>
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1 text-center tabular-nums">
                  {(['R', 'SR', 'SSR', 'SP'] as Rarity[]).map((rar) => {
                    const pct = Math.round(selectedTier.rarityRates[rar] * 100);
                    return (
                      <div
                        key={rar}
                        className="flex items-center justify-center gap-1 rounded-[6px] border border-[#171614]/10 bg-[#FAF7F0] py-1"
                      >
                        <span
                          className={`text-[9.5px] font-bold ${
                            rar === 'SP'
                              ? 'text-[#B4251B]'
                              : rar === 'SSR'
                                ? 'text-[#8A5C0C]'
                                : rar === 'SR'
                                  ? 'text-[#5B337A]'
                                  : 'text-[#284B6E]'
                          }`}
                        >
                          {rar}
                        </span>
                        <span className="text-[10px] font-semibold text-[#171614]">
                          {pct}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 6 大套装定向祈愿 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="inline-flex items-center gap-1 font-bold text-[#171614]">
                    <IconSpark className="h-3 w-3 text-[#B4251B]" />
                    <span>套装定向祈愿</span>
                  </span>
                  <span className="text-[9.5px] font-medium text-[#6A6256]">
                    {focusSetId
                      ? `掉落 60% 偏向「${ARTIFACT_SET_MAP[focusSetId].shortName}」`
                      : '随机均分全部 6 套'}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      playTap();
                      setFocusSetId(null);
                    }}
                    aria-pressed={focusSetId === null}
                    className={`rounded-[8px] border px-1.5 py-1.5 text-[10.5px] font-bold transition-all ${
                      focusSetId === null
                        ? 'border-[#171614] bg-[#171614] text-[#FAF7F0]'
                        : 'border-[#171614]/16 bg-[#FAF7F0] text-[#4B453C] hover:border-[#171614]/40'
                    }`}
                  >
                    不限
                  </button>
                  {ARTIFACT_SETS.map((setDef) => {
                    const active = focusSetId === setDef.id;
                    return (
                      <button
                        key={setDef.id}
                        type="button"
                        onClick={() => {
                          playTap();
                          setFocusSetId(active ? null : setDef.id);
                        }}
                        aria-pressed={active}
                        className={`flex items-center justify-center gap-1 rounded-[8px] border px-1 py-1.5 text-[10.5px] font-bold transition-all ${
                          active
                            ? 'border-[#9F2219] bg-[#F5E0DC] text-[#B4251B] shadow-[0_2px_6px_rgba(198,47,36,0.16)]'
                            : 'border-[#171614]/16 bg-[#FAF7F0] text-[#171614] hover:border-[#C62F24]/45'
                        }`}
                      >
                        <span
                          className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border border-[#171614]/14 font-display text-[10px]"
                          style={{ backgroundColor: SET_MINERAL_WASH[setDef.id] }}
                        >
                          {setDef.glyph}
                        </span>
                        <span className="truncate">{setDef.shortName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 双按钮：迎战秘境 + 扫荡 ×1 / ×5 */}
              <div className="space-y-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={handleStartBattle}
                  className="btn-chop-cinnabar flex w-full items-center justify-center gap-1.5 py-2.5 text-[14.5px] font-display tracking-[0.08em]"
                >
                  <IconSword className="h-4 w-4" />
                  <span>迎战秘境 · {selectedTier.name}</span>
                </button>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSweep(1)}
                    className={`flex items-center justify-center gap-1 py-1.5 text-[11.5px] tracking-[0.04em] ${
                      sweepUnlocked ? 'btn-chop-ink' : 'btn-chop-paper text-[#6A6256]'
                    }`}
                  >
                    <span>扫荡 ×1</span>
                    {!sweepUnlocked ? (
                      <span className="rounded-[4px] bg-[#EDE6D8] px-1 py-[0.5px] text-[8.5px] font-bold text-[#8A5C0C]">
                        VIP 4
                      </span>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSweep(5)}
                    className={`flex items-center justify-center gap-1 py-1.5 text-[11.5px] tracking-[0.04em] ${
                      sweepUnlocked ? 'btn-chop-ink' : 'btn-chop-paper text-[#6A6256]'
                    }`}
                  >
                    <span>扫荡 ×5</span>
                    {!sweepUnlocked ? (
                      <span className="rounded-[4px] bg-[#EDE6D8] px-1 py-[0.5px] text-[8.5px] font-bold text-[#8A5C0C]">
                        VIP 4
                      </span>
                    ) : null}
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 器魂谱录鱼尾带与温润刻线列表（保留原 6 大套装铭文） */}
          <section className="overflow-hidden rounded-[12px] border border-[#171614]/18 bg-[#FAF7F0] shadow-[0_4px_14px_rgba(34,27,19,0.08)]">
            <FolioDivider
              title="器魂谱录 · 二/四件套铭文"
              right={`${ARTIFACT_SETS.length} 卷`}
              className="border-0"
            />

            <div>
              {ARTIFACT_SETS.map((setDef) => {
                const isFocused = focusSetId === setDef.id;
                return (
                  <article
                    key={setDef.id}
                    onClick={() => {
                      playTap();
                      setFocusSetId(isFocused ? null : setDef.id);
                    }}
                    className={`flex cursor-pointer items-start gap-3 border-b border-[#171614]/12 px-3 py-2.5 transition-colors last:border-b-0 ${
                      isFocused ? 'bg-[#F5E0DC]/42' : 'hover:bg-[#F5F1E8]/70'
                    }`}
                  >
                    <div
                      className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] border border-[#171614]/18 font-display text-[20px] font-bold text-[#171614] shadow-[0_2px_6px_rgba(34,27,19,0.06)]"
                      style={{ backgroundColor: SET_MINERAL_WASH[setDef.id] }}
                      aria-hidden="true"
                    >
                      <span className="pointer-events-none absolute inset-[3px] rounded-[8px] border border-[#171614]/12" />
                      <span>{setDef.glyph}</span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="font-display text-[14px] font-bold tracking-[0.03em] text-[#171614]">
                          {setDef.name}
                        </h3>
                        <SealBadge tone="ink">{setDef.rarityHint}</SealBadge>
                        {isFocused ? (
                          <SealBadge tone="cinnabar">祈愿中</SealBadge>
                        ) : null}
                      </div>
                      <p className="mt-1 text-[11px] leading-snug tabular-nums">
                        <span className="font-bold text-[#B4251B]">2件套</span>
                        <span className="mx-1 text-[#6A6256]">·</span>
                        <span className="font-semibold text-[#171614]">
                          {setDef.twoPieceLabel}
                        </span>
                      </p>
                      <p className="mt-0.5 text-[11px] leading-snug text-[#4B453C] tabular-nums">
                        <span className="font-semibold text-[#171614]">4件套</span>
                        <span className="mx-1 text-[#6A6256]">·</span>
                        <span>{setDef.fourPieceLabel}</span>
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* 副词条细注 */}
          <footer className="flex items-start gap-1.5 border-t border-[#171614]/14 px-1 pt-2 text-[10px] leading-relaxed text-[#4B453C]">
            <IconSpark className="mt-0.5 h-3 w-3 shrink-0 text-[#B4251B]" />
            <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5">
              <span className="whitespace-nowrap">随机副词条池：</span>
              {SUBSTAT_POOL.map((stat, idx) => (
                <span key={stat} className="whitespace-nowrap">
                  {stat}
                  {idx < SUBSTAT_POOL.length - 1 ? (
                    <span className="ml-1 text-[#6A6256]">/</span>
                  ) : null}
                </span>
              ))}
            </div>
          </footer>
        </div>
      ) : (
        <div className="space-y-2.5">
          {/* 背囊顶栏：件数 + 一键分解未锁 R/SR */}
          <div className="flex items-center justify-between gap-2 rounded-[11px] border border-[#171614]/16 bg-[#FAF7F0] px-3 py-2 shadow-[0_2px_8px_rgba(34,27,19,0.05)]">
            <div className="min-w-0 tabular-nums">
              <div className="text-[11.5px] font-bold text-[#171614]">
                共藏 {allArtifacts.length} 件器魂
              </div>
              <div className="text-[10px] text-[#6A6256]">
                可拆 R/SR：{salvageableLowIds.length} 件 · 晶砂 {formatNumber(save.currencies.enhanceEssence)}
              </div>
            </div>
            <button
              type="button"
              onClick={handleBulkSalvageLow}
              disabled={salvageableLowIds.length === 0}
              className="btn-chop-paper shrink-0 px-2.5 py-1.5 text-[10.5px] font-bold whitespace-nowrap"
            >
              分解未锁 R/SR
            </button>
          </div>

          {/* 部位筛选 */}
          <div className="grid grid-cols-5 gap-1" role="group" aria-label="按部位筛选">
            {(['all', ...SLOT_ORDER] as SlotFilter[]).map((slot) => {
              const active = slotFilter === slot;
              const label = slot === 'all' ? '全部' : ARTIFACT_SLOT_META[slot].label;
              return (
                <button
                  key={slot}
                  type="button"
                  onClick={() => {
                    playTap();
                    setSlotFilter(slot);
                  }}
                  aria-pressed={active}
                  className={`rounded-[8px] border py-1 text-[10.5px] font-bold transition-colors ${
                    active
                      ? 'border-[#171614] bg-[#171614] text-[#FAF7F0]'
                      : 'border-[#171614]/16 bg-[#FAF7F0] text-[#4B453C] hover:border-[#C62F24]/45'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* 套装筛选 */}
          <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="按套装筛选">
            <button
              type="button"
              onClick={() => {
                playTap();
                setSetFilter('all');
              }}
              aria-pressed={setFilter === 'all'}
              className={`col-span-2 inline-flex items-center justify-center rounded-[7px] border px-2 py-1 text-[10px] font-bold transition-colors ${
                setFilter === 'all'
                  ? 'border-[#9F2219] bg-[#C62F24] text-[#FAF7F0]'
                  : 'border-[#171614]/16 bg-[#FAF7F0] text-[#4B453C]'
              }`}
            >
              全部套装
            </button>
            {ARTIFACT_SETS.map((setDef) => {
              const active = setFilter === setDef.id;
              return (
                <button
                  key={setDef.id}
                  type="button"
                  onClick={() => {
                    playTap();
                    setSetFilter(active ? 'all' : setDef.id);
                  }}
                  aria-pressed={active}
                  className={`inline-flex items-center justify-center gap-1 rounded-[7px] border px-1.5 py-1 text-[10px] font-bold transition-colors ${
                    active
                      ? 'border-[#9F2219] bg-[#F5E0DC] text-[#B4251B]'
                      : 'border-[#171614]/16 bg-[#FAF7F0] text-[#171614]'
                  }`}
                >
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-[3px] border border-[#171614]/18"
                    style={{ backgroundColor: SET_MINERAL_WASH[setDef.id] }}
                    aria-hidden="true"
                  />
                  <span>{setDef.shortName}</span>
                </button>
              );
            })}
          </div>

          {/* 2 列温润器魂卡网格 */}
          {filteredArtifacts.length > 0 ? (
            <div className="grid grid-cols-2 gap-2 pb-1">
              {filteredArtifacts.map(renderArtifactCard)}
            </div>
          ) : (
            <div className="folio-well space-y-2 p-5 text-center">
              <p className="font-display text-[14px] font-bold text-[#171614]">
                {allArtifacts.length === 0 ? '背囊空空如也' : '此筛选下暂无器魂'}
              </p>
              <p className="text-[11px] text-[#4B453C]">
                {allArtifacts.length === 0
                  ? '前往「秘境挑战」迎战或扫荡，即可收获上古器魂。'
                  : '可重置筛选条件，或继续刷秘境扩充收藏。'}
              </p>
              <button
                type="button"
                onClick={() => {
                  playTap();
                  if (allArtifacts.length === 0) {
                    setSubTab('challenge');
                  } else {
                    setSlotFilter('all');
                    setSetFilter('all');
                  }
                }}
                className="btn-chop-cinnabar mx-auto inline-flex px-3.5 py-1.5 text-[11px]"
              >
                {allArtifacts.length === 0 ? '前往秘境挑战' : '显示全部器魂'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* 秘境实时 5v5 战斗剧场 */}
      {battleOpen ? (
        <BattleArenaOverlay
          key={`realm-${selectedTier.tier}-${focusSetId ?? 'all'}-${battleRunKey}`}
          mode="realm"
          title={`秘境 · ${selectedTier.name}`}
          subtitle={
            focusSetId
              ? `定向祈愿：${ARTIFACT_SET_MAP[focusSetId].name}`
              : '不限套装 · 随机掉落'
          }
          enemies={selectedTier.enemies}
          realmTier={selectedTier.tier}
          realmFocusSetId={focusSetId}
          onClose={() => setBattleOpen(false)}
          onNext={() => setBattleRunKey((k) => k + 1)}
        />
      ) : null}

      {/* 扫荡战果回执弹窗 */}
      {sweepModalContent
        ? portalTarget
          ? createPortal(sweepModalContent, portalTarget)
          : sweepModalContent
        : null}

      {/* 器魂强化与穿戴弹窗（z-60 可直接叠加在扫荡回执之上） */}
      <ArtifactForgeModal
        artifactId={activeArtifactId}
        onClose={() => setActiveArtifactId(null)}
      />
    </div>
  );
}
