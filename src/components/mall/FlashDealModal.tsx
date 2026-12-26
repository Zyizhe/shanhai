import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { getFlashDealById } from '@/data/rankings';
import { formatNumber } from '@/engine/formulas';
import { useGameStore } from '@/store/useGameStore';
import { playPaymentDing, playTap } from '@/utils/sfx';
import { SealBadge } from '@/components/common/SealBadge';
import {
  IconCheck,
  IconClock,
  IconClose,
  IconCoin,
  IconCrown,
  IconJade,
  IconScroll,
  IconShield,
} from '@/components/common/WoodcutIcons';

export interface FlashDealClaimInfo {
  dealName: string;
  jade: number;
  tickets: number;
  breakStone: number;
  simulatedRmb: number;
}

interface FlashDealModalProps {
  onClaimed?: (info: FlashDealClaimInfo) => void;
}

const CONFETTI_COLORS = [
  '#C62F24',
  '#E04B3E',
  '#D4A853',
  '#F2D27C',
  '#1C634D',
];

function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function FlashDealModal({ onClaimed }: FlashDealModalProps) {
  const activeFlashDeal = useGameStore((s) => s.activeFlashDeal);
  const dismissFlashDeal = useGameStore((s) => s.dismissFlashDeal);
  const claimFlashDeal = useGameStore((s) => s.claimFlashDeal);
  const showToast = useGameStore((s) => s.showToast);

  const [now, setNow] = useState(() => Date.now());
  const [celebration, setCelebration] = useState<{
    dealName: string;
    jade: number;
    tickets: number;
    breakStone: number;
    simulatedRmb: number;
    timestamp: number;
  } | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const deal = activeFlashDeal ? getFlashDealById(activeFlashDeal.dealId) : undefined;

  // 实时倒计时，归零自动关闭
  useEffect(() => {
    if (!activeFlashDeal || celebration) return;
    setNow(Date.now());
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (activeFlashDeal.expireAt <= current) {
        dismissFlashDeal();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeFlashDeal, celebration, dismissFlashDeal]);

  useEffect(() => {
    if (!activeFlashDeal && !celebration) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        playTap();
        if (closeTimerRef.current !== null) {
          window.clearTimeout(closeTimerRef.current);
          closeTimerRef.current = null;
        }
        setCelebration(null);
        dismissFlashDeal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeFlashDeal, celebration, dismissFlashDeal]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const confetti = useMemo(() => {
    const seed = celebration?.timestamp ?? 0;
    if (!seed) return [];
    return Array.from({ length: 20 }, (_, idx) => {
      const hash = Math.abs(Math.sin((seed % 997) + idx * 14.37) * 43758.5453);
      const frac = hash - Math.floor(hash);
      return {
        id: idx,
        leftPct: Math.min(94, Math.max(6, (idx / 19) * 88 + 6)),
        delayMs: (idx % 5) * 45,
        driftPx: Math.round((frac - 0.5) * 76),
        spinDeg: (idx % 2 === 0 ? 1 : -1) * (240 + Math.floor(frac * 280)),
        durSec: Number((1.2 + frac * 0.6).toFixed(2)),
        color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
        width: idx % 3 === 0 ? 8 : 6,
        height: idx % 2 === 0 ? 10 : 6,
      };
    });
  }, [celebration?.timestamp]);

  if (!celebration && (!activeFlashDeal || !deal)) {
    return null;
  }

  const portalTarget =
    typeof document !== 'undefined'
      ? document.querySelector('.phone-frame')
      : null;

  const remainingMs = activeFlashDeal ? Math.max(0, activeFlashDeal.expireAt - now) : 0;
  const isDefeat = activeFlashDeal?.triggerReason === 'defeat';

  const handleClose = () => {
    playTap();
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setCelebration(null);
    dismissFlashDeal();
  };

  const handleBuy = () => {
    const res = claimFlashDeal();
    if (!res.ok) {
      playTap();
      showToast(res.error);
      return;
    }
    playPaymentDing();
    onClaimed?.({
      dealName: res.dealName,
      jade: res.jade,
      tickets: res.tickets,
      breakStone: res.breakStone,
      simulatedRmb: res.simulatedRmb,
    });
    setCelebration({
      ...res,
      timestamp: Date.now(),
    });
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setCelebration(null);
    }, 1500);
  };

  const content = (
    <div
      className="absolute inset-0 z-[60] flex items-center justify-center overflow-hidden p-3"
      style={{ backgroundColor: 'rgba(23, 22, 20, 0.76)' }}
      onClick={handleClose}
    >
      {/* 领奖撒花 */}
      {celebration ? (
        <div
          key={`flash-confetti-${celebration.timestamp}`}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          {confetti.map((piece) => (
            <span
              key={piece.id}
              className="confetti-piece absolute top-0 block rounded-[2px]"
              style={
                {
                  left: `${piece.leftPct}%`,
                  width: `${piece.width}px`,
                  height: `${piece.height}px`,
                  backgroundColor: piece.color,
                  animationDelay: `${piece.delayMs}ms`,
                  '--drift-x': `${piece.driftPx}px`,
                  '--spin': `${piece.spinDeg}deg`,
                  '--dur': `${piece.durSec}s`,
                } as CSSProperties
              }
            />
          ))}
        </div>
      ) : null}

      {celebration ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="奇遇礼包白嫖成功"
          className="screen-shake-sm relative w-full max-w-[330px] overflow-hidden rounded-[16px] border-[1.5px] border-[#E5C989] bg-[#FAF7F0] p-1.5 text-center shadow-[0_22px_50px_rgba(23,22,20,0.46)]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="rounded-[11px] border border-[#C62F24]/28 bg-gradient-to-b from-[#FBF2DF] to-[#FAF7F0] px-4 py-5">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#E5C989] bg-[#C62F24] text-[#FAF7F0] shadow-[0_4px_14px_rgba(198,47,36,0.34)]">
              <IconCheck className="h-6 w-6" strokeWidth={2.4} />
            </div>
            <h2 className="font-display mt-3 text-[18px] font-bold tracking-[0.06em] text-[#9F2219]">
              奇遇豪礼已白嫖入库！
            </h2>
            <p className="mt-1 text-[11px] text-[#4B453C]">
              {celebration.dealName} · 实扣{' '}
              <strong className="text-[#B4251B]">¥0.00</strong>
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 text-[10.5px] font-bold">
              <SealBadge tone="gold">
                仙玉 +{celebration.jade.toLocaleString('zh-CN')}
              </SealBadge>
              <SealBadge tone="cinnabar">召灵符 +{celebration.tickets}</SealBadge>
              <SealBadge tone="jade">突破石 +{celebration.breakStone}</SealBadge>
            </div>
            <p className="tabular-nums mt-2.5 text-[10px] text-[#6A6256]">
              已记入空气银行省钱账单 +¥{celebration.simulatedRmb}
            </p>
          </div>
        </div>
      ) : deal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={deal.name}
          className="relative flex w-full max-w-[350px] flex-col overflow-hidden rounded-[16px] border-2 border-[#D4A853] bg-[#FAF7F0] p-[5px]"
          style={{
            boxShadow:
              '0 22px 54px rgba(23, 22, 20, 0.5), 0 0 0 1px rgba(198, 47, 36, 0.35)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex flex-col overflow-hidden rounded-[11px] border border-[#8A5C0C]/32 bg-[#FAF7F0]">
            {/* 头部红金横幅 */}
            <div
              className="relative overflow-hidden px-3.5 pt-3 pb-3 text-[#FFF4DE]"
              style={{
                background:
                  'linear-gradient(135deg, #56140F 0%, #8C2117 52%, #3D120D 100%)',
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center rounded-[5px] border border-[#F2D27C]/70 bg-[#E6BC5A] px-1.5 py-[1.5px] text-[9.5px] font-black leading-none text-[#47160F]">
                      {deal.discountLabel}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-[5px] border border-[#FFF2D2]/38 bg-[#171614]/45 px-1.5 py-[1.5px] text-[9.5px] font-bold leading-none text-[#FFE8B6] tabular-nums">
                      <IconClock className="h-2.5 w-2.5" />
                      {formatCountdown(remainingMs)}
                    </span>
                  </div>
                  <h2 className="font-display mt-1.5 text-[17px] font-bold leading-tight tracking-[0.04em] text-[#FFF8E8]">
                    {deal.name}
                  </h2>
                  <p className="mt-1 text-[10.5px] leading-snug text-[#F5DEC0]">
                    {isDefeat
                      ? '惜败乃兵家常事，空气银行连夜送来逆风翻盘补贴！'
                      : '手刃大妖震动八荒，黑卡经理含泪特批折上零元购！'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="关闭奇遇礼包"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-[#FFF2D2]/28 bg-[#171614]/35 text-[#FFF2D2] transition-opacity hover:opacity-100 active:scale-95"
                >
                  <IconClose className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* 内容主体 */}
            <div className="space-y-2.5 bg-[#FAF7F0] p-3">
              {/* 奖励明细四宫格 */}
              <div className="grid grid-cols-2 gap-1.5">
                <div className="flex items-center gap-2 rounded-[10px] border border-[#8A5C0C]/26 bg-[#FBF4E4] px-2.5 py-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-[#1C634D]/25 bg-[#DCECE5] text-[#1C634D]">
                    <IconJade className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 leading-tight">
                    <div className="text-[9.5px] text-[#6A6256]">仙玉</div>
                    <div className="tabular-nums text-[13px] font-bold text-[#171614]">
                      +{deal.rewards.jade.toLocaleString('zh-CN')}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 rounded-[10px] border border-[#C62F24]/26 bg-[#FBF0EC] px-2.5 py-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-[#C62F24]/28 bg-[#F5E0DC] text-[#B4251B]">
                    <IconScroll className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 leading-tight">
                    <div className="text-[9.5px] text-[#6A6256]">召灵符</div>
                    <div className="tabular-nums text-[13px] font-bold text-[#B4251B]">
                      +{deal.rewards.summonTicket}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 rounded-[10px] border border-[#1B4163]/24 bg-[#EEF3F8] px-2.5 py-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-[#1B4163]/28 bg-[#DDE7F0] text-[#1B4163]">
                    <IconShield className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 leading-tight">
                    <div className="text-[9.5px] text-[#6A6256]">突破石</div>
                    <div className="tabular-nums text-[13px] font-bold text-[#1B4163]">
                      +{deal.rewards.breakStone}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 rounded-[10px] border border-[#8A5C0C]/26 bg-[#F7F1E2] px-2.5 py-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-[#8A5C0C]/32 bg-[#F1E6CC] text-[#7D5710]">
                    <IconCoin className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 leading-tight">
                    <div className="text-[9.5px] text-[#6A6256]">铜钱</div>
                    <div className="tabular-nums text-[13px] font-bold text-[#7D5710]">
                      +{formatNumber(deal.rewards.copper)}
                    </div>
                  </div>
                </div>
              </div>

              {/* 原价 vs ¥0 黑卡对比条 */}
              <div className="folio-well flex items-center justify-between gap-2 px-3 py-2">
                <div className="leading-tight">
                  <div className="flex items-center gap-1.5 text-[10.5px] text-[#6A6256]">
                    <span>原价</span>
                    <span className="tabular-nums line-through">
                      ¥{deal.originalPriceRmb.toFixed(2)}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1 text-[9.5px] font-semibold text-[#7D5710]">
                    <IconCrown className="h-3 w-3" />
                    <span className="tabular-nums">VIP 经验 +{deal.vipExp}</span>
                  </div>
                </div>
                <div className="text-right leading-tight">
                  <div className="text-[9.5px] font-medium text-[#4B453C]">
                    空气银行限时补贴
                  </div>
                  <div className="font-display tabular-nums text-[20px] font-bold text-[#B4251B]">
                    实付 ¥0
                  </div>
                </div>
              </div>

              {/* 主操作按钮 */}
              <button
                type="button"
                onClick={handleBuy}
                className="btn-chop-cinnabar flex h-[44px] w-full items-center justify-center gap-2 text-[14.5px] tracking-[0.06em] ring-1 ring-inset ring-[#FAF7F0]/30"
              >
                <span className="font-display font-bold">
                  空气黑卡 ¥0 秒付
                </span>
              </button>

              <button
                type="button"
                onClick={handleClose}
                className="w-full py-1 text-center text-[10.5px] font-medium text-[#6A6256] transition-colors hover:text-[#171614]"
              >
                暂不需要，下次再领
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );

  return portalTarget ? createPortal(content, portalTarget) : content;
}
