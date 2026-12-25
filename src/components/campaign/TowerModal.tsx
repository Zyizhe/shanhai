import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { getTowerFloorConfig } from '@/data/chapters';
import { SPIRIT_MAP } from '@/data/spirits';
import { formatNumber } from '@/engine/formulas';
import { selectFormationPower, useGameStore } from '@/store/useGameStore';
import { playTap } from '@/utils/sfx';
import { SealBadge } from '@/components/common/SealBadge';
import { SpiritCardThumb } from '@/components/common/SpiritCardThumb';
import {
  IconClose,
  IconCoin,
  IconJade,
  IconRelic,
  IconSpark,
  IconSword,
  IconTower,
} from '@/components/common/WoodcutIcons';

interface TowerModalProps {
  open: boolean;
  onClose: () => void;
  onChallenge: (floor: number) => void;
}

export function TowerModal({ open, onClose, onChallenge }: TowerModalProps) {
  const save = useGameStore((s) => s.save);
  const showToast = useGameStore((s) => s.showToast);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        playTap();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const highestFloor = save.tower.highestFloor;
  const targetFloor = highestFloor + 1;
  const cfg = getTowerFloorConfig(targetFloor);
  const isBossFloor = targetFloor % 5 === 0;
  const nextBossFloor = Math.ceil(targetFloor / 5) * 5;
  const copperReward = 3500 + targetFloor * 650;
  const { totalPower } = selectFormationPower(save);
  const powerEnough = totalPower >= cfg.recommendedPower;

  const handleStart = () => {
    const hasAlly = save.formation.slots.some(
      (id) => Boolean(id && save.spirits[id]),
    );
    if (!hasAlly) {
      showToast('请先在灵兽谱中部署至少 1 尊出战神兽');
      return;
    }
    playTap();
    onChallenge(targetFloor);
  };

  const portalTarget =
    typeof document !== 'undefined'
      ? document.querySelector('.phone-frame')
      : null;

  const content = (
    <div
      className="absolute inset-0 z-[55] flex items-center justify-center p-3"
      style={{ backgroundColor: 'rgba(23, 22, 20, 0.7)' }}
      onClick={() => {
        playTap();
        onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="不周山无尽试炼塔"
        className="relative flex max-h-[88%] w-full flex-col overflow-hidden rounded-[15px] border-[1.5px] border-[#171614]/55 bg-[#FAF7F0] p-[5px]"
        style={{
          boxShadow:
            '0 18px 44px rgba(23, 22, 20, 0.34), 0 4px 12px rgba(23, 22, 20, 0.14)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[11px] border border-[#171614]/15 bg-[#FAF7F0]">
          {/* 头部 */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#171614]/14 bg-[#EDE6D8] px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] border border-[#1B4163]/28 bg-[#DDE7F0] text-[#1B4163]">
                <IconTower className="h-3.5 w-3.5" />
              </span>
              <h2 className="font-display truncate text-[16px] font-bold tracking-[0.06em] text-[#171614]">
                不周山无尽试炼塔
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                playTap();
                onClose();
              }}
              aria-label="关闭试炼塔"
              className="btn-chop-paper flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] text-[#171614]"
            >
              <IconClose className="h-4 w-4" />
            </button>
          </div>

          <div className="scroll-pane min-h-0 flex-1 space-y-2.5 p-3">
            {/* 纪录与当前挑战层黑墨铭牌 */}
            <div className="rounded-[12px] border border-[#171614]/80 bg-gradient-to-br from-[#2B2621] via-[#1C1A17] to-[#151412] px-3.5 py-3 text-[#FAF7F0]">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-medium tracking-[0.08em] text-[#D8CEBC]">
                    当前最高纪录
                  </div>
                  <div className="font-display tabular-nums mt-0.5 text-[22px] font-bold leading-none text-[#F5E7C6]">
                    第 {highestFloor} 层
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  {isBossFloor ? (
                    <SealBadge tone="cinnabar">逢五首领层</SealBadge>
                  ) : (
                    <span className="inline-flex items-center rounded-[5px] border border-[#E5C989]/40 bg-[#FAF7F0]/10 px-2 py-0.5 text-[10px] font-semibold text-[#F5E7C6]">
                      正在挑战 第 {targetFloor} 层
                    </span>
                  )}
                  <div className="tabular-nums mt-1.5 text-[10px] text-[#D8CEBC]">
                    {isBossFloor
                      ? '首通必掉 SSR 器魂'
                      : `距首领层差 ${nextBossFloor - targetFloor} 层`}
                  </div>
                </div>
              </div>

              <div className="mt-2.5 grid grid-cols-2 divide-x divide-[#FAF7F0]/14 border-t border-[#FAF7F0]/14 pt-2 text-[10px]">
                <div className="pr-2">
                  <span className="text-[#D8CEBC]">推荐战力</span>
                  <div className="tabular-nums mt-0.5 text-[13px] font-bold text-[#F5E7C6]">
                    {formatNumber(cfg.recommendedPower)}
                  </div>
                </div>
                <div className="pl-2.5">
                  <span className="text-[#D8CEBC]">我方战力</span>
                  <div
                    className={`tabular-nums mt-0.5 text-[13px] font-bold ${
                      powerEnough ? 'text-[#7BE5CB]' : 'text-[#F09A8E]'
                    }`}
                  >
                    {formatNumber(totalPower)}
                  </div>
                </div>
              </div>
            </div>

            {/* 敌方 5 人阵容预览 */}
            <section className="rounded-[11px] border border-[#171614]/15 bg-[#F5F1E8] px-2.5 py-2.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="font-display text-[13px] font-bold tracking-[0.05em] text-[#171614]">
                  第 {targetFloor} 层 · 守关阵容
                </h3>
                <span className="text-[10px] text-[#6A6256]">前2后3 排阵</span>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {cfg.enemies.map((enemy) => {
                  const def = SPIRIT_MAP[enemy.spiritId];
                  if (!def) return null;
                  return (
                    <div
                      key={`${enemy.slot}-${enemy.spiritId}`}
                      className="relative flex min-w-0 flex-col items-center gap-1"
                    >
                      <div className="relative w-full">
                        <SpiritCardThumb
                          spirit={def}
                          owned
                          level={enemy.level}
                          starTier={enemy.starTier}
                          size="sm"
                        />
                        {enemy.isBoss ? (
                          <span className="pointer-events-none absolute -top-1 left-1/2 z-30 -translate-x-1/2 rounded-[5px] border border-[#8D1D15]/80 bg-[#C62F24] px-1 py-[0.5px] text-[8px] font-bold leading-none text-[#FAF7F0] whitespace-nowrap">
                            首领
                          </span>
                        ) : null}
                      </div>
                      <span className="text-[9px] font-medium leading-none text-[#4B453C] whitespace-nowrap">
                        {enemy.slot < 2 ? '前排' : '后排'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 首通奖励预览 */}
            <section className="rounded-[11px] border border-[#171614]/15 bg-[#FAF7F0] px-3 py-2.5">
              <div className="flex items-center justify-between gap-2 border-b border-[#171614]/10 pb-2">
                <h3 className="font-display text-[13px] font-bold tracking-[0.05em] text-[#171614]">
                  首通奖励预览
                </h3>
                <span className="text-[10px] text-[#6A6256]">
                  第 {targetFloor} 层破关可得
                </span>
              </div>

              <div className="mt-2 grid grid-cols-3 divide-x divide-[#D0C4AE]/70 text-center">
                <div className="pr-1.5">
                  <div className="inline-flex items-center gap-1 text-[10px] text-[#4B453C]">
                    <IconJade className="h-3 w-3 text-[#8A5C0C]" />
                    <span>仙玉</span>
                  </div>
                  <div className="tabular-nums mt-0.5 text-[14px] font-bold text-[#8A5C0C]">
                    +{cfg.rewardJade}
                  </div>
                </div>
                <div className="px-1.5">
                  <div className="inline-flex items-center gap-1 text-[10px] text-[#4B453C]">
                    <IconSpark className="h-3 w-3 text-[#1B4163]" />
                    <span>突破石</span>
                  </div>
                  <div className="tabular-nums mt-0.5 text-[14px] font-bold text-[#1B4163]">
                    +{cfg.rewardBreakStone}
                  </div>
                </div>
                <div className="pl-1.5">
                  <div className="inline-flex items-center gap-1 text-[10px] text-[#4B453C]">
                    <IconCoin className="h-3 w-3 text-[#B4251B]" />
                    <span>铜钱</span>
                  </div>
                  <div className="tabular-nums mt-0.5 text-[14px] font-bold text-[#B4251B]">
                    +{formatNumber(copperReward)}
                  </div>
                </div>
              </div>

              {isBossFloor ? (
                <div className="mt-2.5 flex items-center justify-between gap-2 rounded-[9px] border border-[#C62F24]/45 bg-[#FBF0EC] px-2.5 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] border border-[#8A5C0C]/45 bg-[#F6E9C8] text-[#8A5C0C]">
                      <IconRelic className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-[#B4251B]">
                        必掉 SSR 器魂 ×1
                      </div>
                      <div className="truncate text-[10px] text-[#4B453C]">
                        随机上古六套之一，直入器魂背囊
                      </div>
                    </div>
                  </div>
                  <SealBadge tone="cinnabar" className="shrink-0">
                    逢五必掉
                  </SealBadge>
                </div>
              ) : (
                <div className="mt-2.5 flex items-center justify-between gap-2 rounded-[9px] border border-[#171614]/12 bg-[#EDE6D8]/75 px-2.5 py-1.5 text-[10px] text-[#4B453C]">
                  <span>逢 5 层首领必掉 SSR 器魂</span>
                  <span className="tabular-nums font-semibold text-[#8A5C0C] whitespace-nowrap">
                    下个重礼层：第 {nextBossFloor} 层
                  </span>
                </div>
              )}
            </section>
          </div>

          {/* 底部朱漆大印 */}
          <div className="shrink-0 border-t border-[#171614]/12 bg-[#EDE6D8]/65 px-3 py-2.5">
            <button
              type="button"
              onClick={handleStart}
              className="btn-chop-cinnabar flex h-[44px] w-full items-center justify-center gap-2 px-4 text-[#FAF7F0] ring-1 ring-inset ring-[#FAF7F0]/28"
            >
              <IconSword className="h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />
              <span className="font-display tabular-nums text-[17px] font-black tracking-[0.1em]">
                迎战第 {targetFloor} 层
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return portalTarget ? createPortal(content, portalTarget) : content;
}
