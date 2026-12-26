import { useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ARTIFACT_SET_MAP,
  ARTIFACT_SLOT_META,
  ARTIFACT_STAT_LABELS,
} from '@/data/artifacts';
import { RARITY_META } from '@/data/factions';
import { formatDuration, formatNumber } from '@/engine/formulas';
import type { AfkClaimReceipt } from '@/store/useGameStore';
import type { ArtifactStatKey, Rarity } from '@/types/game';
import { emitRewardFly, type FlyRewardItem } from '@/utils/rewardFlyer';
import { playTap } from '@/utils/sfx';
import { SealBadge } from '@/components/common/SealBadge';
import {
  IconChest,
  IconClock,
  IconClose,
  IconRelic,
} from '@/components/common/WoodcutIcons';

interface AfkRewardModalProps {
  receipt: AfkClaimReceipt | null;
  onClose: () => void;
}

const RARITY_PRINT_TONES: Record<
  Rarity,
  { fg: string; bg: string; border: string }
> = {
  R: { fg: '#284B6E', bg: '#E4ECF2', border: 'rgba(40, 75, 110, 0.36)' },
  SR: { fg: '#5B337A', bg: '#EDE4F5', border: 'rgba(91, 51, 122, 0.38)' },
  SSR: { fg: '#8A5C0C', bg: '#F6E9C8', border: 'rgba(138, 92, 12, 0.44)' },
  SP: { fg: '#FAF7F0', bg: '#C62F24', border: 'rgba(141, 29, 21, 0.72)' },
};

function formatArtifactMainStat(stat: ArtifactStatKey, value: number): string {
  const meta = ARTIFACT_STAT_LABELS[stat];
  const valStr = meta.isPct
    ? `${(value * 100).toFixed(1)}%`
    : `${Math.round(value).toLocaleString('zh-CN')}`;
  return `${meta.label} +${valStr}`;
}

export function AfkRewardModal({ receipt, onClose }: AfkRewardModalProps) {
  const claimBtnRef = useRef<HTMLButtonElement | null>(null);
  const emittedForRef = useRef<AfkClaimReceipt | null>(null);

  const handleClaimAndClose = useCallback(() => {
    if (receipt && emittedForRef.current !== receipt) {
      emittedForRef.current = receipt;
      const items: FlyRewardItem[] = [];
      if (receipt.copper > 0) {
        const copperCount =
          receipt.copper >= 50000
            ? 14
            : receipt.copper >= 10000
              ? 12
              : receipt.copper >= 2000
                ? 10
                : 8;
        items.push({ kind: 'copper', count: copperCount });
      }
      if (receipt.artifacts.length > 0) {
        items.push({
          kind: 'artifact',
          count: Math.min(8, Math.max(3, receipt.artifacts.length * 3)),
        });
      }
      if (items.length > 0) {
        const rect = claimBtnRef.current?.getBoundingClientRect();
        emitRewardFly({
          originX: rect ? rect.left + rect.width / 2 : undefined,
          originY: rect ? rect.top + rect.height / 2 : undefined,
          items,
        });
      }
    }
    playTap();
    onClose();
  }, [receipt, onClose]);

  useEffect(() => {
    if (!receipt) {
      emittedForRef.current = null;
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClaimAndClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [receipt, handleClaimAndClose]);

  if (!receipt) return null;

  const portalTarget =
    typeof document !== 'undefined'
      ? document.querySelector('.phone-frame')
      : null;

  const content = (
    <div
      className="absolute inset-0 z-[55] flex items-center justify-center p-3.5"
      style={{ backgroundColor: 'rgba(23, 22, 20, 0.7)' }}
      onClick={handleClaimAndClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="挂机灵箱开匣结算"
        className="relative flex max-h-[84%] w-full flex-col overflow-hidden rounded-[15px] border-[1.5px] border-[#171614]/55 bg-[#FAF7F0] p-[5px]"
        style={{
          boxShadow:
            '0 18px 44px rgba(23, 22, 20, 0.34), 0 4px 12px rgba(23, 22, 20, 0.14)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[11px] border border-[#171614]/15 bg-[#FAF7F0]">
          {/* 顶栏 */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#171614]/14 bg-[#EDE6D8] px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] border border-[#C62F24]/28 bg-[#F5E0DC] text-[#B4251B]">
                <IconChest className="h-3.5 w-3.5" />
              </span>
              <h2 className="font-display truncate text-[16px] font-bold tracking-[0.06em] text-[#171614]">
                灵箱开匣回执
              </h2>
            </div>
            <button
              type="button"
              onClick={handleClaimAndClose}
              aria-label="关闭开匣回执"
              className="btn-chop-paper flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] text-[#171614]"
            >
              <IconClose className="h-4 w-4" />
            </button>
          </div>

          <div className="scroll-pane min-h-0 flex-1 space-y-2.5 p-3">
            {/* 挂机时长与加成核验印 */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#171614]/14 bg-[#F5F1E8] px-3 py-2">
              <span className="tabular-nums inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#171614]">
                <IconClock className="h-3.5 w-3.5 text-[#B4251B]" />
                挂机 {formatDuration(receipt.clampedSeconds)}
              </span>

              <div className="flex flex-wrap items-center gap-1.5">
                {receipt.dangkangBonusActive ? (
                  <SealBadge tone="jade">当康 +15%</SealBadge>
                ) : null}
                {receipt.vipBonusPct > 0 ? (
                  <SealBadge tone="gold">VIP +{receipt.vipBonusPct}%</SealBadge>
                ) : null}
                {!receipt.dangkangBonusActive && receipt.vipBonusPct <= 0 ? (
                  <SealBadge tone="ink">基础产率</SealBadge>
                ) : null}
              </div>
            </div>

            {/* 三项资源账单 */}
            <div className="grid grid-cols-3 divide-x divide-[#D0C4AE]/80 rounded-[11px] border border-[#171614]/15 bg-[#FAF7F0] px-2 py-3 text-center">
              <div className="pr-1.5">
                <div className="text-[10px] font-medium text-[#4B453C]">铜钱</div>
                <div className="tabular-nums mt-1 text-[16px] font-bold leading-none text-[#B4251B]">
                  +{formatNumber(receipt.copper)}
                </div>
              </div>
              <div className="px-1.5">
                <div className="text-[10px] font-medium text-[#4B453C]">灵气</div>
                <div className="tabular-nums mt-1 text-[16px] font-bold leading-none text-[#1C634D]">
                  +{formatNumber(receipt.spiritExp)}
                </div>
              </div>
              <div className="pl-1.5">
                <div className="text-[10px] font-medium text-[#4B453C]">突破石</div>
                <div className="tabular-nums mt-1 text-[16px] font-bold leading-none text-[#1B4163]">
                  +{receipt.breakStone}
                </div>
              </div>
            </div>

            {/* 器魂真实掉落清单 */}
            {receipt.artifacts.length > 0 ? (
              <section className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <div className="inline-flex items-center gap-1.5">
                    <IconRelic className="h-3.5 w-3.5 text-[#8A5C0C]" />
                    <h3 className="font-display text-[13px] font-bold tracking-[0.05em] text-[#171614]">
                      掉落器魂 · {receipt.artifacts.length} 件
                    </h3>
                  </div>
                  <span className="text-[10px] text-[#6A6256]">已收入背囊</span>
                </div>

                <div className="space-y-1.5">
                  {receipt.artifacts.map((art) => {
                    const setDef = ARTIFACT_SET_MAP[art.setId];
                    const slotMeta = ARTIFACT_SLOT_META[art.slot];
                    const rarityMeta = RARITY_META[art.rarity];
                    const rTone = RARITY_PRINT_TONES[art.rarity];

                    return (
                      <div
                        key={art.id}
                        className="flex items-center justify-between gap-2 rounded-[10px] border border-[#171614]/14 bg-[#F5F1E8] px-2.5 py-2"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="font-display flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border text-[15px] font-bold leading-none"
                            style={{
                              color: rTone.fg,
                              backgroundColor: rTone.bg,
                              borderColor: rTone.border,
                            }}
                          >
                            {setDef.glyph}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-display truncate text-[12px] font-bold text-[#171614]">
                                {setDef.name}
                              </span>
                              <span className="rounded-[5px] border border-[#171614]/16 bg-[#FAF7F0] px-1 py-[0.5px] text-[9px] font-semibold text-[#4B453C]">
                                {slotMeta.label}
                              </span>
                              <span
                                className="rounded-[5px] border px-1 py-[0.5px] text-[9px] font-bold leading-tight"
                                style={{
                                  color: rTone.fg,
                                  backgroundColor: rTone.bg,
                                  borderColor: rTone.border,
                                }}
                              >
                                {rarityMeta.label}
                              </span>
                            </div>
                            <div className="tabular-nums mt-0.5 text-[10px] font-semibold text-[#1C634D]">
                              {formatArtifactMainStat(art.mainStat, art.mainValue)}
                            </div>
                          </div>
                        </div>

                        <span className="shrink-0 text-[9px] text-[#6A6256] whitespace-nowrap">
                          副词条 {art.substats.length}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            ) : (
              <div className="rounded-[9px] border border-dashed border-[#171614]/18 bg-[#F5F1E8]/65 px-3 py-2 text-center text-[10px] text-[#6A6256]">
                本次未凝结器魂（每累计 2 小时挂机可凝结 1 件）
              </div>
            )}
          </div>

          {/* 底部确认按钮 */}
          <div className="shrink-0 border-t border-[#171614]/12 bg-[#EDE6D8]/65 px-3 py-2.5">
            <button
              ref={claimBtnRef}
              type="button"
              onClick={handleClaimAndClose}
              className="btn-chop-cinnabar flex h-[40px] w-full items-center justify-center rounded-[10px] text-[14px] font-bold tracking-[0.12em] text-[#FAF7F0]"
            >
              收入囊中
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return portalTarget ? createPortal(content, portalTarget) : content;
}
