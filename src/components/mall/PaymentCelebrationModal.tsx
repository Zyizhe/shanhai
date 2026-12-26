import { useCallback, useEffect, useMemo, useRef, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import {
  ARTIFACT_SET_MAP,
  ARTIFACT_SLOT_META,
  ARTIFACT_STAT_LABELS,
} from '@/data/artifacts';
import { VIP_TIERS } from '@/data/mall';
import { SPIRIT_MAP } from '@/data/spirits';
import { calcWalletSavings, formatNumber } from '@/engine/formulas';
import type { PurchaseReceipt } from '@/store/useGameStore';
import { emitRewardFly, type FlyRewardItem } from '@/utils/rewardFlyer';
import { playTap } from '@/utils/sfx';
import { SealBadge } from './../common/SealBadge';
import { SpiritCardThumb } from './../common/SpiritCardThumb';
import {
  IconCoin,
  IconCrown,
  IconJade,
  IconScroll,
  IconShield,
  IconSpark,
  IconSword,
} from './../common/WoodcutIcons';

interface PaymentCelebrationModalProps {
  receipt: PurchaseReceipt | null;
  onClose: () => void;
}

const CONFETTI_COLORS = [
  '#C62F24', // 朱砂
  '#D53A2E', // 亮朱
  '#D4A853', // 鎏金
  '#E6C675', // 浅金
  '#1C634D', // 青玉
  '#2E8B6E', // 翠玉
];

interface ConfettiSpec {
  id: number;
  leftPct: number;
  delayMs: number;
  driftPx: number;
  spinDeg: number;
  durSec: number;
  width: number;
  height: number;
  color: string;
  rounded: boolean;
}

function buildConfetti(seed: number): ConfettiSpec[] {
  return Array.from({ length: 24 }, (_, idx) => {
    const hash = Math.abs(Math.sin((seed % 997) + idx * 12.9898) * 43758.5453);
    const frac = hash - Math.floor(hash);
    const spread = (idx / 23) * 92 + 4;
    return {
      id: idx,
      leftPct: Math.min(96, Math.max(4, spread + (frac - 0.5) * 6)),
      delayMs: (idx % 6) * 55 + Math.floor(frac * 90),
      driftPx: Math.round((frac - 0.5) * 84),
      spinDeg: (idx % 2 === 0 ? 1 : -1) * (260 + Math.floor(frac * 320)),
      durSec: Number((1.45 + frac * 0.75).toFixed(2)),
      width: idx % 3 === 0 ? 8 : 6,
      height: idx % 2 === 0 ? 11 : 6,
      color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
      rounded: idx % 4 === 0,
    };
  });
}

function buildReceiptFlyItems(
  receipt: PurchaseReceipt,
  scale = 1,
): FlyRewardItem[] {
  const items: FlyRewardItem[] = [];
  if (receipt.jadeGranted > 0) {
    const base =
      receipt.jadeGranted >= 3000 ? 14 : receipt.jadeGranted >= 600 ? 10 : 6;
    items.push({ kind: 'jade', count: Math.max(3, Math.round(base * scale)) });
  }
  if (receipt.summonTicketGranted > 0) {
    const base = Math.min(
      10,
      Math.max(4, Math.ceil(receipt.summonTicketGranted / 3) + 3),
    );
    items.push({ kind: 'ticket', count: Math.max(2, Math.round(base * scale)) });
  }
  if (receipt.copperGranted > 0) {
    const base = receipt.copperGranted >= 100000 ? 10 : 6;
    items.push({ kind: 'copper', count: Math.max(3, Math.round(base * scale)) });
  }
  if (receipt.artifactGranted) {
    items.push({ kind: 'artifact', count: Math.max(2, Math.round(4 * scale)) });
  }
  return items;
}

export function PaymentCelebrationModal({
  receipt,
  onClose,
}: PaymentCelebrationModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const claimBtnRef = useRef<HTMLButtonElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const openBurstFiredRef = useRef<number | null>(null);
  const closeBurstFiredRef = useRef<number | null>(null);

  const confetti = useMemo(
    () => (receipt ? buildConfetti(receipt.timestamp) : []),
    [receipt],
  );

  // 到账弹窗亮相瞬间大爆仓喷涌仙玉/灵符/铜钱/器魂飞向顶栏
  useEffect(() => {
    if (!receipt) return;
    if (openBurstFiredRef.current === receipt.timestamp) return;

    const timer = window.setTimeout(() => {
      openTimerRef.current = null;
      openBurstFiredRef.current = receipt.timestamp;
      const items = buildReceiptFlyItems(receipt, 1);
      if (items.length === 0) return;
      const rect = dialogRef.current?.getBoundingClientRect();
      emitRewardFly({
        originX: rect ? rect.left + rect.width / 2 : undefined,
        originY: rect ? rect.top + rect.height * 0.42 : undefined,
        items,
      });
    }, 120);
    openTimerRef.current = timer;

    return () => {
      window.clearTimeout(timer);
      if (openTimerRef.current === timer) {
        openTimerRef.current = null;
      }
    };
  }, [receipt]);

  const handleClose = useCallback(() => {
    if (receipt && closeBurstFiredRef.current !== receipt.timestamp) {
      closeBurstFiredRef.current = receipt.timestamp;
      const wasOpenPending = openTimerRef.current !== null;
      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current);
        openTimerRef.current = null;
      }
      const scale = wasOpenPending ? 1 : 0.55;
      const items = buildReceiptFlyItems(receipt, scale);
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
    if (!receipt) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [receipt, handleClose]);

  if (!receipt) return null;

  const spiritDef = receipt.spiritGranted
    ? SPIRIT_MAP[receipt.spiritGranted.spiritId]
    : undefined;
  const artifactSet = receipt.artifactGranted
    ? ARTIFACT_SET_MAP[receipt.artifactGranted.setId]
    : undefined;
  const artifactSlot = receipt.artifactGranted
    ? ARTIFACT_SLOT_META[receipt.artifactGranted.slot]
    : undefined;
  const artifactMainMeta = receipt.artifactGranted
    ? ARTIFACT_STAT_LABELS[receipt.artifactGranted.mainStat]
    : undefined;

  const vipUpgraded = receipt.newVipLevel > receipt.prevVipLevel;
  const newVipTier = VIP_TIERS[Math.min(VIP_TIERS.length - 1, receipt.newVipLevel)];
  const savings = calcWalletSavings(receipt.totalSimulatedRmbAfter);
  const voucherNo = `AB-${String(receipt.timestamp).slice(-8)}`;

  const portalTarget =
    typeof document !== 'undefined'
      ? document.querySelector('.phone-frame')
      : null;

  const content = (
    <div
      className="absolute inset-0 z-[55] flex items-center justify-center overflow-hidden p-3.5"
      style={{ backgroundColor: 'rgba(23, 22, 20, 0.72)' }}
      onClick={handleClose}
    >
      {/* 24 枚朱砂 / 鎏金 / 青玉纸片撒花 */}
      <div
        key={`confetti-${receipt.timestamp}`}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {confetti.map((piece) => (
          <span
            key={piece.id}
            className="confetti-piece absolute top-0 block"
            style={
              {
                left: `${piece.leftPct}%`,
                width: `${piece.width}px`,
                height: `${piece.height}px`,
                backgroundColor: piece.color,
                borderRadius: piece.rounded ? '9999px' : '2px',
                animationDelay: `${piece.delayMs}ms`,
                '--drift-x': `${piece.driftPx}px`,
                '--spin': `${piece.spinDeg}deg`,
                '--dur': `${piece.durSec}s`,
              } as CSSProperties
            }
          />
        ))}
      </div>

      {/* 回执弹窗主体（轻震屏） */}
      <div
        ref={dialogRef}
        key={`receipt-${receipt.timestamp}`}
        role="dialog"
        aria-modal="true"
        aria-label="空气银行入账回执"
        className="screen-shake-sm relative flex max-h-[88%] w-full flex-col overflow-hidden rounded-[15px] border-[1.5px] border-[#171614]/55 bg-[#FAF7F0] p-[5px]"
        style={{
          boxShadow:
            '0 20px 48px rgba(23, 22, 20, 0.38), 0 4px 12px rgba(23, 22, 20, 0.16)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[11px] border border-[#171614]/15 bg-[#FAF7F0]">
          {/* 松烟黑底回执头 + 斜盖朱砂印章 */}
          <div className="relative shrink-0 overflow-hidden bg-gradient-to-br from-[#2B2621] via-[#1C1A17] to-[#151412] px-4 py-3.5 text-[#FAF7F0]">
            <div className="relative z-10 pr-[68px]">
              <div className="text-[10px] tracking-[0.14em] text-[#E5C989]">
                AIR BANK · 官方电子回执
              </div>
              <h2 className="font-display mt-0.5 text-[18px] font-bold tracking-[0.06em] text-[#FAF7F0]">
                空气银行入账回执
              </h2>
              <div className="tabular-nums mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-[#D8CEBC]">
                <span>{receipt.product.name}</span>
                <span aria-hidden="true">·</span>
                <span>凭证 {voucherNo}</span>
              </div>
            </div>

            {/* 朱砂斜盖圆印章 */}
            <div
              aria-label="实扣 ¥0"
              className="pointer-events-none absolute top-2.5 right-3 z-20 flex h-[56px] w-[56px] -rotate-12 items-center justify-center rounded-full border-2 border-[#D53A2E] bg-[#C62F24]/18 p-[3px]"
            >
              <div className="flex h-full w-full flex-col items-center justify-center rounded-full border border-dashed border-[#E8665B]/85 text-center">
                <span className="text-[8px] font-bold leading-none tracking-[0.08em] text-[#F5C7C2]">
                  实扣
                </span>
                <span className="font-display tabular-nums mt-0.5 text-[13px] font-bold leading-none text-[#FAF7F0]">
                  ¥0
                </span>
              </div>
            </div>
          </div>

          {/* 滚动内容 */}
          <div className="scroll-pane min-h-0 flex-1 space-y-3 p-3.5">
            {/* VIP 晋升喜报 */}
            {vipUpgraded ? (
              <div className="rounded-[11px] border border-[#B58428]/55 bg-gradient-to-r from-[#F9EDD0] via-[#FBF5E6] to-[#F5E0DC] px-3 py-2.5 text-center shadow-[0_3px_10px_rgba(138,92,12,0.12)]">
                <div className="flex items-center justify-center gap-1.5 text-[13px] font-bold text-[#B4251B]">
                  <IconCrown className="h-4 w-4 text-[#B4251B]" />
                  <span className="font-display tabular-nums tracking-[0.03em]">
                    VIP {receipt.prevVipLevel} → VIP {receipt.newVipLevel}{' '}
                    尊贵晋升！
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5 text-[10px]">
                  <SealBadge tone="gold">
                    新尊号 · {newVipTier.titleFrame}
                  </SealBadge>
                  <SealBadge tone="jade">
                    挂机 +{newVipTier.afkBonusPct}%
                  </SealBadge>
                </div>
              </div>
            ) : null}

            {/* 大号神兽卡片展示（如 SSR 青丘九尾狐） */}
            {spiritDef && receipt.spiritGranted ? (
              <div className="folio-well flex flex-col items-center px-3 py-3 text-center">
                <div className="mb-2 flex items-center gap-1.5">
                  <SealBadge
                    tone={spiritDef.rarity === 'SP' ? 'cinnabar' : 'gold'}
                  >
                    {receipt.spiritGranted.isNew ? '新神兽入册' : '重复转碎片'}
                  </SealBadge>
                  <span className="font-display text-[13px] font-bold text-[#171614]">
                    {spiritDef.rarity} {spiritDef.name}
                  </span>
                </div>
                <SpiritCardThumb
                  spirit={spiritDef}
                  owned
                  level={1}
                  starTier={0}
                  size="lg"
                />
                {!receipt.spiritGranted.isNew ? (
                  <p className="mt-2 text-[11px] font-semibold text-[#B4251B]">
                    已拥有同名神兽，转化为升星碎片 ×
                    {receipt.spiritGranted.shardsGained}
                  </p>
                ) : (
                  <p className="mt-2 text-[10px] text-[#4B453C]">
                    {spiritDef.title} · {spiritDef.archetypeTag}
                  </p>
                )}
              </div>
            ) : null}

            {/* 器魂奖励展示（如 轩辕剑魄（SSR 灵锋）） */}
            {receipt.artifactGranted && artifactSet && artifactSlot ? (
              <div className="flex items-center justify-between gap-2.5 rounded-[11px] border border-[#8A5C0C]/35 bg-[#FBF4E4] px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-[#8A5C0C]/40 bg-[#F6E9C8] text-[#8A5C0C]">
                    <IconSword className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="font-display truncate text-[13px] font-bold text-[#171614]">
                      {artifactSet.name}（{receipt.artifactGranted.rarity}{' '}
                      {artifactSlot.label}）
                    </div>
                    <div className="mt-0.5 text-[10px] text-[#4B453C]">
                      {artifactMainMeta
                        ? `主词条：${artifactMainMeta.label} +${
                            artifactMainMeta.isPct
                              ? `${Math.round(receipt.artifactGranted.mainValue * 100)}%`
                              : Math.floor(receipt.artifactGranted.mainValue)
                          }`
                        : `二件套：${artifactSet.twoPieceLabel}`}
                    </div>
                  </div>
                </div>
                <SealBadge tone="gold" className="shrink-0">
                  已入器库
                </SealBadge>
              </div>
            ) : null}

            {/* 数值资源到账清单 */}
            <div className="folio-box divide-y divide-[#171614]/10 overflow-hidden">
              {receipt.jadeGranted > 0 ? (
                <div className="flex items-center justify-between gap-2 px-3 py-2 text-[12px]">
                  <span className="flex items-center gap-2 font-medium text-[#171614]">
                    <IconJade className="h-4 w-4 text-[#1C634D]" />
                    <span>仙玉</span>
                    {receipt.isFirstDouble ? (
                      <SealBadge tone="cinnabar">双倍</SealBadge>
                    ) : null}
                  </span>
                  <span className="tabular-nums font-bold text-[#B4251B]">
                    +{receipt.jadeGranted.toLocaleString('zh-CN')}
                  </span>
                </div>
              ) : null}

              {receipt.summonTicketGranted > 0 ? (
                <div className="flex items-center justify-between gap-2 px-3 py-2 text-[12px]">
                  <span className="flex items-center gap-2 font-medium text-[#171614]">
                    <IconScroll className="h-4 w-4 text-[#B4251B]" />
                    <span>召灵符</span>
                  </span>
                  <span className="tabular-nums font-bold text-[#171614]">
                    +{receipt.summonTicketGranted}
                  </span>
                </div>
              ) : null}

              {receipt.copperGranted > 0 ? (
                <div className="flex items-center justify-between gap-2 px-3 py-2 text-[12px]">
                  <span className="flex items-center gap-2 font-medium text-[#171614]">
                    <IconCoin className="h-4 w-4 text-[#8A5C0C]" />
                    <span>铜钱</span>
                  </span>
                  <span className="tabular-nums font-bold text-[#171614]">
                    +{formatNumber(receipt.copperGranted)}
                  </span>
                </div>
              ) : null}

              {receipt.spiritExpGranted > 0 ? (
                <div className="flex items-center justify-between gap-2 px-3 py-2 text-[12px]">
                  <span className="flex items-center gap-2 font-medium text-[#171614]">
                    <IconSpark className="h-4 w-4 text-[#1C634D]" />
                    <span>灵气</span>
                  </span>
                  <span className="tabular-nums font-bold text-[#171614]">
                    +{formatNumber(receipt.spiritExpGranted)}
                  </span>
                </div>
              ) : null}

              {receipt.breakStoneGranted > 0 ? (
                <div className="flex items-center justify-between gap-2 px-3 py-2 text-[12px]">
                  <span className="flex items-center gap-2 font-medium text-[#171614]">
                    <IconShield className="h-4 w-4 text-[#1B4163]" />
                    <span>突破石</span>
                  </span>
                  <span className="tabular-nums font-bold text-[#171614]">
                    +{receipt.breakStoneGranted}
                  </span>
                </div>
              ) : null}

              {receipt.monthlyCardExtended ? (
                <div className="flex items-center justify-between gap-2 bg-[#DCECE5]/45 px-3 py-2 text-[11px] text-[#1C634D]">
                  <span className="font-semibold">山海至尊月卡</span>
                  <span className="tabular-nums font-bold">有效期 +30 天</span>
                </div>
              ) : null}
            </div>

            {/* 最新省钱账单 */}
            <div className="folio-well px-2.5 py-2 text-center text-[10px] leading-relaxed text-[#4B453C]">
              <span className="tabular-nums font-bold text-[#B4251B]">
                累计模拟 ¥{formatNumber(receipt.totalSimulatedRmbAfter)}
              </span>
              <span className="mx-1 text-[#6A6256]/60">｜</span>
              <span className="tabular-nums">
                保住{' '}
                <strong className="font-bold text-[#171614]">
                  {savings.iphonesSaved}
                </strong>{' '}
                台顶配 iPhone
              </span>
              <span className="mx-1 text-[#6A6256]/60">｜</span>
              <span className="tabular-nums">
                省下{' '}
                <strong className="font-bold text-[#171614]">
                  {savings.milkTeasSaved}
                </strong>{' '}
                杯奶茶
              </span>
            </div>
          </div>

          {/* 确认收下按钮 */}
          <div className="shrink-0 border-t border-[#171614]/12 bg-[#FAF7F0] px-3.5 py-3">
            <button
              ref={claimBtnRef}
              type="button"
              onClick={handleClose}
              className="btn-chop-cinnabar w-full py-2.5 text-[14px] tracking-[0.08em]"
            >
              收下仙缘
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return portalTarget ? createPortal(content, portalTarget) : content;
}
