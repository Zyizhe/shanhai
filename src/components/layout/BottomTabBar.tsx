import { useEffect, useState, type ComponentType } from 'react';
import {
  IconBestiary,
  IconCompass,
  IconRelic,
  IconTalisman,
  IconTreasury,
  type WoodcutIconProps,
} from '@/components/common/WoodcutIcons';
import {
  getTodayKey,
  selectUnclaimedCodexIds,
  useGameStore,
} from '@/store/useGameStore';
import type { TabKey } from '@/types/game';
import { playTap } from '@/utils/sfx';

const TABS: {
  key: TabKey;
  label: string;
  Icon: ComponentType<WoodcutIconProps>;
}[] = [
  { key: 'campaign', label: '山海', Icon: IconCompass },
  { key: 'spirits', label: '灵兽', Icon: IconBestiary },
  { key: 'summon', label: '召唤', Icon: IconTalisman },
  { key: 'realm', label: '秘境', Icon: IconRelic },
  { key: 'mall', label: '珍宝阁', Icon: IconTreasury },
];

export function BottomTabBar() {
  const activeTab = useGameStore((s) => s.activeTab);
  const setTab = useGameStore((s) => s.setTab);
  const save = useGameStore((s) => s.save);

  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const hasAfkRedDot = nowMs - save.afk.lastClaimAt >= 60 * 1000;
  const hasCodexDot = selectUnclaimedCodexIds(save).length > 0;
  const hasSummonDot = save.currencies.summonTicket > 0;
  const todayKey = getTodayKey(nowMs);
  const hasMonthlyDailyDot =
    save.mall.monthlyCardExpireAt > nowMs &&
    save.mall.monthlyCardLastClaimDate !== todayKey;
  const hasMallDot = !save.mall.firstChargeClaimed || hasMonthlyDailyDot;

  const dotMap: Partial<Record<TabKey, boolean>> = {
    campaign: hasAfkRedDot,
    spirits: hasCodexDot,
    summon: hasSummonDot,
    mall: hasMallDot,
  };

  return (
    <nav
      aria-label="主导航"
      className="relative z-20 shrink-0 border-t border-[#171614]/16 bg-[#EDE6D8] px-1 pt-1 shadow-[0_-4px_14px_rgba(34,27,19,0.06)]"
      style={{ paddingBottom: 'max(8px, calc(var(--sab) - 10px))' }}
    >
      <div className="grid grid-cols-5 gap-0.5">
        {TABS.map(({ key, label, Icon }) => {
          const active = activeTab === key;
          const showDot = Boolean(dotMap[key]);
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                if (key !== activeTab) {
                  playTap();
                  setTab(key);
                }
              }}
              className={`relative flex flex-col items-center justify-center py-1.5 transition-all duration-150 active:scale-[0.95] ${
                active
                  ? 'rounded-[10px] bg-[#FAF7F0] text-[#B4251B] shadow-[0_2px_8px_rgba(34,27,19,0.08)]'
                  : 'rounded-[9px] text-[#4B453C] hover:bg-[#F5F1E8]/70 hover:text-[#171614]'
              }`}
            >
              {/* 选中卷次温润朱砂短标 */}
              {active ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-[2px] left-1/2 h-[3px] w-7 -translate-x-1/2 rounded-full bg-[#C62F24]"
                />
              ) : null}

              <div
                className={`relative transition-transform duration-200 ${
                  active ? '-translate-y-0.5' : ''
                }`}
              >
                <Icon className="h-[19px] w-[19px]" />
                {showDot ? (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 -right-1 h-[7px] w-[7px] rounded-full border border-[#FAF7F0] bg-[#C62F24] shadow-[0_1px_3px_rgba(198,47,36,0.42)]"
                  />
                ) : null}
              </div>
              <span
                className={`mt-1 text-[11px] leading-none tracking-[0.06em] ${
                  active ? 'font-display font-bold' : 'font-medium'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
