import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CHAPTERS, STAGES } from '@/data/chapters';
import { FACTIONS } from '@/data/factions';
import { formatNumber } from '@/engine/formulas';
import { useGameStore } from '@/store/useGameStore';
import type { Faction } from '@/types/game';
import { playTap } from '@/utils/sfx';
import { SealBadge } from '@/components/common/SealBadge';
import {
  IconCheck,
  IconClose,
  IconJade,
  IconMountain,
  IconScroll,
} from '@/components/common/WoodcutIcons';

interface ChapterMapModalProps {
  open: boolean;
  onClose: () => void;
  onSelectStage?: (globalStage: number) => void;
}

const FACTION_PRINT_INK: Record<Faction, string> = {
  chiyao: '#B8291E',
  cangqing: '#1C634D',
  xuanming: '#1B4163',
  shuangjin: '#7D5710',
};

const FACTION_PRINT_BG: Record<Faction, string> = {
  chiyao: '#F4DFDC',
  cangqing: '#DCECE5',
  xuanming: '#DDE7F0',
  shuangjin: '#F1E6CC',
};

export function ChapterMapModal({
  open,
  onClose,
  onSelectStage,
}: ChapterMapModalProps) {
  const save = useGameStore((s) => s.save);
  const selectCampaignStage = useGameStore((s) => s.selectCampaignStage);
  const showToast = useGameStore((s) => s.showToast);

  const currentChapterIndex = Math.max(
    1,
    Math.min(10, Math.ceil(save.campaign.currentStage / 10)),
  );
  const [selectedChapter, setSelectedChapter] = useState(currentChapterIndex);
  const activeStageRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelectedChapter(Math.max(1, Math.min(10, Math.ceil(save.campaign.currentStage / 10))));
  }, [open, save.campaign.currentStage]);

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
      activeStageRef.current?.scrollIntoView({ block: 'center' });
    }, 60);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(id);
    };
  }, [open, selectedChapter, onClose]);

  if (!open) return null;

  const maxUnlockedStage = Math.min(100, save.campaign.maxClearedStage + 1);
  const chapter = CHAPTERS[selectedChapter - 1];
  const biasFaction = FACTIONS[chapter.factionBias];
  const counteredFaction = FACTIONS[biasFaction.counters];
  const biasInk = FACTION_PRINT_INK[chapter.factionBias];
  const biasBg = FACTION_PRINT_BG[chapter.factionBias];

  const chapterStages = STAGES.slice(
    (selectedChapter - 1) * 10,
    selectedChapter * 10,
  );
  const clearedInChapter = chapterStages.filter(
    (st) => save.campaign.maxClearedStage >= st.globalStage,
  ).length;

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
        aria-label="山海十卷关卡图谱"
        className="relative flex max-h-[88%] w-full flex-col overflow-hidden rounded-[15px] border-[1.5px] border-[#171614]/55 bg-[#FAF7F0] p-[5px]"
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
              <IconMountain className="h-4 w-4 shrink-0 text-[#B4251B]" />
              <h2 className="font-display truncate text-[16px] font-bold tracking-[0.06em] text-[#171614]">
                山海十卷图谱
              </h2>
              <SealBadge tone="ink" className="tabular-nums shrink-0">
                已通 {save.campaign.maxClearedStage}/100
              </SealBadge>
            </div>
            <button
              type="button"
              onClick={() => {
                playTap();
                onClose();
              }}
              aria-label="关闭图谱"
              className="btn-chop-paper flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] text-[#171614]"
            >
              <IconClose className="h-4 w-4" />
            </button>
          </div>

          {/* 5×2 章节切换网格 */}
          <div className="shrink-0 border-b border-[#171614]/12 bg-[#F5F1E8] px-2.5 py-2.5">
            <div className="grid grid-cols-5 gap-1.5" role="tablist" aria-label="十卷山海章节">
              {CHAPTERS.map((ch) => {
                const firstGlobal = (ch.index - 1) * 10 + 1;
                const lastGlobal = ch.index * 10;
                const isSelected = ch.index === selectedChapter;
                const isUnlocked = firstGlobal <= maxUnlockedStage;
                const isCleared = save.campaign.maxClearedStage >= lastGlobal;
                const hasCurrent = ch.index === currentChapterIndex;

                return (
                  <button
                    key={ch.index}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => {
                      playTap();
                      setSelectedChapter(ch.index);
                    }}
                    className={`relative flex flex-col items-center justify-center rounded-[9px] border px-1 py-1.5 transition-[transform,background-color,border-color] duration-150 active:scale-[0.97] ${
                      isSelected
                        ? 'border-[#C62F24]/80 bg-[#FBF0EC] text-[#B4251B] shadow-[0_2px_8px_rgba(198,47,36,0.14)]'
                        : isCleared
                          ? 'border-[#1C634D]/35 bg-[#E6F1EC] text-[#1C634D]'
                          : isUnlocked
                            ? 'border-[#171614]/18 bg-[#FAF7F0] text-[#171614] hover:border-[#C62F24]/45'
                            : 'border-[#171614]/12 bg-[#EDE6D8]/75 text-[#6A6256]'
                    }`}
                  >
                    <span className="tabular-nums text-[9px] font-semibold leading-none opacity-85">
                      第{ch.index}卷
                    </span>
                    <span className="font-display mt-1 text-[10px] font-bold leading-none whitespace-nowrap">
                      {ch.name.slice(0, 2)}
                    </span>
                    {hasCurrent ? (
                      <span
                        aria-hidden="true"
                        className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-[#C62F24]"
                      />
                    ) : isCleared ? (
                      <span
                        aria-hidden="true"
                        className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-[#1C634D]"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>

            {/* 当前选中卷简介与地脉 */}
            <div
              className="mt-2.5 rounded-[10px] border border-[#171614]/14 bg-[#FAF7F0] px-3 py-2"
              style={{
                borderLeftWidth: '3.5px',
                borderLeftColor: chapter.ambientColor,
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="font-display text-[14px] font-bold leading-tight text-[#171614]">
                      第 {chapter.index} 卷 · {chapter.name}
                    </h3>
                    <span
                      className="inline-flex items-center gap-1 rounded-[5px] border px-1.5 py-[1px] text-[9px] font-semibold leading-tight whitespace-nowrap"
                      style={{
                        color: biasInk,
                        backgroundColor: biasBg,
                        borderColor: `${biasInk}40`,
                      }}
                    >
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: biasInk }}
                      />
                      {biasFaction.name} · 克{counteredFaction.name}
                    </span>
                  </div>
                  <p className="mt-1 text-[10px] leading-snug text-[#4B453C]">
                    {chapter.description}
                  </p>
                </div>
                <span className="tabular-nums shrink-0 rounded-[5px] border border-[#171614]/14 bg-[#EDE6D8] px-1.5 py-0.5 text-[10px] font-semibold text-[#4B453C] whitespace-nowrap">
                  {clearedInChapter}/10
                </span>
              </div>
            </div>
          </div>

          {/* 10 关滚动列表 */}
          <div className="scroll-pane min-h-0 flex-1 space-y-1.5 p-2.5">
            {chapterStages.map((stage) => {
              const isCleared = save.campaign.maxClearedStage >= stage.globalStage;
              const isFirstCleared = save.campaign.firstClearedIds.includes(
                stage.globalStage,
              );
              const isCurrent = save.campaign.currentStage === stage.globalStage;
              const isUnlocked = stage.globalStage <= maxUnlockedStage;
              const prevGlobal = stage.globalStage - 1;
              const prevCh = Math.ceil(prevGlobal / 10);
              const prevSt = ((prevGlobal - 1) % 10) + 1;

              return (
                <button
                  key={stage.globalStage}
                  ref={isCurrent ? activeStageRef : null}
                  type="button"
                  onClick={() => {
                    if (!isUnlocked) {
                      playTap();
                      showToast(`请先通关第 ${prevCh}-${prevSt} 关`);
                      return;
                    }
                    playTap();
                    selectCampaignStage(stage.globalStage);
                    onSelectStage?.(stage.globalStage);
                    onClose();
                  }}
                  className={`relative flex w-full items-center justify-between gap-2 overflow-hidden rounded-[10px] border px-2.5 py-2 text-left transition-[transform,background-color,border-color] duration-150 ${
                    isCurrent
                      ? 'border-[#C62F24]/75 bg-[#FBF0EC] shadow-[0_3px_10px_rgba(198,47,36,0.12)]'
                      : isCleared
                        ? 'border-[#171614]/16 bg-[#FAF7F0] hover:border-[#1C634D]/45 hover:bg-[#F5F1E8]'
                        : isUnlocked
                          ? 'border-[#171614]/22 bg-[#FAF7F0] hover:border-[#C62F24]/50 hover:bg-[#FBF7F2]'
                          : 'border-[#171614]/10 bg-[#EDE6D8]/70 opacity-75'
                  } ${isUnlocked ? 'active:scale-[0.985]' : 'cursor-pointer'}`}
                >
                  {isCurrent ? (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 bottom-0 left-0 w-[3.5px] bg-[#C62F24]"
                    />
                  ) : null}

                  <div className="min-w-0 flex-1 pl-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`font-display tabular-nums text-[13px] font-bold leading-none ${
                          isCurrent
                            ? 'text-[#B4251B]'
                            : isUnlocked
                              ? 'text-[#171614]'
                              : 'text-[#6A6256]'
                        }`}
                      >
                        {stage.chapterIndex}-{stage.stageIndex}
                      </span>
                      <span
                        className={`font-display truncate text-[12px] font-bold leading-tight ${
                          isUnlocked ? 'text-[#171614]' : 'text-[#6A6256]'
                        }`}
                      >
                        {stage.name.split('·')[1] ?? stage.name}
                      </span>
                      {stage.isBoss ? (
                        <SealBadge tone="cinnabar">首领</SealBadge>
                      ) : stage.isElite ? (
                        <SealBadge tone="gold">精英</SealBadge>
                      ) : null}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-[#4B453C]">
                      <span className="tabular-nums whitespace-nowrap">
                        推荐 {formatNumber(stage.recommendedPower)}
                      </span>
                      <span
                        className={`inline-flex items-center gap-0.5 whitespace-nowrap ${
                          isFirstCleared ? 'text-[#6A6256] line-through' : 'text-[#8A5C0C]'
                        }`}
                      >
                        <IconJade className="h-3 w-3 shrink-0" />
                        <span className="tabular-nums font-semibold">
                          +{stage.firstClearJade}
                        </span>
                      </span>
                      {stage.firstClearTickets > 0 ? (
                        <span
                          className={`inline-flex items-center gap-0.5 whitespace-nowrap ${
                            isFirstCleared ? 'text-[#6A6256] line-through' : 'text-[#B4251B]'
                          }`}
                        >
                          <IconScroll className="h-3 w-3 shrink-0" />
                          <span className="tabular-nums font-semibold">
                            +{stage.firstClearTickets}符
                          </span>
                        </span>
                      ) : null}
                      {!isFirstCleared && (stage.isBoss || stage.isElite) ? (
                        <span className="text-[9px] font-semibold text-[#1C634D] whitespace-nowrap">
                          {stage.isBoss ? '首通SSR器魂' : '首通器魂'}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    {isCurrent ? (
                      <SealBadge tone="cinnabar">当前</SealBadge>
                    ) : isCleared ? (
                      <span className="inline-flex items-center gap-0.5 rounded-[5px] border border-[#171614]/25 bg-[#EDE6D8] px-1.5 py-[1.5px] text-[10px] font-semibold text-[#171614]">
                        <IconCheck className="h-2.5 w-2.5" />
                        已通
                      </span>
                    ) : isUnlocked ? (
                      <SealBadge tone="jade">可战</SealBadge>
                    ) : (
                      <span className="inline-flex items-center rounded-[5px] border border-[#171614]/16 bg-[#FAF7F0]/75 px-1.5 py-[1.5px] text-[10px] font-medium text-[#6A6256]">
                        未启
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );

  return portalTarget ? createPortal(content, portalTarget) : content;
}
