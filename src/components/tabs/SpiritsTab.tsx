import { useState } from 'react';
import { SealBadge } from '@/components/common/SealBadge';
import { SpiritCardThumb } from '@/components/common/SpiritCardThumb';
import { SpiritDetailModal } from '@/components/spirits/SpiritDetailModal';
import { FACTIONS, FACTION_ORDER } from '@/data/factions';
import { SPIRITS } from '@/data/spirits';
import { selectUnclaimedCodexIds, useGameStore } from '@/store/useGameStore';
import type { Faction, SpiritDef } from '@/types/game';
import { playTap, playUpgrade } from '@/utils/sfx';

const FACTION_PRINT_TONES: Record<Faction, { ink: string; wash: string }> = {
  chiyao: { ink: '#B8291E', wash: '#F4DFDC' },
  cangqing: { ink: '#1C634D', wash: '#DCECE5' },
  xuanming: { ink: '#1B4163', wash: '#DDE7F0' },
  shuangjin: { ink: '#7D5710', wash: '#F1E6CC' },
};

export function SpiritsTab() {
  const save = useGameStore((s) => s.save);
  const claimAllCodexRewards = useGameStore((s) => s.claimAllCodexRewards);
  const showToast = useGameStore((s) => s.showToast);
  const [filterFaction, setFilterFaction] = useState<Faction | 'all'>('all');
  const [selectedSpirit, setSelectedSpirit] = useState<SpiritDef | null>(null);

  const ownedCount = Object.keys(save.spirits).length;
  const unclaimedIds = selectUnclaimedCodexIds(save);
  const unclaimedSet = new Set(unclaimedIds);
  const deployedSet = new Set(
    save.formation.slots.filter((id): id is string => Boolean(id && save.spirits[id])),
  );

  const visible =
    filterFaction === 'all'
      ? SPIRITS
      : SPIRITS.filter((s) => s.faction === filterFaction);

  const handleClaimAll = () => {
    const res = claimAllCodexRewards();
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    playUpgrade();
  };

  return (
    <div className="flex h-full flex-col bg-[#F5F1E8]">
      {/* 1. 明刊灵兽谱头栏 */}
      <div className="shrink-0 border-b border-[#171614]/14 bg-[#FAF7F0] px-3 pt-2.5 pb-2">
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-display shrink-0 text-[19px] font-bold tracking-[0.08em] text-[#171614]">
            山海灵兽谱
          </h1>
          <div className="flex shrink-0 items-center gap-1.5">
            {unclaimedIds.length > 0 ? (
              <button
                type="button"
                onClick={handleClaimAll}
                className="btn-chop-cinnabar tabular-nums rounded-[7px] px-2 py-1 text-[10px] leading-none tracking-[0.04em] whitespace-nowrap"
              >
                领图鉴 ({unclaimedIds.length})
              </button>
            ) : null}
            <SealBadge tone="gold" className="tabular-nums">
              已收录 {ownedCount}/{SPIRITS.length}
            </SealBadge>
          </div>
        </div>

        <div className="mt-2 grid grid-cols-5 gap-1">
          <button
            type="button"
            onClick={() => {
              playTap();
              setFilterFaction('all');
            }}
            aria-pressed={filterFaction === 'all'}
            className={`rounded-[8px] border px-1 py-1.5 text-[10px] font-bold tracking-[0.06em] whitespace-nowrap transition-[transform,background-color,box-shadow,border-color] duration-150 active:translate-y-[1px] active:scale-[0.975] ${
              filterFaction === 'all'
                ? 'border-[#9F2219]/80 bg-gradient-to-b from-[#D53A2E] to-[#B7261C] text-[#FAF7F0] shadow-[0_2px_8px_rgba(198,47,36,0.22)]'
                : 'border-[#171614]/20 bg-[#FAF7F0] text-[#4B453C] hover:bg-[#EFE8DA]'
            }`}
          >
            全部
          </button>

          {FACTION_ORDER.map((fId) => {
            const f = FACTIONS[fId];
            const tone = FACTION_PRINT_TONES[fId];
            const active = filterFaction === fId;
            return (
              <button
                key={fId}
                type="button"
                onClick={() => {
                  playTap();
                  setFilterFaction(fId);
                }}
                aria-pressed={active}
                className={`inline-flex items-center justify-center gap-1 rounded-[8px] border px-1 py-1.5 text-[10px] font-bold tracking-[0.04em] whitespace-nowrap transition-[transform,background-color,box-shadow,border-color] duration-150 active:translate-y-[1px] active:scale-[0.975] ${
                  active ? 'shadow-[0_2px_8px_rgba(34,27,19,0.16)]' : ''
                }`}
                style={{
                  borderColor: active ? tone.ink : `${tone.ink}48`,
                  backgroundColor: active ? tone.ink : tone.wash,
                  color: active ? '#FAF7F0' : tone.ink,
                }}
              >
                <span
                  aria-hidden="true"
                  className="h-[5px] w-[5px] shrink-0 rounded-full"
                  style={{
                    backgroundColor: active ? '#FAF7F0' : tone.ink,
                  }}
                />
                <span>{f.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. 细线克制链眉批条 */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#171614]/12 bg-[#EDE6D8] px-3 py-1.5 text-[10px]">
        <span className="truncate text-[#4B453C]">
          克制链：{FACTION_ORDER.map((id) => FACTIONS[id].name).join(' → ')} →{' '}
          {FACTIONS[FACTION_ORDER[0]].name}
        </span>
        <span className="tabular-nums shrink-0 font-bold text-[#B4251B] whitespace-nowrap">
          克制 +25%
        </span>
      </div>

      {/* 3. 三列木刻兽印牌网格 */}
      <div className="scroll-pane flex-1 bg-[#F5F1E8] px-3 py-2.5">
        <div className="grid grid-cols-3 gap-2">
          {visible.map((spirit) => {
            const inst = save.spirits[spirit.id];
            const isDeployed = deployedSet.has(spirit.id);
            const hasCodexReward = unclaimedSet.has(spirit.id);
            return (
              <div key={spirit.id} className="relative">
                <SpiritCardThumb
                  spirit={spirit}
                  owned={Boolean(inst)}
                  level={inst?.level}
                  starTier={inst?.starTier ?? 0}
                  size="md"
                  onClick={() => {
                    playTap();
                    setSelectedSpirit(spirit);
                  }}
                />

                {/* 2.5D 典藏活卡徽标（放置于 SP 角标下方，不遮挡神兽脸部与底部文字） */}
                {spirit.id === 'zhulong' || spirit.id === 'zhurong' || spirit.id === 'jumang' ? (
                  <span
                    aria-label="已升级 2.5D 典藏活卡"
                    className="pointer-events-none absolute top-[21px] left-[5px] z-30 inline-flex items-center rounded-[4px] border border-[#D4A853]/85 bg-[#171614]/92 px-1 py-[1px] text-[8px] font-bold leading-none tracking-[0.04em] text-[#F6DF9A] shadow-[0_1px_4px_rgba(23,22,20,0.34)]"
                  >
                    2.5D
                  </span>
                ) : null}

                {/* 上阵「阵」墨印角标（落在立绘区右下角，绝不遮挡底部姓名与星级） */}
                {isDeployed ? (
                  <span
                    aria-label="已上阵"
                    className="font-display pointer-events-none absolute right-[5px] bottom-[41px] z-30 inline-flex h-[17px] min-w-[17px] items-center justify-center rounded-[4px] border border-[#FAF7F0]/45 bg-[#171614]/90 px-1 text-[9.5px] font-bold leading-none text-[#FAF7F0] shadow-[0_1px_4px_rgba(23,22,20,0.32)]"
                  >
                    阵
                  </span>
                ) : null}

                {/* 可领图鉴奖励右上朱砂小红点 */}
                {hasCodexReward ? (
                  <span
                    aria-label="可领图鉴奖励"
                    className="pointer-events-none absolute -top-[3px] -right-[3px] z-30 h-[9px] w-[9px] rounded-full border-[1.5px] border-[#FAF7F0] bg-[#C62F24] shadow-[0_1px_4px_rgba(198,47,36,0.48)]"
                  />
                ) : null}
              </div>
            );
          })}
        </div>

        <p className="mt-3 pb-1 text-center text-[10px] tracking-[0.06em] text-[#6A6256]">
          录载 {visible.length} 尊 · 轻触兽印牌养成与翻阅原典
        </p>
      </div>

      {/* 4. 3D 灵光与养成/原典详卡弹窗 */}
      {selectedSpirit ? (
        <SpiritDetailModal
          key={selectedSpirit.id}
          spirit={selectedSpirit}
          onClose={() => setSelectedSpirit(null)}
        />
      ) : null}
    </div>
  );
}
