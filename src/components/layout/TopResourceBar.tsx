import {
  IconCoin,
  IconGear,
  IconJade,
  IconScroll,
  IconShield,
  IconSword,
} from '@/components/common/WoodcutIcons';
import { calcVipTier, formatNumber } from '@/engine/formulas';
import { selectFormationPower, useGameStore } from '@/store/useGameStore';

export function TopResourceBar() {
  const save = useGameStore((s) => s.save);
  const setSettingsOpen = useGameStore((s) => s.setSettingsOpen);
  const setTab = useGameStore((s) => s.setTab);

  const vip = calcVipTier(save.mall.totalSimulatedRmb);
  const { totalPower } = selectFormationPower(save);

  return (
    <header
      className="relative z-20 shrink-0 border-b-[1.5px] border-[#C62F24]/90 bg-[#171614] px-2.5 pb-2 text-[#FAF7F0] shadow-[0_3px_12px_rgba(23,22,20,0.2)]"
      style={{ paddingTop: 'max(8px, var(--sat))' }}
    >
      <div className="flex items-center justify-between gap-2">
        {/* 左侧朱砂方印「灵」& VIP / 战力（点击打开设置与双保险存档） */}
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="flex min-w-0 items-center gap-2 text-left transition-transform duration-[120ms] active:translate-y-[1px] active:scale-[0.98]"
        >
          <div className="font-display flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-[#FAF7F0]/60 bg-gradient-to-b from-[#D53A2E] to-[#B7261C] text-[14px] font-bold leading-none text-[#FAF7F0] shadow-[0_2px_6px_rgba(198,47,36,0.32)]">
            灵
          </div>
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1">
              <span className="tabular-nums text-[11px] font-bold tracking-[0.04em] text-[#FAF7F0]">
                VIP {vip.level}
              </span>
              <IconGear className="h-3 w-3 text-[#D8CEBC]" />
            </div>
            <div className="tabular-nums mt-[1px] flex items-center gap-1 text-[10px] text-[#D8CEBC]">
              <IconSword className="h-2.5 w-2.5 text-[#FAF7F0]" />
              <span>{formatNumber(totalPower)}</span>
            </div>
          </div>
        </button>

        {/* 右侧柔和浅框资源签 + 朱漆「¥0」印 */}
        <div className="flex shrink-0 items-center gap-1">
          <div className="tabular-nums flex items-center gap-1 rounded-[7px] border border-[#F5F1E8]/22 bg-[#FAF7F0]/[0.06] px-1.5 py-[3px] text-[10px] font-medium text-[#FAF7F0]">
            <IconCoin className="h-3 w-3 shrink-0 text-[#F1E6CC]" />
            <span>{formatNumber(save.currencies.copper)}</span>
          </div>
          <div className="tabular-nums flex items-center gap-1 rounded-[7px] border border-[#F5F1E8]/22 bg-[#FAF7F0]/[0.06] px-1.5 py-[3px] text-[10px] font-medium text-[#FAF7F0]">
            <IconJade className="h-3 w-3 shrink-0 text-[#DCECE5]" />
            <span>{formatNumber(save.currencies.jade)}</span>
          </div>
          <div className="tabular-nums flex items-center gap-1 rounded-[7px] border border-[#F5F1E8]/22 bg-[#FAF7F0]/[0.06] px-1.5 py-[3px] text-[10px] font-medium text-[#FAF7F0]">
            <IconScroll className="h-3 w-3 shrink-0 text-[#F5E0DC]" />
            <span>{save.currencies.summonTicket}</span>
          </div>
          <button
            type="button"
            onClick={() => setTab('mall')}
            title="点击查看模拟氪金省钱账单"
            className="hidden min-[360px]:flex items-center gap-0.5 rounded-[7px] border border-[#FAF7F0]/55 bg-gradient-to-b from-[#D53A2E] to-[#B7261C] px-1.5 py-[3px] text-[10px] font-bold text-[#FAF7F0] shadow-[0_2px_6px_rgba(198,47,36,0.28)] transition-transform duration-[120ms] active:translate-y-[1px] active:scale-[0.97]"
          >
            <IconShield className="h-2.5 w-2.5 shrink-0" />
            <span className="tabular-nums">¥0</span>
          </button>
        </div>
      </div>
    </header>
  );
}
