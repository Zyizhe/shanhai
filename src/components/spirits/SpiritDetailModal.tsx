import { useEffect, useRef, useState } from 'react';
import { SealBadge } from '@/components/common/SealBadge';
import {
  IconBook,
  IconCheck,
  IconClose,
  IconReset,
  IconShield,
  IconSpark,
  IconVolume,
} from '@/components/common/WoodcutIcons';
import { HoloSpiritCard3D } from '@/components/spirits/HoloSpiritCard3D';
import { SpDepthLiveCard25D } from '@/components/spirits/SpDepthLiveCard25D';
import { ZhulongLiveCard25D } from '@/components/spirits/ZhulongLiveCard25D';
import {
  ZhulongShowcaseModal,
  type ShowcaseSpId,
} from '@/components/spirits/ZhulongShowcaseModal';
import {
  ARTIFACT_SET_MAP,
  ARTIFACT_SLOT_META,
  ARTIFACT_STAT_LABELS,
} from '@/data/artifacts';
import { FACTIONS, RARITY_META, ROLE_META, STAR_META } from '@/data/factions';
import { SPIRIT_MAP } from '@/data/spirits';
import { getSpiritUltQuote } from '@/data/ultQuotes';
import { formatArtifactStatValue } from '@/engine/artifactForge';
import {
  aggregateArtifactBonuses,
  calcBreakthroughCost,
  calcLevelUpCost,
  calcResetRefund,
  calcSpiritStats,
  formatNumber,
} from '@/engine/formulas';
import { getCodexRewardJade } from '@/engine/gacha';
import { useGameStore } from '@/store/useGameStore';
import type { ArtifactSetId, ArtifactSlot, Rarity, SpiritDef, StarTier } from '@/types/game';
import { playReset, playTap, playUpgrade, unlockAudio } from '@/utils/sfx';
import { playSpiritVoice, unlockVoiceAudio } from '@/utils/voice';

const MAX_LEVEL = 240;
const STAR_ORDER: StarTier[] = [0, 1, 2, 3, 4, 5];
const ARTIFACT_SLOTS: ArtifactSlot[] = ['seal', 'blade', 'armor', 'jade'];
const RARITY_ORDER: Record<Rarity, number> = { SP: 4, SSR: 3, SR: 2, R: 1 };
const SET_MINERAL_WASH: Record<ArtifactSetId, string> = {
  xuanyuan: '#F1E6CC',
  nvwa: '#DCECE5',
  donghuang: '#DDE7F0',
  shennong: '#F4DFDC',
  hundun: '#EDE4F5',
  pangu: '#E6E0D3',
};

const STAR_PIP_STYLES: Record<StarTier, { bg: string; border: string; label: string }> = {
  0: { bg: '#FAF7F0', border: '#6A6256', label: '白' },
  1: { bg: '#2B5B8A', border: '#1B4163', label: '蓝' },
  2: { bg: '#6C3C91', border: '#4A2568', label: '紫' },
  3: { bg: '#C68C19', border: '#8A5C0C', label: '金' },
  4: { bg: '#C62F24', border: '#8D1D15', label: '红' },
  5: {
    bg: 'linear-gradient(135deg, #1C634D 0%, #D49C2A 50%, #C62F24 100%)',
    border: '#8D1D15',
    label: '彩',
  },
};

interface SpiritDetailModalProps {
  spirit: SpiritDef;
  onClose: () => void;
}

type DetailTab = 'cultivate' | 'codex';

export function SpiritDetailModal({ spirit, onClose }: SpiritDetailModalProps) {
  const save = useGameStore((s) => s.save);
  const levelUpSpirit = useGameStore((s) => s.levelUpSpirit);
  const breakthroughSpirit = useGameStore((s) => s.breakthroughSpirit);
  const ascendSpiritStar = useGameStore((s) => s.ascendSpiritStar);
  const resetSpirit = useGameStore((s) => s.resetSpirit);
  const setFormationSlot = useGameStore((s) => s.setFormationSlot);
  const toggleDeploySpirit = useGameStore((s) => s.toggleDeploySpirit);
  const equipArtifact = useGameStore((s) => s.equipArtifact);
  const unequipArtifact = useGameStore((s) => s.unequipArtifact);
  const autoEquipBestArtifacts = useGameStore((s) => s.autoEquipBestArtifacts);
  const claimCodexReward = useGameStore((s) => s.claimCodexReward);
  const showToast = useGameStore((s) => s.showToast);

  const inst = save.spirits[spirit.id];
  const isOwned = Boolean(inst);
  const [subTab, setSubTab] = useState<DetailTab>(isOwned ? 'cultivate' : 'codex');
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [activeArtSlot, setActiveArtSlot] = useState<ArtifactSlot | null>(null);
  const [showcaseOpen, setShowcaseOpen] = useState(false);
  const [statFlash, setStatFlash] = useState(false);
  const flashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showcaseOpen) {
          setShowcaseOpen(false);
        } else if (activeArtSlot) {
          setActiveArtSlot(null);
        } else if (confirmingReset) {
          setConfirmingReset(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showcaseOpen, activeArtSlot, confirmingReset, onClose]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const triggerStatFlash = () => {
    setStatFlash(true);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setStatFlash(false);
      flashTimerRef.current = null;
    }, 320);
  };

  const equippedArts = inst
    ? Object.values(inst.equippedArtifacts)
        .filter((aid): aid is string => Boolean(aid && save.artifacts[aid]))
        .map((aid) => save.artifacts[aid])
    : [];
  const artBonuses = aggregateArtifactBonuses(equippedArts);

  const stats = calcSpiritStats(
    spirit,
    inst ?? { level: 1, breakTier: 0, starTier: 0 },
    equippedArts,
  );
  const starTier = inst?.starTier ?? 0;

  // 等级 / 突破计算
  const levelCap = inst ? Math.min(MAX_LEVEL, (inst.breakTier + 1) * 20) : 20;
  const isMaxLevel = Boolean(inst && inst.level >= MAX_LEVEL);
  const needsBreakthrough = Boolean(inst && !isMaxLevel && inst.level >= levelCap);
  const nextBreakTier = inst ? inst.breakTier + 1 : 1;
  const levelCost1 = inst ? calcLevelUpCost(inst.level) : null;
  const breakCost = needsBreakthrough ? calcBreakthroughCost(nextBreakTier) : null;

  let fiveStepCount = 0;
  let fiveCostCopper = 0;
  let fiveCostExp = 0;
  if (inst && !isMaxLevel && !needsBreakthrough) {
    fiveStepCount = Math.min(5, levelCap - inst.level);
    for (let i = 0; i < fiveStepCount; i++) {
      const c = calcLevelUpCost(inst.level + i);
      fiveCostCopper += c.copper;
      fiveCostExp += c.spiritExp;
    }
  }

  const canAffordOne = Boolean(
    levelCost1 &&
      save.currencies.copper >= levelCost1.copper &&
      save.currencies.spiritExp >= levelCost1.spiritExp,
  );
  const canAffordBreak = Boolean(
    breakCost &&
      save.currencies.copper >= breakCost.copper &&
      save.currencies.breakStone >= breakCost.breakStone,
  );

  // 星级计算
  const currentStarMeta = STAR_META[starTier];
  const isMaxStar = starTier >= 5;
  const shardCost = currentStarMeta.shardCost;
  const currentShards = inst?.shards ?? 0;
  const canAscendStar = Boolean(inst && !isMaxStar && currentShards >= shardCost);
  const shardProgressPct = isMaxStar
    ? 100
    : Math.min(100, Math.round((currentShards / Math.max(1, shardCost)) * 100));

  // 编队计算
  const slots = save.formation.slots;
  const deployedIdx = slots.indexOf(spirit.id);
  const isDeployed = deployedIdx !== -1;

  // 重置返还预览
  const resetRefund = inst ? calcResetRefund(inst.level, inst.breakTier) : null;
  const canReset = Boolean(inst && (inst.level > 1 || inst.breakTier > 0));

  // 图鉴奖励
  const isCodexUnlocked = save.codex.unlockedIds.includes(spirit.id);
  const isCodexClaimed = save.codex.claimedRewardIds.includes(spirit.id);
  const canClaimCodex = isCodexUnlocked && !isCodexClaimed;
  const codexJade = getCodexRewardJade(spirit.rarity);
  const ultQuote = getSpiritUltQuote(spirit.id);

  // 等级区间进度条
  const tierFloor = inst ? inst.breakTier * 20 + 1 : 1;
  const tierSpan = Math.max(1, levelCap - tierFloor);
  const levelProgressPct = inst
    ? isMaxLevel || needsBreakthrough
      ? 100
      : Math.max(4, Math.min(100, Math.round(((inst.level - tierFloor) / tierSpan) * 100)))
    : 0;

  const handleLevelUp = (steps: 1 | 5) => {
    const res = levelUpSpirit(spirit.id, steps);
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    playUpgrade();
    triggerStatFlash();
    if (steps === 5 && res.gained > 1) {
      showToast(`「${spirit.name}」连升 ${res.gained} 级 → Lv.${res.level}`);
    }
  };

  const handleBreakthrough = () => {
    const res = breakthroughSpirit(spirit.id);
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    playUpgrade();
    triggerStatFlash();
    const newCap = Math.min(MAX_LEVEL, (res.breakTier + 1) * 20);
    showToast(`「${spirit.name}」突破第 ${res.breakTier} 境 · 上限 → ${newCap}级`);
  };

  const handleAscend = () => {
    const res = ascendSpiritStar(spirit.id);
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    playUpgrade();
    triggerStatFlash();
    showToast(`「${spirit.name}」晋升${STAR_META[res.starTier].name}`);
  };

  const handleToggleDeploy = () => {
    const res = toggleDeploySpirit(spirit.id);
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    playTap();
  };

  const handleSlotClick = (slotIdx: number) => {
    const occupantId = slots[slotIdx];
    if (occupantId === spirit.id) return;
    playTap();
    setFormationSlot(slotIdx, spirit.id);
    const posLabel = `${slotIdx < 2 ? '前排' : '后排'}${slotIdx + 1}位`;
    if (occupantId && SPIRIT_MAP[occupantId]) {
      showToast(
        isDeployed
          ? `已与「${SPIRIT_MAP[occupantId].name}」互换阵位`
          : `已替换「${SPIRIT_MAP[occupantId].name}」驻守${posLabel}`,
      );
    } else {
      showToast(`已将「${spirit.name}」编入${posLabel}`);
    }
  };

  const handleConfirmReset = () => {
    const res = resetSpirit(spirit.id);
    if (!res.ok) {
      showToast(res.error);
      setConfirmingReset(false);
      return;
    }
    playReset();
    setConfirmingReset(false);
    triggerStatFlash();
  };

  const handleClaimCodex = () => {
    const res = claimCodexReward(spirit.id);
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    playUpgrade();
  };

  return (
    <>
      <div
        className="absolute inset-0 z-50 flex items-center justify-center p-3"
        style={{ backgroundColor: 'rgba(23,22,20,0.62)' }}
        onClick={onClose}
      >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${spirit.name} 原典详卡`}
        className="flex max-h-[90%] w-full flex-col overflow-hidden rounded-[14px] border border-[#171614]/22 bg-[#FAF7F0] shadow-[0_18px_42px_rgba(23,22,20,0.34)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部松烟黑口栏 */}
        <div className="relative z-10 flex shrink-0 items-center justify-between gap-2 border-b-[2px] border-[#C62F24] bg-gradient-to-b from-[#2A2520] to-[#171614] px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-display truncate text-[18px] font-bold tracking-[0.06em] text-[#FAF7F0]">
                {spirit.name}
              </h2>
              <SealBadge
                tone={
                  spirit.rarity === 'SP'
                    ? 'cinnabar'
                    : spirit.rarity === 'SSR'
                      ? 'gold'
                      : 'ink'
                }
              >
                {RARITY_META[spirit.rarity].label}
              </SealBadge>
              {isDeployed ? (
                <span className="inline-flex shrink-0 items-center rounded-[5px] border border-[#FAF7F0]/28 bg-[#FAF7F0]/12 px-1.5 py-[1px] text-[9px] font-semibold text-[#FAF7F0] whitespace-nowrap">
                  阵中
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 truncate text-[10px] tracking-[0.04em] text-[#D8CEBC]">
              {FACTIONS[spirit.faction].name} · {ROLE_META[spirit.role].label} ·{' '}
              {spirit.archetypeTag}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {ultQuote ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (save.settings.muted) {
                    showToast('当前已总静音，可于设置中恢复语音');
                    return;
                  }
                  if (
                    save.settings.voiceEnabled === false ||
                    (save.settings.voiceVolume ?? 0.9) <= 0.001
                  ) {
                    showToast('大招语音已关闭，可于设置中开启');
                    return;
                  }
                  unlockAudio();
                  unlockVoiceAudio();
                  playSpiritVoice(spirit.id);
                  showToast(`「${ultQuote}」`);
                }}
                aria-label="试听大招配音"
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-[8px] border border-[#D4A853]/70 bg-[#3A2E1B]/90 px-2 text-[10.5px] font-bold tracking-[0.04em] text-[#F6DF9A] whitespace-nowrap transition-colors hover:border-[#F6DF9A] hover:bg-[#4E3C21] active:scale-[0.96]"
              >
                <IconVolume className="h-3.5 w-3.5 shrink-0" />
                <span>台词</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => {
                playTap();
                onClose();
              }}
              aria-label="关闭详卡"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-[#FAF7F0]/35 bg-transparent text-[#FAF7F0] transition-colors hover:border-[#C62F24] hover:bg-[#C62F24]"
            >
              <IconClose className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="scroll-pane relative z-10 flex-1 space-y-2.5 bg-[#FAF7F0] p-3 text-[12px]">
          {/* 中上：左侧 3D 倾角珠光闪卡 + 右侧紧凑水平刻线四维账表 */}
          <div className="flex items-start gap-3">
            <div className="shrink-0">
              {spirit.id === 'zhulong' || spirit.id === 'zhurong' || spirit.id === 'jumang' ? (
                <div className="flex w-[144px] flex-col items-center">
                  {spirit.id === 'zhulong' ? (
                    <ZhulongLiveCard25D
                      mode="compact"
                      owned={isOwned}
                      level={inst?.level}
                      starTier={starTier}
                      onClick={() => {
                        playTap();
                        setShowcaseOpen(true);
                      }}
                    />
                  ) : (
                    <SpDepthLiveCard25D
                      spiritId={spirit.id}
                      mode="compact"
                      owned={isOwned}
                      level={inst?.level}
                      starTier={starTier}
                      onClick={() => {
                        playTap();
                        setShowcaseOpen(true);
                      }}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      playTap();
                      setShowcaseOpen(true);
                    }}
                    className="btn-chop-cinnabar mt-1.5 inline-flex w-full items-center justify-center gap-1 py-1 text-[10px] tracking-[0.04em]"
                  >
                    <IconSpark className="h-3 w-3" />
                    <span>2.5D 典藏全屏鉴赏</span>
                  </button>
                </div>
              ) : (
                <HoloSpiritCard3D
                  spirit={spirit}
                  owned={isOwned}
                  level={inst?.level}
                  starTier={starTier}
                />
              )}
            </div>

            <div className="flex min-w-0 flex-1 flex-col justify-between pt-0.5">
              <div>
                <div className="flex items-center justify-between gap-1 border-b border-[#171614]/22 pb-1 text-[10px]">
                  <span className="truncate font-semibold text-[#4B453C]">
                    {inst
                      ? `${inst.breakTier > 0 ? `${inst.breakTier}破 · ` : ''}Lv.${inst.level}`
                      : '未收录 · 1级预览'}
                  </span>
                  <span className="shrink-0 font-bold text-[#171614] whitespace-nowrap">
                    {currentStarMeta.name}
                  </span>
                </div>

                <dl className="divide-y divide-[#D0C4AE]/70">
                  <div className="flex items-baseline justify-between py-2">
                    <dt className="text-[11px] text-[#4B453C]">生命</dt>
                    <dd
                      className={`tabular-nums text-[12.5px] font-bold transition-transform duration-200 motion-reduce:transition-none ${
                        statFlash ? 'scale-[1.06] text-[#B4251B]' : 'text-[#171614]'
                      }`}
                    >
                      {formatNumber(stats.hp)}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between py-2">
                    <dt className="text-[11px] text-[#4B453C]">攻击</dt>
                    <dd
                      className={`tabular-nums text-[12.5px] font-bold transition-transform duration-200 motion-reduce:transition-none ${
                        statFlash ? 'scale-[1.06] text-[#C62F24]' : 'text-[#B4251B]'
                      }`}
                    >
                      {formatNumber(stats.atk)}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between py-2">
                    <dt className="text-[11px] text-[#4B453C]">防御</dt>
                    <dd
                      className={`tabular-nums text-[12.5px] font-bold transition-transform duration-200 motion-reduce:transition-none ${
                        statFlash ? 'scale-[1.06] text-[#B4251B]' : 'text-[#171614]'
                      }`}
                    >
                      {formatNumber(stats.def)}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between py-2">
                    <dt className="text-[11px] text-[#4B453C]">速度</dt>
                    <dd className="tabular-nums text-[12.5px] font-bold text-[#1C634D]">
                      {stats.spd}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-1 flex items-baseline justify-between border-t border-[#171614]/22 pt-2">
                <span className="text-[10px] font-bold tracking-[0.06em] text-[#4B453C]">
                  评估战力
                </span>
                <span
                  className={`tabular-nums text-[17px] font-bold leading-none transition-transform duration-200 motion-reduce:transition-none ${
                    statFlash ? 'scale-[1.08] text-[#B4251B]' : 'text-[#171614]'
                  }`}
                >
                  {formatNumber(stats.power)}
                </span>
              </div>
            </div>
          </div>

          {/* 温润双切签：养成编队 / 山海原典 */}
          <div
            role="tablist"
            aria-label="神兽详录切签"
            className="grid grid-cols-2 gap-1 rounded-[10px] border border-[#171614]/14 bg-[#EDE6D8] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'cultivate'}
              onClick={() => {
                if (subTab !== 'cultivate') {
                  playTap();
                  setSubTab('cultivate');
                  setConfirmingReset(false);
                  setActiveArtSlot(null);
                }
              }}
              className={`rounded-[7px] py-1.5 text-[11.5px] font-bold tracking-[0.06em] transition-all duration-150 ${
                subTab === 'cultivate'
                  ? 'bg-[#FAF7F0] text-[#B4251B] shadow-[0_2px_6px_rgba(34,27,19,0.08)]'
                  : 'text-[#4B453C] hover:text-[#171614]'
              }`}
            >
              养成编队
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'codex'}
              onClick={() => {
                if (subTab !== 'codex') {
                  playTap();
                  setSubTab('codex');
                  setConfirmingReset(false);
                  setActiveArtSlot(null);
                }
              }}
              className={`relative rounded-[7px] py-1.5 text-[11.5px] font-bold tracking-[0.06em] transition-all duration-150 ${
                subTab === 'codex'
                  ? 'bg-[#FAF7F0] text-[#B4251B] shadow-[0_2px_6px_rgba(34,27,19,0.08)]'
                  : 'text-[#4B453C] hover:text-[#171614]'
              }`}
            >
              <span>山海原典</span>
              {canClaimCodex ? (
                <span
                  aria-label="可领图鉴奖励"
                  className="absolute top-1.5 right-3 h-[7px] w-[7px] rounded-full border border-[#FAF7F0] bg-[#C62F24]"
                />
              ) : null}
            </button>
          </div>

          {subTab === 'cultivate' ? (
            inst ? (
              <div className="space-y-2.5">
                {/* 1. 等级与突破 */}
                <div className="rounded-[11px] border border-[#171614]/14 bg-[#F5F1E8]/80 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-display text-[13px] font-bold text-[#171614]">
                        等级修持
                      </span>
                      <span className="tabular-nums text-[12px] font-bold text-[#B4251B]">
                        Lv.{inst.level} / {levelCap}
                      </span>
                    </div>
                    <span className="tabular-nums text-[10px] font-medium text-[#6A6256]">
                      {inst.breakTier > 0 ? `第 ${inst.breakTier} 境` : '初入山海'}
                    </span>
                  </div>

                  {/* 境界经验进度尺 */}
                  <div className="mt-1.5 h-[5px] w-full overflow-hidden rounded-full bg-[#D8CEBC]/80">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#C62F24] to-[#E05245] transition-all duration-300 motion-reduce:transition-none"
                      style={{ width: `${levelProgressPct}%` }}
                    />
                  </div>

                  {isMaxLevel ? (
                    <div className="mt-2 rounded-[8px] border border-[#1C634D]/26 bg-[#DCECE5] px-2.5 py-1.5 text-center text-[11px] font-semibold text-[#1C634D]">
                      已达满级 Lv.240 · 灵韵圆融
                    </div>
                  ) : needsBreakthrough && breakCost ? (
                    <div className="mt-2 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10.5px]">
                        <span className="text-[#4B453C]">突破消耗：</span>
                        <div className="flex items-center gap-2 tabular-nums">
                          <span
                            className={
                              save.currencies.breakStone >= breakCost.breakStone
                                ? 'font-semibold text-[#171614]'
                                : 'font-bold text-[#B4251B]'
                            }
                          >
                            突破石 {formatNumber(breakCost.breakStone)}/{formatNumber(save.currencies.breakStone)}
                          </span>
                          <span
                            className={
                              save.currencies.copper >= breakCost.copper
                                ? 'font-semibold text-[#171614]'
                                : 'font-bold text-[#B4251B]'
                            }
                          >
                            铜钱 {formatNumber(breakCost.copper)}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleBreakthrough}
                        disabled={!canAffordBreak}
                        className="btn-chop-cinnabar flex w-full items-center justify-center gap-1.5 py-2 text-[12.5px] tracking-[0.06em]"
                      >
                        <IconSpark className="h-3.5 w-3.5" />
                        <span>突破 +{nextBreakTier}</span>
                      </button>
                    </div>
                  ) : levelCost1 ? (
                    <div className="mt-2 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10.5px]">
                        <div className="flex items-center gap-2 tabular-nums">
                          <span
                            className={
                              save.currencies.copper >= levelCost1.copper
                                ? 'font-semibold text-[#171614]'
                                : 'font-bold text-[#B4251B]'
                            }
                          >
                            铜钱 {formatNumber(levelCost1.copper)}
                          </span>
                          <span
                            className={
                              save.currencies.spiritExp >= levelCost1.spiritExp
                                ? 'font-semibold text-[#171614]'
                                : 'font-bold text-[#B4251B]'
                            }
                          >
                            灵气 {formatNumber(levelCost1.spiritExp)}
                          </span>
                        </div>
                        <span className="tabular-nums text-[9.5px] text-[#6A6256]">
                          余 {formatNumber(save.currencies.copper)} / {formatNumber(save.currencies.spiritExp)}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleLevelUp(1)}
                          disabled={!canAffordOne}
                          className="btn-chop-ink py-1.5 text-[11.5px] tracking-[0.05em]"
                        >
                          升级 +1
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLevelUp(5)}
                          disabled={!canAffordOne}
                          className="btn-chop-cinnabar flex flex-col items-center justify-center py-1 text-[11.5px] leading-tight tracking-[0.05em]"
                        >
                          <span>连升 +5</span>
                          {fiveStepCount > 1 ? (
                            <span className="tabular-nums text-[8.5px] font-medium opacity-90">
                              约 {formatNumber(fiveCostCopper)}钱 · {formatNumber(fiveCostExp)}气
                            </span>
                          ) : null}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* 2. 星级进阶 */}
                <div className="rounded-[11px] border border-[#171614]/14 bg-[#F5F1E8]/80 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-[13px] font-bold text-[#171614]">
                      星级进阶
                    </span>
                    <span className="tabular-nums text-[10.5px] font-semibold text-[#4B453C]">
                      {currentStarMeta.name} · ×{currentStarMeta.mult.toFixed(2)}
                    </span>
                  </div>

                  {/* 白→蓝→紫→金→红→彩 六阶星点 */}
                  <div className="mt-2 flex items-center justify-between gap-1 px-0.5">
                    {STAR_ORDER.map((tier, idx) => {
                      const reached = tier <= starTier;
                      const current = tier === starTier;
                      const pip = STAR_PIP_STYLES[tier];
                      return (
                        <div key={tier} className="flex flex-1 items-center last:flex-none">
                          <div className="flex flex-col items-center gap-0.5">
                            <span
                              className={`flex h-4 w-4 items-center justify-center rounded-full border transition-transform ${
                                current
                                  ? 'scale-110 ring-2 ring-[#C62F24]/28'
                                  : ''
                              } ${reached ? 'opacity-100' : 'opacity-38'}`}
                              style={{
                                background: pip.bg,
                                borderColor: pip.border,
                              }}
                              aria-label={`${STAR_META[tier].name}${reached ? '（已达）' : ''}`}
                            />
                            <span
                              className={`text-[8.5px] leading-none ${
                                current
                                  ? 'font-bold text-[#171614]'
                                  : 'text-[#6A6256]'
                              }`}
                            >
                              {pip.label}
                            </span>
                          </div>
                          {idx < STAR_ORDER.length - 1 ? (
                            <span
                              aria-hidden="true"
                              className={`mx-1 mb-2.5 h-[1.5px] flex-1 rounded-full ${
                                tier < starTier ? 'bg-[#C62F24]/70' : 'bg-[#D0C4AE]'
                              }`}
                            />
                          ) : null}
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-2 flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex items-center justify-between text-[10px]">
                        <span className="text-[#4B453C]">星魂碎片</span>
                        <span className="tabular-nums font-bold text-[#171614]">
                          {isMaxStar ? '圆满' : `${currentShards} / ${shardCost}`}
                        </span>
                      </div>
                      <div className="h-[6px] w-full overflow-hidden rounded-full bg-[#D8CEBC]/80">
                        <div
                          className="h-full rounded-full transition-all duration-300 motion-reduce:transition-none"
                          style={{
                            width: `${shardProgressPct}%`,
                            background: isMaxStar
                              ? STAR_PIP_STYLES[5].bg
                              : canAscendStar
                                ? 'linear-gradient(90deg, #C62F24, #E05245)'
                                : '#8A5C0C',
                          }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleAscend}
                      disabled={!canAscendStar}
                      className={`shrink-0 px-3 py-1.5 text-[11px] tracking-[0.04em] whitespace-nowrap ${
                        canAscendStar ? 'btn-chop-cinnabar' : 'btn-chop-paper'
                      }`}
                    >
                      {isMaxStar ? '已圆满' : '升星进阶'}
                    </button>
                  </div>
                </div>

                {/* 3. 战阵部署 */}
                <div className="rounded-[11px] border border-[#171614]/14 bg-[#F5F1E8]/80 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-display text-[13px] font-bold text-[#171614]">
                        战阵部署
                      </span>
                      <span className="ml-2 text-[10.5px] font-medium text-[#4B453C]">
                        {isDeployed
                          ? `${deployedIdx < 2 ? '前排' : '后排'} · ${deployedIdx + 1} 号位`
                          : '未上阵'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleToggleDeploy}
                      className={`shrink-0 px-2.5 py-1 text-[10.5px] whitespace-nowrap ${
                        isDeployed ? 'btn-chop-paper' : 'btn-chop-ink'
                      }`}
                    >
                      {isDeployed ? '下阵' : '一键上阵'}
                    </button>
                  </div>

                  <div className="mt-2 grid grid-cols-5 gap-1">
                    {slots.map((occupantId, idx) => {
                      const occupant = occupantId ? SPIRIT_MAP[occupantId] : undefined;
                      const isSelf = occupantId === spirit.id;
                      const posTag = idx < 2 ? `前${idx + 1}` : `后${idx + 1}`;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleSlotClick(idx)}
                          aria-pressed={isSelf}
                          className={`flex flex-col items-center justify-center rounded-[8px] border px-1 py-1.5 text-center transition-all duration-150 active:scale-[0.96] ${
                            isSelf
                              ? 'border-[#9F2219] bg-gradient-to-b from-[#D53A2E] to-[#B7261C] text-[#FAF7F0] shadow-[0_2px_7px_rgba(198,47,36,0.22)]'
                              : occupant
                                ? 'border-[#171614]/22 bg-[#FAF7F0] text-[#171614] hover:border-[#C62F24]/55'
                                : 'border-dashed border-[#171614]/30 bg-[#FAF7F0]/60 text-[#6A6256] hover:border-[#C62F24]/60 hover:text-[#B4251B]'
                          }`}
                        >
                          <span
                            className={`text-[8.5px] font-semibold leading-none ${
                              isSelf ? 'text-[#F5E0DC]' : 'text-[#6A6256]'
                            }`}
                          >
                            {posTag}
                          </span>
                          <span className="font-display mt-1 max-w-full truncate text-[10.5px] font-bold leading-none">
                            {occupant
                              ? occupant.name.length > 2
                                ? occupant.name.slice(-2)
                                : occupant.name
                              : '空位'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3.5 器魂 4 槽配装与一键配装 */}
                <div className="rounded-[11px] border border-[#171614]/14 bg-[#F5F1E8]/80 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-1">
                      <span className="font-display text-[13px] font-bold text-[#171614]">
                        器魂配装
                      </span>
                      {artBonuses.activeFourPieceSets.map((sid) => (
                        <SealBadge key={`4-${sid}`} tone="cinnabar">
                          {ARTIFACT_SET_MAP[sid].shortName}4
                        </SealBadge>
                      ))}
                      {artBonuses.activeTwoPieceSets
                        .filter((sid) => !artBonuses.activeFourPieceSets.includes(sid))
                        .map((sid) => (
                          <SealBadge key={`2-${sid}`} tone="gold">
                            {ARTIFACT_SET_MAP[sid].shortName}2
                          </SealBadge>
                        ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const changed = autoEquipBestArtifacts(spirit.id);
                        if (changed > 0) {
                          playUpgrade();
                          triggerStatFlash();
                        } else {
                          playTap();
                        }
                      }}
                      className="btn-chop-ink shrink-0 px-2.5 py-1 text-[10.5px] whitespace-nowrap"
                    >
                      一键配装
                    </button>
                  </div>

                  <div className="mt-2 grid grid-cols-4 gap-1.5">
                    {ARTIFACT_SLOTS.map((slot) => {
                      const artId = inst.equippedArtifacts[slot];
                      const art = artId ? save.artifacts[artId] : undefined;
                      const slotLabel = ARTIFACT_SLOT_META[slot].label;
                      const isSelected = activeArtSlot === slot;
                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => {
                            playTap();
                            setActiveArtSlot(isSelected ? null : slot);
                          }}
                          aria-pressed={isSelected}
                          className={`flex min-h-[62px] flex-col items-center justify-center rounded-[9px] border px-1 py-1.5 text-center transition-all duration-150 active:scale-[0.96] ${
                            art
                              ? isSelected
                                ? 'border-[#9F2219] bg-[#F5E0DC]/75 shadow-[0_2px_7px_rgba(198,47,36,0.18)]'
                                : 'border-[#171614]/22 bg-[#FAF7F0] hover:border-[#C62F24]/50'
                              : isSelected
                                ? 'border-[#9F2219] bg-[#F5E0DC]/50'
                                : 'border-dashed border-[#171614]/28 bg-[#FAF7F0]/60 text-[#6A6256] hover:border-[#C62F24]/55'
                          }`}
                        >
                          <span className="text-[8.5px] font-semibold leading-none text-[#6A6256]">
                            {slotLabel}
                          </span>
                          {art ? (
                            <>
                              <span
                                className="mt-1 inline-flex items-center justify-center rounded-[5px] border border-[#171614]/15 px-1.5 py-[1px] font-display text-[10px] font-bold leading-tight text-[#171614]"
                                style={{ backgroundColor: SET_MINERAL_WASH[art.setId] }}
                              >
                                {ARTIFACT_SET_MAP[art.setId].shortName}
                              </span>
                              <span className="mt-1 tabular-nums text-[9px] font-bold leading-none text-[#B4251B]">
                                {art.rarity} · +{art.level}
                              </span>
                            </>
                          ) : (
                            <span className="mt-1.5 text-[9.5px] font-medium text-[#8A8174]">
                              未穿戴
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* 槽位轻量选择器 */}
                  {activeArtSlot ? (
                    (() => {
                      const slotLabel = ARTIFACT_SLOT_META[activeArtSlot].label;
                      const currentArtId = inst.equippedArtifacts[activeArtSlot];
                      const candidates = Object.values(save.artifacts)
                        .filter((a) => a.slot === activeArtSlot)
                        .sort((a, b) => {
                          const aSelf = a.id === currentArtId ? 1 : 0;
                          const bSelf = b.id === currentArtId ? 1 : 0;
                          if (aSelf !== bSelf) return bSelf - aSelf;
                          const rd = RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity];
                          if (rd !== 0) return rd;
                          return b.level - a.level;
                        });

                      return (
                        <div className="mt-2 rounded-[9px] border border-[#171614]/18 bg-[#FAF7F0] p-2">
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <span className="text-[10.5px] font-bold text-[#171614]">
                              选择「{slotLabel}」器魂（{candidates.length}）
                            </span>
                            <div className="flex items-center gap-1.5">
                              {currentArtId ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    playTap();
                                    unequipArtifact(spirit.id, activeArtSlot);
                                    triggerStatFlash();
                                    setActiveArtSlot(null);
                                  }}
                                  className="rounded-[6px] border border-[#C62F24]/40 bg-[#F5E0DC] px-2 py-0.5 text-[9.5px] font-bold text-[#B4251B]"
                                >
                                  卸下
                                </button>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => setActiveArtSlot(null)}
                                className="rounded-[6px] border border-[#171614]/16 bg-[#EDE6D8] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#4B453C]"
                              >
                                收起
                              </button>
                            </div>
                          </div>

                          {candidates.length === 0 ? (
                            <p className="py-2 text-center text-[10.5px] text-[#6A6256]">
                              背囊暂无「{slotLabel}」，可前往「秘境」获取
                            </p>
                          ) : (
                            <div className="max-h-[156px] space-y-1 overflow-y-auto pr-0.5">
                              {candidates.map((art) => {
                                const isCurrent = art.id === currentArtId;
                                const otherOwner =
                                  art.equippedBy && art.equippedBy !== spirit.id
                                    ? SPIRIT_MAP[art.equippedBy]
                                    : undefined;
                                return (
                                  <button
                                    key={art.id}
                                    type="button"
                                    onClick={() => {
                                      if (isCurrent) {
                                        setActiveArtSlot(null);
                                        return;
                                      }
                                      playTap();
                                      equipArtifact(spirit.id, art.id);
                                      triggerStatFlash();
                                      setActiveArtSlot(null);
                                    }}
                                    className={`flex w-full items-center justify-between gap-2 rounded-[8px] border px-2 py-1.5 text-left transition-colors ${
                                      isCurrent
                                        ? 'border-[#C62F24] bg-[#F5E0DC]/70'
                                        : 'border-[#171614]/14 bg-[#F5F1E8]/75 hover:border-[#C62F24]/50'
                                    }`}
                                  >
                                    <div className="flex min-w-0 items-center gap-1.5">
                                      <span
                                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] border border-[#171614]/16 font-display text-[12px] font-bold text-[#171614]"
                                        style={{ backgroundColor: SET_MINERAL_WASH[art.setId] }}
                                      >
                                        {ARTIFACT_SET_MAP[art.setId].glyph}
                                      </span>
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-1">
                                          <span className="font-display truncate text-[11px] font-bold text-[#171614]">
                                            {ARTIFACT_SET_MAP[art.setId].shortName}
                                          </span>
                                          <SealBadge
                                            tone={
                                              art.rarity === 'SP'
                                                ? 'cinnabar'
                                                : art.rarity === 'SSR'
                                                  ? 'gold'
                                                  : 'ink'
                                            }
                                          >
                                            {art.rarity}
                                          </SealBadge>
                                          <span className="tabular-nums text-[9.5px] font-bold text-[#B4251B]">
                                            +{art.level}
                                          </span>
                                        </div>
                                        <div className="mt-0.5 flex items-center gap-1 text-[9.5px] text-[#6A6256]">
                                          <span>{art.substats.length} 副词条</span>
                                          {isCurrent ? (
                                            <span className="font-bold text-[#B4251B]">· 穿戴中</span>
                                          ) : otherOwner ? (
                                            <span className="truncate text-[#1C634D]">
                                              · {otherOwner.name}
                                            </span>
                                          ) : null}
                                        </div>
                                      </div>
                                    </div>
                                    <span className="tabular-nums shrink-0 text-[10.5px] font-bold text-[#171614]">
                                      {ARTIFACT_STAT_LABELS[art.mainStat].label}{' '}
                                      {formatArtifactStatValue(art.mainStat, art.mainValue)}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })()
                  ) : null}
                </div>

                {/* 4. 一键无损重置 */}
                <div className="rounded-[11px] border border-[#171614]/14 bg-[#EDE6D8]/75 p-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 text-[11px] font-bold text-[#171614]">
                        <IconReset className="h-3.5 w-3.5 shrink-0 text-[#4B453C]" />
                        <span>无损归元</span>
                      </div>
                      <p className="tabular-nums mt-0.5 text-[10px] leading-snug text-[#4B453C]">
                        {canReset && resetRefund
                          ? `返还：铜钱 ${formatNumber(resetRefund.copper)} · 灵气 ${formatNumber(resetRefund.spiritExp)}${resetRefund.breakStone > 0 ? ` · 突破石 ${resetRefund.breakStone}` : ''}`
                          : '当前为 1 级初态，暂无可返还修为'}
                      </p>
                    </div>

                    {!confirmingReset ? (
                      <button
                        type="button"
                        disabled={!canReset}
                        onClick={() => {
                          playTap();
                          setConfirmingReset(true);
                        }}
                        className="btn-chop-paper shrink-0 px-2.5 py-1.5 text-[10.5px] whitespace-nowrap"
                      >
                        一键无损重置
                      </button>
                    ) : null}
                  </div>

                  {confirmingReset ? (
                    <div className="mt-2 rounded-[9px] border border-[#C62F24]/35 bg-[#F5E0DC]/72 p-2">
                      <p className="text-[10.5px] font-semibold leading-snug text-[#8D1D15]">
                        确认将「{spirit.name}」重置至 Lv.1？铜钱/灵气/突破石 100% 返还，星级与碎片保留。
                      </p>
                      <div className="mt-2 flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            playTap();
                            setConfirmingReset(false);
                          }}
                          className="btn-chop-paper px-2.5 py-1 text-[10.5px]"
                        >
                          取消
                        </button>
                        <button
                          type="button"
                          onClick={handleConfirmReset}
                          className="btn-chop-cinnabar px-3 py-1 text-[10.5px]"
                        >
                          确认归元
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="folio-well space-y-2 p-4 text-center">
                <p className="font-display text-[14px] font-bold text-[#171614]">
                  此灵尚未入册
                </p>
                <p className="text-[11px] leading-relaxed text-[#4B453C]">
                  前往「召唤」祭坛或达成珍宝阁礼遇收录「{spirit.name}」后，即可启修升级、突破、升星与编队布阵。
                </p>
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    setSubTab('codex');
                  }}
                  className="btn-chop-paper mx-auto inline-flex px-3 py-1.5 text-[11px]"
                >
                  翻阅山海原典
                </button>
              </div>
            )
          ) : (
            <div className="space-y-3">
              {/* 全局被动核验条（如当康） */}
              {spirit.globalPassive ? (
                <div className="flex items-center gap-2 rounded-[10px] border border-[#1C634D]/28 bg-[#DCECE5] px-2.5 py-1.5 text-[11px] font-semibold text-[#1C634D]">
                  <IconShield className="h-4 w-4 shrink-0" />
                  <span>{spirit.globalPassive.label}</span>
                </div>
              ) : null}

              {/* 原典古文摘录块 */}
              <div className="folio-well space-y-1.5 p-3">
                <div className="flex items-center gap-1.5 border-b border-[#171614]/14 pb-1 text-[11px] font-bold text-[#B4251B]">
                  <IconBook className="h-3.5 w-3.5 shrink-0" />
                  <span>{spirit.classicSource}</span>
                </div>
                <p className="font-display text-[14.5px] font-bold leading-relaxed text-[#171614]">
                  「{spirit.classicQuote}」
                </p>
                <p className="text-[11px] leading-relaxed text-[#4B453C]">
                  {spirit.lore}
                </p>
              </div>

              {/* 三大技能水平刻线列表 */}
              <div>
                <div className="flex items-center justify-between border-b border-[#171614]/22 pb-1 text-[11px] font-bold tracking-[0.08em] text-[#171614]">
                  <span className="font-display">神通刻录</span>
                  <span className="text-[10px] font-normal text-[#6A6256]">
                    普攻 · 大招 · 被动
                  </span>
                </div>
                <ul className="divide-y divide-[#D0C4AE]/70 border-b border-[#171614]/16">
                  {spirit.skills.map((skill) => {
                    const slotLabel =
                      skill.slot === 'basic'
                        ? '普攻'
                        : skill.slot === 'ult'
                          ? '蓄能大招'
                          : '原典被动';
                    const tone =
                      skill.slot === 'ult'
                        ? 'cinnabar'
                        : skill.slot === 'passive'
                          ? 'jade'
                          : 'ink';
                    return (
                      <li key={skill.id} className="space-y-1 py-2">
                        <div className="flex items-center gap-2">
                          <SealBadge tone={tone}>{slotLabel}</SealBadge>
                          <span className="font-display text-[13px] font-bold text-[#171614]">
                            {skill.name}
                          </span>
                        </div>
                        <p className="text-[11px] leading-relaxed text-[#4B453C]">
                          {skill.description}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* 图鉴奖励领取 */}
              <div className="pt-0.5">
                {canClaimCodex ? (
                  <button
                    type="button"
                    onClick={handleClaimCodex}
                    className="btn-chop-cinnabar flex w-full items-center justify-center gap-1.5 py-2.5 text-[12.5px] tracking-[0.05em]"
                  >
                    <IconSpark className="h-3.5 w-3.5" />
                    <span className="tabular-nums">
                      领取图鉴奖励（+{codexJade} 仙玉）
                    </span>
                  </button>
                ) : isCodexClaimed ? (
                  <div className="flex items-center justify-between rounded-[10px] border border-[#171614]/14 bg-[#EDE6D8] px-3 py-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#4B453C]">
                      <IconCheck className="h-3.5 w-3.5 text-[#1C634D]" />
                      <span className="tabular-nums">已获原典仙玉 +{codexJade}</span>
                    </span>
                    <SealBadge tone="ink">已领</SealBadge>
                  </div>
                ) : (
                  <div className="rounded-[10px] border border-dashed border-[#171614]/22 bg-[#F5F1E8] px-3 py-2 text-center text-[11px] text-[#6A6256]">
                    <span className="tabular-nums">
                      收录后可领图鉴奖励 +{codexJade} 仙玉
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      </div>

      {spirit.id === 'zhulong' || spirit.id === 'zhurong' || spirit.id === 'jumang' ? (
        <ZhulongShowcaseModal
          open={showcaseOpen}
          initialSpiritId={spirit.id as ShowcaseSpId}
          onClose={() => setShowcaseOpen(false)}
        />
      ) : null}
    </>
  );
}
