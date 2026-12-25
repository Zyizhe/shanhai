import { useState } from 'react';
import { FolioDivider } from '@/components/common/FolioDivider';
import { SealBadge } from '@/components/common/SealBadge';
import { IconCheck, IconCrown, IconSpark } from '@/components/common/WoodcutIcons';
import { AirBankCheckoutModal } from '@/components/mall/AirBankCheckoutModal';
import { PaymentCelebrationModal } from '@/components/mall/PaymentCelebrationModal';
import { VipPrivilegeModal } from '@/components/mall/VipPrivilegeModal';
import { MALL_PRODUCTS } from '@/data/mall';
import {
  calcVipTier,
  calcWalletSavings,
  formatNumber,
  getNextVipTier,
} from '@/engine/formulas';
import {
  getMallPurchaseState,
  getTodayKey,
  useGameStore,
  type PurchaseReceipt,
} from '@/store/useGameStore';
import type { MallProductDef } from '@/types/game';
import { playPaymentDing, playTap } from '@/utils/sfx';

const DAY_MS = 24 * 3600 * 1000;

export function MallTab() {
  const save = useGameStore((s) => s.save);
  const claimMonthlyCardDaily = useGameStore((s) => s.claimMonthlyCardDaily);
  const gmGrantPack = useGameStore((s) => s.gmGrantPack);

  const [now, setNow] = useState(() => Date.now());
  const [checkoutProduct, setCheckoutProduct] = useState<MallProductDef | null>(null);
  const [receipt, setReceipt] = useState<PurchaseReceipt | null>(null);
  const [vipOpen, setVipOpen] = useState(false);

  const vip = calcVipTier(save.mall.totalSimulatedRmb);
  const nextVip = getNextVipTier(vip.level);
  const savings = calcWalletSavings(save.mall.totalSimulatedRmb);
  const progressPct = nextVip
    ? Math.min(
        100,
        Math.max(
          0,
          Math.round(
            ((save.mall.totalSimulatedRmb - vip.requiredRmb) /
              Math.max(1, nextVip.requiredRmb - vip.requiredRmb)) *
              100,
          ),
        ),
      )
    : 100;

  const todayKey = getTodayKey(now);
  const monthlyActive = save.mall.monthlyCardExpireAt > now;
  const monthlyDaysLeft = monthlyActive
    ? Math.max(1, Math.ceil((save.mall.monthlyCardExpireAt - now) / DAY_MS))
    : 0;
  const monthlyClaimedToday =
    !save.settings.gmMode && save.mall.monthlyCardLastClaimDate === todayKey;

  const specialAndPass = MALL_PRODUCTS.filter((p) => p.category !== 'jade');
  const jadeProducts = MALL_PRODUCTS.filter((p) => p.category === 'jade');

  const handleOpenCheckout = (prod: MallProductDef) => {
    playTap();
    setNow(Date.now());
    setCheckoutProduct(prod);
  };

  const handleClaimMonthly = () => {
    const res = claimMonthlyCardDaily();
    if (res.ok) {
      playPaymentDing();
      setNow(Date.now());
    }
  };

  const handleGmGrant = () => {
    gmGrantPack();
    playPaymentDing();
  };

  return (
    <div className="scroll-pane h-full space-y-3 px-3.5 py-3">
      {/* 天道神豪模式横幅 */}
      {save.settings.gmMode ? (
        <section className="flex items-center justify-between gap-2 rounded-[12px] border border-[#B58428]/55 bg-gradient-to-r from-[#2B2621] via-[#1C1A17] to-[#2B201A] px-3 py-2.5 text-[#FAF7F0] shadow-[0_4px_14px_rgba(23,22,20,0.18)]">
          <div className="flex min-w-0 items-center gap-1.5">
            <IconSpark className="h-4 w-4 shrink-0 text-[#E5C989]" />
            <span className="truncate text-[11px] font-bold tracking-[0.03em] text-[#F5E7C6]">
              天道神豪无限 648 模式已启
            </span>
          </div>
          <button
            type="button"
            onClick={handleGmGrant}
            className="btn-chop-cinnabar shrink-0 whitespace-nowrap rounded-[8px] px-2.5 py-1 text-[10px] font-bold"
          >
            一键领神豪补给
          </button>
        </section>
      ) : null}

      {/* 空气银行黑卡清爽单框银票（无三重边框） + 水平核账条 + 可点击单轨 VIP 尺 */}
      <section className="overflow-hidden rounded-[13px] border border-[#171614]/22 bg-[#FAF7F0] shadow-[0_6px_20px_rgba(34,27,19,0.1)]">
        {/* 松烟黑底银票头栏 */}
        <div className="flex items-center justify-between gap-2 bg-gradient-to-br from-[#2B2621] via-[#1C1A17] to-[#151412] px-3.5 py-3 text-[#FAF7F0]">
          <div className="min-w-0">
            <h1 className="font-display text-[18px] font-bold leading-tight tracking-[0.08em] text-[#FAF7F0]">
              仙缘珍宝阁
            </h1>
            <p className="mt-0.5 text-[10px] tracking-[0.04em] text-[#D8CEBC]">
              空气银行黑卡 · 余额 ∞
            </p>
          </div>
          <SealBadge
            tone="cinnabar"
            className="shrink-0 px-2.5 py-1 text-[11px] font-bold tracking-[0.06em] tabular-nums"
          >
            实付 ¥0
          </SealBadge>
        </div>

        {/* 紧贴水平核账条（三列柔线分隔） */}
        <div className="grid grid-cols-3 divide-x divide-[#D0C4AE]/75 border-t border-[#171614]/12 bg-[#FAF7F0] py-2.5 text-center">
          <div className="px-1">
            <div className="tabular-nums text-[13px] font-bold text-[#B4251B]">
              ¥{formatNumber(save.mall.totalSimulatedRmb)}
            </div>
            <div className="mt-0.5 text-[10px] text-[#4B453C]">累计模拟</div>
          </div>
          <div className="px-1">
            <div className="tabular-nums text-[13px] font-bold text-[#171614]">
              {savings.iphonesSaved} 台
            </div>
            <div className="mt-0.5 text-[10px] text-[#4B453C]">保住 iPhone</div>
          </div>
          <div className="px-1">
            <div className="tabular-nums text-[13px] font-bold text-[#171614]">
              {savings.milkTeasSaved} 杯
            </div>
            <div className="mt-0.5 text-[10px] text-[#4B453C]">省下奶茶</div>
          </div>
        </div>

        {/* 可点击单轨 VIP 0→15 进度尺（打开特权册） */}
        <button
          type="button"
          onClick={() => {
            playTap();
            setVipOpen(true);
          }}
          className="block w-full border-t border-[#171614]/12 bg-[#EDE6D8] px-3.5 py-2.5 text-left transition-colors hover:bg-[#E7DEC9] active:bg-[#E1D6BE]"
        >
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="flex min-w-0 items-center gap-1 font-bold text-[#171614]">
              <IconCrown className="h-3.5 w-3.5 shrink-0 text-[#B4251B]" />
              <span className="truncate tabular-nums">
                VIP {vip.level} · {vip.titleFrame}
              </span>
            </span>
            <span className="shrink-0 text-[10px] font-bold text-[#B4251B]">
              查看特权 →
            </span>
          </div>

          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full border border-[#171614]/16 bg-[#FAF7F0]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#D53A2E] to-[#B7261C] transition-[width] duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="mt-1 flex items-center justify-between gap-2 text-[9px] tabular-nums text-[#6A6256]">
            <span>
              VIP {vip.level}（挂机 +{vip.afkBonusPct}%）
            </span>
            <span>
              {nextVip
                ? `距 VIP ${nextVip.level} 差 ¥${formatNumber(
                    Math.max(0, nextVip.requiredRmb - save.mall.totalSimulatedRmb),
                  )}`
                : '已达至臻满级'}
            </span>
          </div>
        </button>
      </section>

      {/* 至尊月卡生效中领俸禄条 */}
      {monthlyActive ? (
        <section className="space-y-2 rounded-[12px] border border-[#1C634D]/35 bg-[#E6F1EC] px-3 py-2.5 shadow-[0_3px_10px_rgba(28,99,77,0.08)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="font-display truncate text-[13px] font-bold text-[#1C634D]">
                山海至尊月卡
              </span>
              <SealBadge tone="jade" className="tabular-nums shrink-0">
                剩余 {monthlyDaysLeft} 天
              </SealBadge>
            </div>
            <span className="shrink-0 text-[10px] font-medium text-[#355A4E]">
              生效中
            </span>
          </div>
          {monthlyClaimedToday ? (
            <div className="inline-flex w-full items-center justify-center gap-1 rounded-[9px] border border-[#1C634D]/25 bg-[#FAF7F0] px-2.5 py-1.5 text-[11px] font-semibold text-[#6A6256]">
              <IconCheck className="h-3.5 w-3.5 text-[#1C634D]" />
              今日俸禄已领
            </div>
          ) : (
            <button
              type="button"
              onClick={handleClaimMonthly}
              className="btn-chop-cinnabar w-full rounded-[9px] px-3 py-1.5 text-[11px] font-bold"
            >
              领今日俸禄（300 仙玉+2 符）
            </button>
          )}
        </section>
      ) : null}

      {/* 仙缘特惠与成长基金 */}
      <section className="overflow-hidden rounded-[12px] border border-[#171614]/18 bg-[#FAF7F0] shadow-[0_4px_14px_rgba(34,27,19,0.08)]">
        <FolioDivider
          title="仙缘特惠与成长基金"
          right={`${specialAndPass.length} 项`}
          className="border-0"
        />
        <div>
          {specialAndPass.map((prod) => {
            const state = getMallPurchaseState(save, prod, now);
            const isMonthly = prod.id === 'monthly_card_30';
            const disabled = !state.canBuy;
            const buttonLabel = state.locked
              ? `第${prod.unlockStage}关解锁`
              : state.soldOut
                ? state.reason === '今日已售罄'
                  ? '今日售罄'
                  : '已入库'
                : `¥${prod.priceRmb}`;

            return (
              <div
                key={prod.id}
                className={`flex items-center justify-between gap-2.5 border-b border-[#171614]/12 px-3 py-2.5 last:border-b-0 ${
                  state.soldOut ? 'bg-[#F3EEE4]/65' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`font-display text-[13px] font-bold ${
                        state.soldOut ? 'text-[#6A6256]' : 'text-[#171614]'
                      }`}
                    >
                      {prod.name}
                    </span>
                    {prod.badge ? (
                      <SealBadge tone={state.soldOut ? 'ink' : 'cinnabar'}>
                        {prod.badge}
                      </SealBadge>
                    ) : null}
                    {state.isFirstDouble ? (
                      <SealBadge tone="cinnabar">双倍</SealBadge>
                    ) : null}
                    {state.dailyRemaining !== undefined && state.canBuy ? (
                      <SealBadge tone="gold" className="tabular-nums">
                        余{state.dailyRemaining}次
                      </SealBadge>
                    ) : null}
                    {isMonthly && monthlyActive ? (
                      <SealBadge tone="jade" className="tabular-nums">
                        可续期
                      </SealBadge>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#4B453C]">
                    {prod.subtitle}
                  </p>
                </div>
                {disabled ? (
                  <button
                    type="button"
                    disabled
                    className="min-w-[68px] shrink-0 cursor-not-allowed rounded-[9px] border border-[#171614]/16 bg-[#E6E0D3] px-2.5 py-1.5 text-center tabular-nums text-[11px] font-semibold text-[#6A6256]"
                  >
                    {buttonLabel}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleOpenCheckout(prod)}
                    className="btn-chop-cinnabar min-w-[60px] shrink-0 px-3 py-1.5 tabular-nums text-[12px]"
                  >
                    {buttonLabel}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 仙玉直充双列温润账目格 */}
      <section className="overflow-hidden rounded-[12px] border border-[#171614]/18 bg-[#FAF7F0] shadow-[0_4px_14px_rgba(34,27,19,0.08)]">
        <FolioDivider title="仙玉直充" right="首充双倍" className="border-0" />
        <div className="grid grid-cols-2 gap-px bg-[#171614]/12">
          {jadeProducts.map((prod) => {
            const state = getMallPurchaseState(save, prod, now);
            const featured = Boolean(prod.badge) && state.canBuy;
            const disabled = !state.canBuy;

            return (
              <button
                key={prod.id}
                type="button"
                disabled={disabled}
                onClick={() => handleOpenCheckout(prod)}
                className={`group flex h-full flex-col items-center justify-between px-2.5 pt-2.5 pb-2.5 text-center transition-colors duration-150 ${
                  disabled
                    ? 'cursor-not-allowed bg-[#F2EDE3]/80'
                    : 'bg-[#FAF7F0] hover:bg-[#EFE8DA]/70 active:bg-[#EFE8DA]'
                }`}
              >
                <div className="flex min-h-[16px] w-full flex-wrap items-center justify-between gap-1">
                  {prod.badge ? (
                    <SealBadge tone={disabled ? 'ink' : 'gold'}>
                      {prod.badge}
                    </SealBadge>
                  ) : state.dailyRemaining !== undefined && state.canBuy ? (
                    <SealBadge tone="gold" className="tabular-nums">
                      余{state.dailyRemaining}次
                    </SealBadge>
                  ) : (
                    <span />
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-1">
                    {prod.badge &&
                    state.dailyRemaining !== undefined &&
                    state.canBuy ? (
                      <SealBadge tone="ink" className="tabular-nums">
                        余{state.dailyRemaining}次
                      </SealBadge>
                    ) : null}
                    {state.isFirstDouble ? (
                      <SealBadge tone="cinnabar">双倍</SealBadge>
                    ) : null}
                  </div>
                </div>

                <div className="mt-1.5 flex flex-1 flex-col items-center justify-center">
                  <span
                    className={`font-display text-[16px] font-bold tracking-[0.02em] tabular-nums ${
                      disabled ? 'text-[#6A6256]' : 'text-[#171614]'
                    }`}
                  >
                    {prod.name}
                  </span>
                  <span className="mt-0.5 line-clamp-1 text-[10px] leading-tight text-[#4B453C]">
                    {prod.subtitle}
                  </span>
                </div>

                <span
                  className={`mt-2.5 inline-flex w-full items-center justify-center rounded-[9px] border py-1.5 tabular-nums text-[12px] font-bold transition-[transform,background-color,color,box-shadow] duration-150 ${
                    disabled
                      ? 'border-[#171614]/15 bg-[#E6E0D3] text-[#6A6256]'
                      : featured
                        ? 'border-[#171614]/85 bg-gradient-to-b from-[#2D2823] to-[#171614] text-[#FAF7F0] shadow-[0_3px_10px_rgba(23,22,20,0.16)] group-active:translate-y-[1px] group-active:scale-[0.98]'
                        : 'border-[#171614]/22 bg-[#FAF7F0] text-[#171614] shadow-[0_1px_4px_rgba(34,27,19,0.05)] group-hover:border-[#171614]/75 group-hover:bg-[#171614] group-hover:text-[#FAF7F0] group-active:translate-y-[1px] group-active:scale-[0.98]'
                  }`}
                >
                  {disabled
                    ? state.reason === '今日已售罄'
                      ? '今日已售罄'
                      : state.reason ?? '已入库'
                    : `¥${prod.priceRmb}`}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 收银台 / 回执庆祝 / VIP 特权册弹窗 */}
      <AirBankCheckoutModal
        product={checkoutProduct}
        onClose={() => setCheckoutProduct(null)}
        onSuccess={(nextReceipt) => {
          setCheckoutProduct(null);
          setNow(Date.now());
          setReceipt(nextReceipt);
        }}
      />
      <PaymentCelebrationModal
        receipt={receipt}
        onClose={() => setReceipt(null)}
      />
      <VipPrivilegeModal open={vipOpen} onClose={() => setVipOpen(false)} />
    </div>
  );
}
