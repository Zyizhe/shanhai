import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { VIP_TIERS } from '@/data/mall';
import {
  calcVipTier,
  calcWalletSavings,
  formatNumber,
  getNextVipTier,
} from '@/engine/formulas';
import { useGameStore } from '@/store/useGameStore';
import { playTap } from '@/utils/sfx';
import { SealBadge } from './../common/SealBadge';
import { IconCheck, IconClose, IconCrown } from './../common/WoodcutIcons';

interface VipPrivilegeModalProps {
  open: boolean;
  onClose: () => void;
}

export function VipPrivilegeModal({ open, onClose }: VipPrivilegeModalProps) {
  const totalSimulatedRmb = useGameStore((s) => s.save.mall.totalSimulatedRmb);
  const currentRowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        playTap();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const id = window.setTimeout(() => {
      currentRowRef.current?.scrollIntoView({ block: 'center' });
    }, 60);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(id);
    };
  }, [open, onClose]);

  if (!open) return null;

  const vip = calcVipTier(totalSimulatedRmb);
  const nextVip = getNextVipTier(vip.level);
  const savings = calcWalletSavings(totalSimulatedRmb);
  const progressPct = nextVip
    ? Math.min(
        100,
        Math.max(
          0,
          Math.round(
            ((totalSimulatedRmb - vip.requiredRmb) /
              Math.max(1, nextVip.requiredRmb - vip.requiredRmb)) *
              100,
          ),
        ),
      )
    : 100;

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
        aria-label="VIP 0 至 15 特权册"
        className="relative flex max-h-[86%] w-full flex-col overflow-hidden rounded-[15px] border-[1.5px] border-[#171614]/55 bg-[#FAF7F0] p-[5px]"
        style={{
          boxShadow:
            '0 18px 44px rgba(23, 22, 20, 0.34), 0 4px 12px rgba(23, 22, 20, 0.14)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[11px] border border-[#171614]/15 bg-[#FAF7F0]">
          {/* 头部 */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#171614]/14 bg-[#EDE6D8] px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <IconCrown className="h-4 w-4 shrink-0 text-[#B4251B]" />
              <h2 className="font-display truncate text-[16px] font-bold tracking-[0.06em] text-[#171614]">
                VIP 0→15 特权册
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                playTap();
                onClose();
              }}
              aria-label="关闭特权册"
              className="btn-chop-paper flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] text-[#171614]"
            >
              <IconClose className="h-4 w-4" />
            </button>
          </div>

          {/* 当前 VIP 汇总与省钱栏 */}
          <div className="shrink-0 border-b border-[#171614]/12 bg-gradient-to-br from-[#2B2621] via-[#1C1A17] to-[#151412] px-3.5 py-3 text-[#FAF7F0]">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-display tabular-nums text-[19px] font-bold leading-none text-[#F5E7C6]">
                    VIP {vip.level}
                  </span>
                  <span className="rounded-[6px] border border-[#E5C989]/55 bg-[#FAF7F0]/10 px-2 py-0.5 text-[10px] font-bold text-[#F5E7C6]">
                    {vip.titleFrame}
                  </span>
                </div>
                <p className="mt-1 text-[10px] text-[#D8CEBC]">
                  当前挂机收益{' '}
                  <strong className="tabular-nums text-[#FAF7F0]">
                    +{vip.afkBonusPct}%
                  </strong>
                  {nextVip
                    ? ` · 距 VIP ${nextVip.level} 差 ¥${formatNumber(
                        Math.max(0, nextVip.requiredRmb - totalSimulatedRmb),
                      )}`
                    : ' · 已登鸿蒙至臻'}
                </p>
              </div>
              <SealBadge tone="cinnabar" className="shrink-0 px-2 py-1">
                实付 ¥0
              </SealBadge>
            </div>

            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#FAF7F0]/16">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#D53A2E] to-[#E5C989] transition-[width] duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="mt-2 grid grid-cols-3 divide-x divide-[#FAF7F0]/14 text-center text-[10px]">
              <div className="px-1">
                <div className="tabular-nums font-bold text-[#F5E7C6]">
                  ¥{formatNumber(totalSimulatedRmb)}
                </div>
                <div className="text-[#D8CEBC]">累计模拟</div>
              </div>
              <div className="px-1">
                <div className="tabular-nums font-bold text-[#FAF7F0]">
                  {savings.iphonesSaved} 台
                </div>
                <div className="text-[#D8CEBC]">保住 iPhone</div>
              </div>
              <div className="px-1">
                <div className="tabular-nums font-bold text-[#FAF7F0]">
                  {savings.milkTeasSaved} 杯
                </div>
                <div className="text-[#D8CEBC]">省下奶茶</div>
              </div>
            </div>
          </div>

          {/* 16 阶滚动列表 */}
          <div className="scroll-pane min-h-0 flex-1 space-y-2 p-3">
            {VIP_TIERS.map((tier) => {
              const isCurrent = tier.level === vip.level;
              const isUnlocked = totalSimulatedRmb >= tier.requiredRmb;
              const deficit = Math.max(0, tier.requiredRmb - totalSimulatedRmb);

              return (
                <div
                  key={tier.level}
                  ref={isCurrent ? currentRowRef : null}
                  className={`relative overflow-hidden rounded-[11px] border px-3 py-2.5 transition-colors ${
                    isCurrent
                      ? 'border-[#C62F24]/75 bg-[#FBF0EC] shadow-[0_3px_10px_rgba(198,47,36,0.12)]'
                      : isUnlocked
                        ? 'border-[#171614]/18 bg-[#FAF7F0]'
                        : 'border-[#171614]/12 bg-[#F1ECE2]/85'
                  }`}
                >
                  {/* 当前阶朱砂侧边标 */}
                  {isCurrent ? (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 bottom-0 left-0 w-[3.5px] bg-[#C62F24]"
                    />
                  ) : null}

                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`font-display tabular-nums text-[14px] font-bold leading-none ${
                            isCurrent
                              ? 'text-[#B4251B]'
                              : isUnlocked
                                ? 'text-[#171614]'
                                : 'text-[#4B453C]'
                          }`}
                        >
                          VIP {tier.level}
                        </span>
                        <span className="rounded-[5px] border border-[#171614]/16 bg-[#FAF7F0] px-1.5 py-[1px] text-[10px] font-semibold text-[#171614]">
                          {tier.titleFrame}
                        </span>
                        <SealBadge tone={tier.afkBonusPct > 0 ? 'gold' : 'ink'}>
                          挂机 +{tier.afkBonusPct}%
                        </SealBadge>
                      </div>
                      <div className="tabular-nums mt-1 text-[10px] text-[#6A6256]">
                        {tier.requiredRmb === 0
                          ? '初始尊阶 · 零门槛解锁'
                          : `累计模拟满 ¥${formatNumber(tier.requiredRmb)} 解锁`}
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      {isCurrent ? (
                        <SealBadge tone="cinnabar">当前尊阶</SealBadge>
                      ) : isUnlocked ? (
                        <span className="inline-flex items-center gap-1 rounded-[5px] border border-[#1C634D]/30 bg-[#DCECE5] px-1.5 py-[1.5px] text-[10px] font-semibold text-[#1C634D]">
                          <IconCheck className="h-3 w-3" />
                          已解锁
                        </span>
                      ) : (
                        <span className="tabular-nums inline-flex items-center rounded-[5px] border border-[#171614]/16 bg-[#FAF7F0] px-1.5 py-[1.5px] text-[10px] font-semibold text-[#4B453C]">
                          差 ¥{formatNumber(deficit)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 特权明细 */}
                  <ul className="mt-2 space-y-1 border-t border-[#171614]/10 pt-2">
                    {tier.perks.map((perk, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-1.5 text-[11px] leading-snug text-[#4B453C]"
                      >
                        <span
                          aria-hidden="true"
                          className={`mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full ${
                            isCurrent
                              ? 'bg-[#C62F24]'
                              : isUnlocked
                                ? 'bg-[#1C634D]'
                                : 'bg-[#6A6256]/55'
                          }`}
                        />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );

  return portalTarget ? createPortal(content, portalTarget) : content;
}
