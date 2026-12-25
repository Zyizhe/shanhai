import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SealBadge } from '@/components/common/SealBadge';
import { IconCheck, IconClose, IconSpark } from '@/components/common/WoodcutIcons';
import {
  ARTIFACT_SET_MAP,
  ARTIFACT_SLOT_META,
  ARTIFACT_STAT_LABELS,
} from '@/data/artifacts';
import { RARITY_META } from '@/data/factions';
import { SPIRIT_MAP } from '@/data/spirits';
import {
  calcArtifactEnhanceCost,
  calcArtifactSalvageYield,
  formatArtifactStatValue,
  MAX_ARTIFACT_LEVEL,
  type EnhanceMilestoneHit,
} from '@/engine/artifactForge';
import { formatNumber } from '@/engine/formulas';
import { useGameStore } from '@/store/useGameStore';
import type { ArtifactSetId, Rarity } from '@/types/game';
import { playForgeHit, playTap } from '@/utils/sfx';

const SET_MINERAL_WASH: Record<ArtifactSetId, string> = {
  xuanyuan: '#F1E6CC',
  nvwa: '#DCECE5',
  donghuang: '#DDE7F0',
  shennong: '#F4DFDC',
  hundun: '#EDE4F5',
  pangu: '#E6E0D3',
};

const RARITY_ORDER: Record<Rarity, number> = { SP: 4, SSR: 3, SR: 2, R: 1 };

function LockGlyph({ locked, className = 'h-3.5 w-3.5' }: { locked: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
    >
      <rect x="5" y="10.5" width="14" height="10" rx="1.5" />
      {locked ? (
        <path d="M8.5 10.5 V7.5 A3.5 3.5 0 0 1 15.5 7.5 V10.5" />
      ) : (
        <path d="M8.5 10.5 V7.5 A3.5 3.5 0 0 1 15 6" />
      )}
      <circle cx="12" cy="15.5" r="1.2" fill="currentColor" stroke="none" />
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

export interface ArtifactForgeModalProps {
  artifactId: string | null;
  onClose: () => void;
}

export function ArtifactForgeModal({ artifactId, onClose }: ArtifactForgeModalProps) {
  const save = useGameStore((s) => s.save);
  const enhanceArtifact = useGameStore((s) => s.enhanceArtifact);
  const equipArtifact = useGameStore((s) => s.equipArtifact);
  const unequipArtifact = useGameStore((s) => s.unequipArtifact);
  const toggleLockArtifact = useGameStore((s) => s.toggleLockArtifact);
  const salvageArtifacts = useGameStore((s) => s.salvageArtifacts);
  const showToast = useGameStore((s) => s.showToast);

  const [lastMilestone, setLastMilestone] = useState<EnhanceMilestoneHit | null>(null);
  const [shaking, setShaking] = useState(false);
  const [confirmSalvage, setConfirmSalvage] = useState(false);
  const [mainFlash, setMainFlash] = useState(false);
  const flashTimerRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);

  const artifact = artifactId ? save.artifacts[artifactId] : undefined;

  useEffect(() => {
    setLastMilestone(null);
    setConfirmSalvage(false);
  }, [artifactId]);

  useEffect(() => {
    if (!artifactId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmSalvage) {
          setConfirmSalvage(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [artifactId, confirmSalvage, onClose]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
      }
    };
  }, []);

  const ownedSpirits = useMemo(() => {
    const deployedSet = new Set(save.formation.slots.filter(Boolean) as string[]);
    return Object.values(save.spirits)
      .filter((inst) => Boolean(SPIRIT_MAP[inst.spiritId]))
      .sort((a, b) => {
        const ad = deployedSet.has(a.spiritId) ? 1 : 0;
        const bd = deployedSet.has(b.spiritId) ? 1 : 0;
        if (ad !== bd) return bd - ad;
        const ra = RARITY_ORDER[SPIRIT_MAP[a.spiritId].rarity];
        const rb = RARITY_ORDER[SPIRIT_MAP[b.spiritId].rarity];
        if (ra !== rb) return rb - ra;
        return b.level - a.level;
      });
  }, [save.formation.slots, save.spirits]);

  if (!artifactId || !artifact) return null;

  const setDef = ARTIFACT_SET_MAP[artifact.setId];
  const slotMeta = ARTIFACT_SLOT_META[artifact.slot];
  const isMaxLevel = artifact.level >= MAX_ARTIFACT_LEVEL;
  const nextIsMilestone = !isMaxLevel && (artifact.level + 1) % 3 === 0;
  const enhanceCost = calcArtifactEnhanceCost(artifact.level);
  const canAffordEnhance =
    !isMaxLevel &&
    save.currencies.copper >= enhanceCost.copper &&
    save.currencies.enhanceEssence >= enhanceCost.essence;
  const salvageYield = calcArtifactSalvageYield(artifact);
  const isLocked = Boolean(artifact.locked);
  const wearer = artifact.equippedBy ? SPIRIT_MAP[artifact.equippedBy] : undefined;
  const canSalvage = !isLocked && !artifact.equippedBy;
  const needsConfirmSalvage = artifact.rarity === 'SSR' || artifact.rarity === 'SP';

  const triggerMainFlash = () => {
    setMainFlash(true);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setMainFlash(false);
      flashTimerRef.current = null;
    }, 300);
  };

  const handleEnhance = () => {
    const res = enhanceArtifact(artifact.id);
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    const isHit = Boolean(res.milestoneHit);
    playForgeHit(isHit);
    triggerMainFlash();
    if (res.milestoneHit) {
      setLastMilestone(res.milestoneHit);
      setShaking(false);
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
      }
      window.requestAnimationFrame(() => {
        setShaking(true);
        shakeTimerRef.current = window.setTimeout(() => {
          setShaking(false);
          shakeTimerRef.current = null;
        }, 320);
      });
      const label = ARTIFACT_STAT_LABELS[res.milestoneHit.stat].label;
      const val = formatArtifactStatValue(res.milestoneHit.stat, res.milestoneHit.added);
      showToast(
        res.milestoneHit.isNew
          ? `词条命中！解锁「${label} ${val}」`
          : `词条命中！「${label}」强化 ${val}（×${res.milestoneHit.rolls}）`,
      );
    } else {
      setLastMilestone(null);
    }
  };

  const handleEquip = (spiritId: string) => {
    const targetDef = SPIRIT_MAP[spiritId];
    if (!targetDef) return;
    playTap();
    if (artifact.equippedBy === spiritId) {
      unequipArtifact(spiritId, artifact.slot);
      showToast(`已从「${targetDef.name}」卸下 ${setDef.shortName}${slotMeta.label}`);
      return;
    }
    equipArtifact(spiritId, artifact.id);
    showToast(`已为「${targetDef.name}」穿戴 ${setDef.shortName}${slotMeta.label}`);
  };

  const handleToggleLock = () => {
    playTap();
    toggleLockArtifact(artifact.id);
  };

  const executeSalvage = () => {
    const res = salvageArtifacts([artifact.id]);
    if (res.count > 0) {
      playTap();
      onClose();
    } else {
      setConfirmSalvage(false);
    }
  };

  const handleSalvageClick = () => {
    if (!canSalvage) return;
    if (needsConfirmSalvage && !confirmSalvage) {
      playTap();
      setConfirmSalvage(true);
      return;
    }
    executeSalvage();
  };

  const milestoneTicks = [3, 6, 9, 12, 15];
  const progressPct = Math.round((artifact.level / MAX_ARTIFACT_LEVEL) * 100);
  const emptySubSlots = Math.max(0, 4 - artifact.substats.length);
  const deployedSet = new Set(save.formation.slots.filter(Boolean) as string[]);

  const modal = (
    <div
      className="absolute inset-0 z-[60] flex items-center justify-center p-3"
      style={{ backgroundColor: 'rgba(23,22,20,0.62)' }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${setDef.name} ${slotMeta.label} 淬炼详情`}
        className={`flex max-h-[90%] w-full flex-col overflow-hidden rounded-[14px] border border-[#171614]/22 bg-[#FAF7F0] shadow-[0_18px_42px_rgba(23,22,20,0.34)] ${
          shaking ? 'screen-shake-sm' : ''
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部松烟黑口栏 */}
        <div className="relative z-10 flex shrink-0 items-center justify-between gap-2 border-b-[2px] border-[#C62F24] bg-gradient-to-b from-[#2A2520] to-[#171614] px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[#FAF7F0]/35 font-display text-[19px] font-bold text-[#171614] shadow-[0_2px_6px_rgba(0,0,0,0.22)]"
              style={{ backgroundColor: SET_MINERAL_WASH[artifact.setId] }}
              aria-hidden="true"
            >
              <span className="pointer-events-none absolute inset-[2.5px] rounded-[7px] border border-[#171614]/15" />
              <span>{setDef.glyph}</span>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="font-display truncate text-[16px] font-bold tracking-[0.04em] text-[#FAF7F0]">
                  {setDef.name}
                </h2>
                {renderRarityBadge(artifact.rarity)}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-[#D8CEBC]">
                <span>{slotMeta.label}</span>
                <span className="opacity-55">·</span>
                <span className="tabular-nums font-bold text-[#F6E9C8]">
                  +{artifact.level}
                  <span className="font-normal opacity-70"> / {MAX_ARTIFACT_LEVEL}</span>
                </span>
                {wearer ? (
                  <>
                    <span className="opacity-55">·</span>
                    <span className="truncate text-[#DCECE5]">{wearer.name}穿戴</span>
                  </>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleLock}
              aria-pressed={isLocked}
              aria-label={isLocked ? '解锁器魂' : '锁定器魂'}
              className={`flex h-7 items-center gap-1 rounded-[8px] border px-2 text-[10px] font-semibold transition-colors ${
                isLocked
                  ? 'border-[#D49C2A] bg-[#F6E9C8]/20 text-[#F6E9C8]'
                  : 'border-[#FAF7F0]/30 bg-transparent text-[#D8CEBC] hover:border-[#FAF7F0]/60 hover:text-[#FAF7F0]'
              }`}
            >
              <LockGlyph locked={isLocked} className="h-3.5 w-3.5" />
              <span>{isLocked ? '已锁' : '锁'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playTap();
                onClose();
              }}
              aria-label="关闭淬炼窗"
              className="flex h-7 w-7 items-center justify-center rounded-[8px] border border-[#FAF7F0]/35 bg-transparent text-[#FAF7F0] transition-colors hover:border-[#C62F24] hover:bg-[#C62F24]"
            >
              <IconClose className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 内容滚动区 */}
        <div className="scroll-pane flex-1 space-y-2.5 bg-[#FAF7F0] p-3 text-[12px]">
          {/* 主属性与淬炼刻度尺 */}
          <section className="rounded-[11px] border border-[#171614]/16 bg-[#F5F1E8] p-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <SealBadge tone="ink">主属性</SealBadge>
                <span className="font-display text-[14px] font-bold text-[#171614]">
                  {ARTIFACT_STAT_LABELS[artifact.mainStat].label}
                </span>
              </div>
              <span
                className={`tabular-nums text-[20px] font-bold leading-none transition-transform duration-200 motion-reduce:transition-none ${
                  mainFlash ? 'scale-[1.08] text-[#C62F24]' : 'text-[#B4251B]'
                }`}
              >
                {formatArtifactStatValue(artifact.mainStat, artifact.mainValue)}
              </span>
            </div>

            {/* +0 .. +15 进度尺（标记 +3/+6/+9/+12/+15 词条节点） */}
            <div className="mt-2.5">
              <div className="relative h-[6px] w-full overflow-hidden rounded-full bg-[#D8CEBC]/85">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#C62F24] to-[#E05245] transition-all duration-300 motion-reduce:transition-none"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="mt-1 flex items-center justify-between text-[9px] tabular-nums text-[#6A6256]">
                <span>+0</span>
                {milestoneTicks.map((tick) => {
                  const reached = artifact.level >= tick;
                  const isNext = artifact.level + 1 === tick;
                  return (
                    <span
                      key={tick}
                      className={`rounded-[4px] px-1 py-[0.5px] font-semibold ${
                        reached
                          ? 'bg-[#C62F24]/14 text-[#B4251B]'
                          : isNext
                            ? 'bg-[#F6E9C8] text-[#8A5C0C]'
                            : 'text-[#6A6256]'
                      }`}
                    >
                      +{tick}
                    </span>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 副词条赌运区 */}
          <section className="rounded-[11px] border border-[#171614]/16 bg-[#FAF7F0] p-2.5">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="font-display text-[13px] font-bold text-[#171614]">
                  随机副词条
                </span>
                <span className="tabular-nums text-[10px] text-[#6A6256]">
                  {artifact.substats.length} / 4
                </span>
              </div>
              <span className="text-[9.5px] font-medium text-[#6A6256]">
                逢 +3/+6/+9/+12/+15 触发
              </span>
            </div>

            <ul className="space-y-1.5">
              {artifact.substats.map((sub) => {
                const isHit = lastMilestone?.stat === sub.stat;
                return (
                  <li
                    key={sub.stat}
                    className={`flex items-center justify-between gap-2 rounded-[8px] border px-2.5 py-1.5 transition-colors duration-200 ${
                      isHit
                        ? 'border-[#C62F24]/55 bg-[#F5E0DC]'
                        : 'border-[#171614]/12 bg-[#F5F1E8]/75'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="font-semibold text-[11.5px] text-[#171614]">
                        {ARTIFACT_STAT_LABELS[sub.stat].label}
                      </span>
                      {sub.rolls > 1 ? (
                        <span className="tabular-nums inline-flex shrink-0 items-center rounded-[5px] border border-[#8A5C0C]/35 bg-[#F6E9C8] px-1.5 py-[0.5px] text-[9.5px] font-bold text-[#8A5C0C]">
                          ×{sub.rolls}
                        </span>
                      ) : null}
                      {isHit ? (
                        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-[5px] bg-[#C62F24] px-1.5 py-[0.5px] text-[9.5px] font-bold text-[#FAF7F0]">
                          词条命中！
                        </span>
                      ) : null}
                    </div>
                    <div className="tabular-nums shrink-0 text-right">
                      <span
                        className={`text-[12px] font-bold ${
                          isHit ? 'text-[#B4251B]' : 'text-[#171614]'
                        }`}
                      >
                        {formatArtifactStatValue(sub.stat, sub.value)}
                      </span>
                      {isHit && lastMilestone ? (
                        <span className="ml-1 text-[9.5px] font-bold text-[#C62F24]">
                          ({lastMilestone.isNew ? '新' : formatArtifactStatValue(lastMilestone.stat, lastMilestone.added)})
                        </span>
                      ) : null}
                    </div>
                  </li>
                );
              })}

              {Array.from({ length: emptySubSlots }).map((_, idx) => (
                <li
                  key={`empty-${idx}`}
                  className="flex items-center justify-between rounded-[8px] border border-dashed border-[#171614]/20 bg-[#FAF7F0] px-2.5 py-1.5 text-[10.5px] text-[#6A6256]"
                >
                  <span>未启封词条槽</span>
                  <span className="text-[9.5px]">淬炼满节点自动开封</span>
                </li>
              ))}
            </ul>
          </section>

          {/* 淬炼 +1 操作栏 */}
          <section className="rounded-[11px] border border-[#171614]/16 bg-[#F5F1E8]/85 p-2.5">
            {isMaxLevel ? (
              <div className="rounded-[9px] border border-[#1C634D]/28 bg-[#DCECE5] px-3 py-2 text-center text-[11.5px] font-bold text-[#1C634D]">
                已淬炼至满级 +{MAX_ARTIFACT_LEVEL} · 器魂圆满
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10.5px]">
                  <div className="flex flex-wrap items-center gap-2 tabular-nums">
                    <span
                      className={
                        save.currencies.copper >= enhanceCost.copper
                          ? 'font-semibold text-[#171614]'
                          : 'font-bold text-[#B4251B]'
                      }
                    >
                      铜钱 {formatNumber(enhanceCost.copper)}
                      <span className="ml-0.5 font-normal text-[#6A6256]">
                        /{formatNumber(save.currencies.copper)}
                      </span>
                    </span>
                    <span
                      className={
                        save.currencies.enhanceEssence >= enhanceCost.essence
                          ? 'font-semibold text-[#171614]'
                          : 'font-bold text-[#B4251B]'
                      }
                    >
                      晶砂 {formatNumber(enhanceCost.essence)}
                      <span className="ml-0.5 font-normal text-[#6A6256]">
                        /{formatNumber(save.currencies.enhanceEssence)}
                      </span>
                    </span>
                  </div>
                  {nextIsMilestone ? (
                    <SealBadge tone="cinnabar">下级必赌词条</SealBadge>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={handleEnhance}
                  disabled={!canAffordEnhance}
                  className="btn-chop-cinnabar flex w-full items-center justify-center gap-1.5 py-2.5 text-[13.5px] tracking-[0.06em]"
                >
                  <IconSpark className="h-4 w-4" />
                  <span>淬炼 +1</span>
                </button>
              </div>
            )}
          </section>

          {/* 套装铭文细注 */}
          <section className="rounded-[10px] border border-[#171614]/12 bg-[#EDE6D8]/70 px-2.5 py-2 text-[10.5px] leading-snug text-[#4B453C]">
            <div>
              <span className="font-bold text-[#B4251B]">2件套</span>
              <span className="mx-1 text-[#6A6256]">·</span>
              <span className="font-semibold text-[#171614]">{setDef.twoPieceLabel}</span>
            </div>
            <div className="mt-0.5">
              <span className="font-semibold text-[#171614]">4件套</span>
              <span className="mx-1 text-[#6A6256]">·</span>
              <span>{setDef.fourPieceLabel}</span>
            </div>
          </section>

          {/* 穿戴 / 换装 */}
          <section className="rounded-[11px] border border-[#171614]/16 bg-[#FAF7F0] p-2.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="font-display text-[13px] font-bold text-[#171614]">
                穿戴 · 换装
              </span>
              {wearer && artifact.equippedBy ? (
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    unequipArtifact(artifact.equippedBy!, artifact.slot);
                    showToast(`已从「${wearer.name}」卸下`);
                  }}
                  className="btn-chop-paper px-2 py-0.5 text-[10px]"
                >
                  卸下（{wearer.name}）
                </button>
              ) : (
                <span className="text-[10px] text-[#6A6256]">点击神兽直装</span>
              )}
            </div>

            {ownedSpirits.length === 0 ? (
              <p className="py-2 text-center text-[11px] text-[#6A6256]">暂无已收录神兽</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {ownedSpirits.map((s) => {
                  const def = SPIRIT_MAP[s.spiritId];
                  const isWearingThis = artifact.equippedBy === s.spiritId;
                  const isDeployed = deployedSet.has(s.spiritId);
                  return (
                    <button
                      key={s.spiritId}
                      type="button"
                      onClick={() => handleEquip(s.spiritId)}
                      aria-pressed={isWearingThis}
                      className={`inline-flex items-center gap-1 rounded-[8px] border px-2 py-1 text-[10.5px] font-semibold transition-all duration-150 active:scale-[0.96] ${
                        isWearingThis
                          ? 'border-[#9F2219] bg-[#C62F24] text-[#FAF7F0] shadow-[0_2px_7px_rgba(198,47,36,0.2)]'
                          : 'border-[#171614]/18 bg-[#F5F1E8] text-[#171614] hover:border-[#C62F24]/50'
                      }`}
                    >
                      {isWearingThis ? (
                        <IconCheck className="h-3 w-3 shrink-0" />
                      ) : isDeployed ? (
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#C62F24]"
                        />
                      ) : null}
                      <span>{def.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* 单件分解 */}
          <section className="rounded-[11px] border border-[#171614]/14 bg-[#EDE6D8]/75 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-[#171614]">单件分解</div>
                <p className="tabular-nums mt-0.5 text-[10px] text-[#4B453C]">
                  返还：淬器晶砂 +{salvageYield.essence} · 铜钱 +{formatNumber(salvageYield.copper)}
                </p>
              </div>
              {!confirmSalvage ? (
                <button
                  type="button"
                  disabled={!canSalvage}
                  onClick={handleSalvageClick}
                  className="btn-chop-paper shrink-0 px-2.5 py-1.5 text-[10.5px] whitespace-nowrap"
                >
                  {isLocked ? '已锁禁拆' : artifact.equippedBy ? '穿戴禁拆' : '分解器魂'}
                </button>
              ) : null}
            </div>

            {confirmSalvage ? (
              <div className="mt-2 rounded-[8px] border border-[#C62F24]/35 bg-[#F5E0DC]/75 p-2">
                <p className="text-[10.5px] font-semibold text-[#8D1D15]">
                  此为 {artifact.rarity} 珍品器魂，确认分解换取淬器晶砂 +{salvageYield.essence}？
                </p>
                <div className="mt-1.5 flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      playTap();
                      setConfirmSalvage(false);
                    }}
                    className="btn-chop-paper px-2.5 py-1 text-[10px]"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={executeSalvage}
                    className="btn-chop-cinnabar px-2.5 py-1 text-[10px]"
                  >
                    确认分解
                  </button>
                </div>
              </div>
            ) : null}
          </section>
        </div>
      </div>
    </div>
  );

  const portalTarget =
    typeof document !== 'undefined'
      ? (document.querySelector('.phone-frame') as HTMLElement | null)
      : null;

  return portalTarget ? createPortal(modal, portalTarget) : modal;
}
