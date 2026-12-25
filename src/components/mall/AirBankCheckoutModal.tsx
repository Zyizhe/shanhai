import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ARTIFACT_SET_MAP, ARTIFACT_SLOT_META } from '@/data/artifacts';
import { SPIRIT_MAP } from '@/data/spirits';
import { formatNumber } from '@/engine/formulas';
import {
  getMallPurchaseState,
  useGameStore,
  type PurchaseReceipt,
} from '@/store/useGameStore';
import type { MallProductDef, Rarity } from '@/types/game';
import { playPaymentDing, playTap } from '@/utils/sfx';
import { SealBadge } from './../common/SealBadge';
import { SpiritCardThumb } from './../common/SpiritCardThumb';
import {
  IconCheck,
  IconClose,
  IconCoin,
  IconCrown,
  IconJade,
  IconScroll,
  IconShield,
  IconSpark,
  IconSword,
} from './../common/WoodcutIcons';

interface AirBankCheckoutModalProps {
  product: MallProductDef | null;
  onClose: () => void;
  onSuccess: (receipt: PurchaseReceipt) => void;
}

const ARTIFACT_RARITY_PREFIX: Record<Rarity, string> = {
  R: '良品',
  SR: '珍品',
  SSR: '传说',
  SP: '太古',
};

function IconBiometric({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M7.5 11.5a4.5 4.5 0 0 1 9 0v2.5" />
      <path d="M10 11.5a2 2 0 0 1 4 0v5" />
      <path d="M12 13.5v4.5" />
      <path d="M5 10.5A7 7 0 0 1 19 10.5" />
      <path d="M7.5 16.5c0 1.4.4 2.7 1.1 3.7" />
      <path d="M16.5 16.5c-.3 1.4-.9 2.7-1.8 3.6" />
    </svg>
  );
}

function IconSpinner({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      aria-hidden="true"
      className={`animate-spin ${className}`}
    >
      <circle cx="12" cy="12" r="8.5" strokeOpacity="0.28" />
      <path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5" />
    </svg>
  );
}

export function AirBankCheckoutModal({
  product,
  onClose,
  onSuccess,
}: AirBankCheckoutModalProps) {
  const save = useGameStore((s) => s.save);
  const purchaseMallProduct = useGameStore((s) => s.purchaseMallProduct);
  const showToast = useGameStore((s) => s.showToast);

  const [verifying, setVerifying] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    setVerifying(false);
    setErrorText(null);
  }, [product?.id]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!product) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !verifying) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [product, verifying, onClose]);

  if (!product) return null;

  const purchaseState = getMallPurchaseState(save, product);
  const isFirstDouble = purchaseState.isFirstDouble;
  const baseJade = product.rewards.jade ?? 0;
  const totalJade = baseJade * (isFirstDouble ? 2 : 1);
  const spiritDef = product.rewards.spiritId
    ? SPIRIT_MAP[product.rewards.spiritId]
    : undefined;
  const spiritOwned = spiritDef ? Boolean(save.spirits[spiritDef.id]) : false;
  const artifactSet = product.rewards.artifactSetId
    ? ARTIFACT_SET_MAP[product.rewards.artifactSetId]
    : undefined;
  const artifactRarity = product.rewards.artifactRarity ?? 'SSR';
  const isMonthlyCard = product.id === 'monthly_card_30';

  const handleConfirm = () => {
    if (verifying) return;
    if (!purchaseState.canBuy) {
      setErrorText(purchaseState.reason ?? '暂不可购买');
      return;
    }
    playTap();
    setErrorText(null);
    setVerifying(true);

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      const res = purchaseMallProduct(product.id);
      setVerifying(false);
      if (res.ok) {
        playPaymentDing();
        onSuccess(res.receipt);
      } else {
        setErrorText(res.error);
        showToast(res.error);
      }
    }, 320);
  };

  const portalTarget =
    typeof document !== 'undefined'
      ? document.querySelector('.phone-frame')
      : null;

  const content = (
    <div
      className="absolute inset-0 z-[55] flex items-end justify-center"
      style={{ backgroundColor: 'rgba(23, 22, 20, 0.68)' }}
      onClick={() => {
        if (!verifying) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`空气银行收银台：${product.name}`}
        className="flex max-h-[88%] w-full flex-col overflow-hidden rounded-t-[20px] border-x border-t border-[#171614]/35 bg-[#FAF7F0] text-[#171614]"
        style={{
          paddingBottom: 'calc(var(--sab, 0px) + 14px)',
          boxShadow: '0 -14px 40px rgba(23, 22, 20, 0.34)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶栏抓手 + 标题 */}
        <div className="shrink-0 border-b border-[#171614]/12 bg-[#EDE6D8] px-4 pt-2.5 pb-2.5">
          <div className="mx-auto mb-2 h-1 w-9 rounded-full bg-[#171614]/20" />
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="font-display truncate text-[15px] font-bold tracking-[0.06em] text-[#171614]">
                空气银行 · 模拟收银台
              </span>
              <SealBadge tone="cinnabar">实付 ¥0</SealBadge>
            </div>
            <button
              type="button"
              disabled={verifying}
              onClick={onClose}
              aria-label="关闭收银台"
              className="btn-chop-paper flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] text-[#171614]"
            >
              <IconClose className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 可滚动内容体 */}
        <div className="scroll-pane min-h-0 flex-1 space-y-3 px-4 py-3">
          {/* 商品名与双倍标签 */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="font-display text-[17px] font-bold leading-tight text-[#171614]">
                  {product.name}
                </h2>
                {product.badge ? (
                  <SealBadge tone="gold">{product.badge}</SealBadge>
                ) : null}
                {isFirstDouble ? (
                  <SealBadge tone="cinnabar">首充双倍 · 2× 到账</SealBadge>
                ) : null}
              </div>
              <p className="mt-1 text-[11px] leading-snug text-[#4B453C]">
                {product.subtitle}
              </p>
            </div>
            {purchaseState.dailyRemaining !== undefined ? (
              <SealBadge tone="ink" className="shrink-0">
                余{purchaseState.dailyRemaining}次
              </SealBadge>
            ) : save.settings.gmMode ? (
              <SealBadge tone="gold" className="shrink-0">
                神豪无限
              </SealBadge>
            ) : null}
          </div>

          {/* 价格核对条 */}
          <div className="folio-well flex items-center justify-between gap-3 px-3.5 py-2.5">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] text-[#6A6256]">
                <span>原价</span>
                <span className="tabular-nums line-through">
                  ¥{product.priceRmb.toFixed(2)}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-[10px] font-medium text-[#4B453C]">
                <IconCrown className="h-3 w-3 text-[#8A5C0C]" />
                <span className="tabular-nums">VIP 经验 +{product.vipExp}</span>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-medium text-[#4B453C]">
                空气银行免单特惠
              </div>
              <div className="font-display tabular-nums text-[22px] font-bold leading-tight text-[#B4251B]">
                实付 ¥0.00
              </div>
            </div>
          </div>

          {/* 奖励明细清单 */}
          <div className="folio-box overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#171614]/10 bg-[#F3ECE0] px-3 py-1.5 text-[11px] font-bold text-[#171614]">
              <span>到账明细清单</span>
              {isFirstDouble ? (
                <span className="text-[10px] font-bold text-[#B4251B]">
                  含首充双倍加成
                </span>
              ) : (
                <span className="text-[10px] font-medium text-[#6A6256]">
                  确认即入库
                </span>
              )}
            </div>

            <div className="divide-y divide-[#171614]/10">
              {spiritDef ? (
                <div className="flex items-center gap-2.5 bg-[#FBF4E4]/75 px-3 py-2.5">
                  <div className="w-[54px] shrink-0">
                    <SpiritCardThumb spirit={spiritDef} owned size="sm" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <SealBadge
                        tone={spiritDef.rarity === 'SP' ? 'cinnabar' : 'gold'}
                      >
                        {spiritDef.rarity}
                      </SealBadge>
                      <span className="font-display text-[13px] font-bold text-[#171614]">
                        {spiritDef.rarity} {spiritDef.name}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10px] text-[#4B453C]">
                      {spiritOwned
                        ? '灵册已有，自动转化为同名升星碎片 ×35'
                        : `${spiritDef.title} · ${spiritDef.archetypeTag}`}
                    </p>
                  </div>
                </div>
              ) : null}

              {artifactSet ? (
                <div className="flex items-center justify-between gap-2 bg-[#FBF4E4]/50 px-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-[#8A5C0C]/35 bg-[#F6E9C8] text-[#8A5C0C]">
                      <IconSword className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-display text-[12px] font-bold text-[#171614]">
                          {ARTIFACT_RARITY_PREFIX[artifactRarity]}
                          {artifactSet.name}
                        </span>
                        <SealBadge tone="gold">
                          {artifactRarity} {ARTIFACT_SLOT_META.blade.label}
                        </SealBadge>
                      </div>
                      <p className="text-[10px] text-[#4B453C]">
                        二件套：{artifactSet.twoPieceLabel}
                      </p>
                    </div>
                  </div>
                  <span className="tabular-nums shrink-0 text-[11px] font-bold text-[#171614]">
                    ×1
                  </span>
                </div>
              ) : null}

              {baseJade > 0 ? (
                <div className="flex items-center justify-between gap-2 px-3 py-2 text-[12px]">
                  <span className="flex min-w-0 items-center gap-2 text-[#171614]">
                    <IconJade className="h-4 w-4 shrink-0 text-[#1C634D]" />
                    <span className="font-medium">仙玉</span>
                    {isFirstDouble ? (
                      <SealBadge tone="cinnabar">首充双倍</SealBadge>
                    ) : null}
                  </span>
                  <span className="tabular-nums shrink-0 font-bold text-[#171614]">
                    {isFirstDouble ? (
                      <>
                        <span className="mr-1.5 text-[10px] font-normal text-[#6A6256] line-through">
                          {baseJade.toLocaleString('zh-CN')}
                        </span>
                        <span className="text-[#B4251B]">
                          +{totalJade.toLocaleString('zh-CN')}
                        </span>
                      </>
                    ) : (
                      `+${totalJade.toLocaleString('zh-CN')}`
                    )}
                  </span>
                </div>
              ) : null}

              {product.rewards.summonTicket ? (
                <div className="flex items-center justify-between gap-2 px-3 py-2 text-[12px]">
                  <span className="flex items-center gap-2 text-[#171614]">
                    <IconScroll className="h-4 w-4 shrink-0 text-[#B4251B]" />
                    <span className="font-medium">召灵符</span>
                  </span>
                  <span className="tabular-nums font-bold text-[#171614]">
                    +{product.rewards.summonTicket}
                  </span>
                </div>
              ) : null}

              {product.rewards.copper ? (
                <div className="flex items-center justify-between gap-2 px-3 py-2 text-[12px]">
                  <span className="flex items-center gap-2 text-[#171614]">
                    <IconCoin className="h-4 w-4 shrink-0 text-[#8A5C0C]" />
                    <span className="font-medium">铜钱</span>
                  </span>
                  <span className="tabular-nums font-bold text-[#171614]">
                    +{formatNumber(product.rewards.copper)}
                  </span>
                </div>
              ) : null}

              {product.rewards.spiritExp ? (
                <div className="flex items-center justify-between gap-2 px-3 py-2 text-[12px]">
                  <span className="flex items-center gap-2 text-[#171614]">
                    <IconSpark className="h-4 w-4 shrink-0 text-[#1C634D]" />
                    <span className="font-medium">灵气</span>
                  </span>
                  <span className="tabular-nums font-bold text-[#171614]">
                    +{formatNumber(product.rewards.spiritExp)}
                  </span>
                </div>
              ) : null}

              {product.rewards.breakStone ? (
                <div className="flex items-center justify-between gap-2 px-3 py-2 text-[12px]">
                  <span className="flex items-center gap-2 text-[#171614]">
                    <IconShield className="h-4 w-4 shrink-0 text-[#1B4163]" />
                    <span className="font-medium">突破石</span>
                  </span>
                  <span className="tabular-nums font-bold text-[#171614]">
                    +{product.rewards.breakStone}
                  </span>
                </div>
              ) : null}

              {isMonthlyCard ? (
                <div className="flex items-center justify-between gap-2 bg-[#DCECE5]/45 px-3 py-2 text-[11px] text-[#1C634D]">
                  <span className="font-medium">月卡特权延续</span>
                  <span className="tabular-nums font-bold">
                    +30 天（每日领 300 仙玉+2 符）
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          {/* 空气银行黑卡槽 */}
          <div className="rounded-[13px] border border-[#D4A853]/35 bg-gradient-to-br from-[#2B2621] via-[#1C1A17] to-[#141210] px-3.5 py-3 text-[#FAF7F0] shadow-[0_8px_20px_rgba(23,22,20,0.22)]">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                {/* 极简鎏金芯片图案 */}
                <span
                  aria-hidden="true"
                  className="flex h-7 w-9 shrink-0 items-center justify-center rounded-[5px] border border-[#E5C989]/55 bg-gradient-to-br from-[#E5C989]/35 to-[#8A5C0C]/25"
                >
                  <span className="h-3.5 w-5 rounded-[2px] border border-[#F0DFB8]/55" />
                </span>
                <div>
                  <div className="font-display text-[13px] font-bold tracking-[0.06em] text-[#F5E7C6]">
                    空气银行黑卡
                  </div>
                  <div className="tabular-nums mt-0.5 text-[10px] tracking-[0.08em] text-[#D8CEBC]">
                    尾号 ∞∞∞∞ · 余额 ∞
                  </div>
                </div>
              </div>
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#E5C989]/60 bg-[#C62F24] text-[#FAF7F0]">
                <IconCheck className="h-3 w-3" />
              </span>
            </div>

            <div className="mt-2.5 flex items-center justify-between border-t border-[#FAF7F0]/12 pt-2 text-[10px] text-[#D8CEBC]">
              <span className="flex items-center gap-1">
                <IconShield className="h-3 w-3 text-[#E5C989]" />
                免费模拟 · 零真钱扣款
              </span>
              <span className="tabular-nums font-semibold text-[#F5E7C6]">
                本期实付 ¥0.00
              </span>
            </div>
          </div>

          {errorText ? (
            <p className="rounded-[9px] border border-[#B4251B]/35 bg-[#F5E0DC] px-3 py-2 text-[11px] font-medium text-[#B4251B]">
              {errorText}
            </p>
          ) : null}
        </div>

        {/* 底部确认按钮 */}
        <div className="shrink-0 border-t border-[#171614]/12 bg-[#FAF7F0] px-4 pt-3">
          <button
            type="button"
            disabled={verifying || !purchaseState.canBuy}
            onClick={handleConfirm}
            className="btn-chop-cinnabar flex w-full items-center justify-center gap-2 py-3 text-[14px] tracking-[0.06em]"
          >
            {verifying ? (
              <>
                <IconSpinner className="h-4 w-4 text-[#FAF7F0]" />
                <span>正在向空气银行请款…</span>
              </>
            ) : (
              <>
                <IconBiometric className="h-[18px] w-[18px] text-[#FAF7F0]" />
                <span>面容 / 指纹确认白嫖</span>
              </>
            )}
          </button>
          <p className="mt-1.5 text-center text-[10px] text-[#6A6256]">
            纯前端本地记账模拟，绝不调用真实支付通道
          </p>
        </div>
      </div>
    </div>
  );

  return portalTarget ? createPortal(content, portalTarget) : content;
}
