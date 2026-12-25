import { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { SealBadge } from '@/components/common/SealBadge';
import { IconClock, IconClose, IconScroll } from '@/components/common/WoodcutIcons';
import { SPIRIT_MAP } from '@/data/spirits';
import { useGameStore } from '@/store/useGameStore';
import type { Rarity } from '@/types/game';

interface GachaHistoryModalProps {
  open: boolean;
  onClose: () => void;
}

const RARITY_TAG_STYLE: Record<Rarity, string> = {
  SP: 'bg-[#C62F24] text-[#FAF7F0] border-[#8D1D15]',
  SSR: 'bg-[#F6E9C8] text-[#8A5C0C] border-[#8A5C0C]/45',
  SR: 'bg-[#EDE4F5] text-[#5B337A] border-[#5B337A]/38',
  R: 'bg-[#E4ECF2] text-[#284B6E] border-[#284B6E]/34',
};

function formatPullTime(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const sec = String(d.getSeconds()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${min}:${sec}`;
}

export function GachaHistoryModal({ open, onClose }: GachaHistoryModalProps) {
  const records = useGameStore((s) => s.save.gacha.records);
  const totalPulls = useGameStore((s) => s.save.gacha.totalPulls);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const stats = useMemo(() => {
    const counts = { SP: 0, SSR: 0, SR: 0, R: 0 };
    for (const r of records) {
      counts[r.rarity] += 1;
    }
    return counts;
  }, [records]);

  if (!open) return null;

  const modal = (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center p-3.5"
      style={{ backgroundColor: 'rgba(23, 22, 20, 0.68)' }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="抽卡记录"
        className="relative flex max-h-[85%] w-full flex-col overflow-hidden rounded-[14px] border-[1.5px] border-[#171614]/55 bg-[#FAF7F0] p-[5px]"
        style={{
          boxShadow:
            '0 18px 44px rgba(23, 22, 20, 0.34), 0 4px 12px rgba(23, 22, 20, 0.14)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[10px] border border-[#171614]/15 bg-[#FAF7F0]">
          {/* 头部 */}
          <div className="flex shrink-0 items-center justify-between border-b border-[#171614]/14 bg-[#EDE6D8] px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-[16px] font-bold tracking-[0.06em] text-[#171614]">
                抽卡记录
              </h2>
              <SealBadge tone="ink">
                <span className="tabular-nums">累计 {totalPulls} 抽</span>
              </SealBadge>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭抽卡记录"
              className="btn-chop-paper flex h-7 w-7 items-center justify-center rounded-[9px] text-[#171614]"
            >
              <IconClose className="h-4 w-4" />
            </button>
          </div>

          {/* 近期分布统计 */}
          <div className="grid shrink-0 grid-cols-4 divide-x divide-[#D0C4AE]/70 border-b border-[#171614]/12 bg-[#F5F1E8] py-2 text-center text-[10px]">
            <div className="px-1">
              <span className="font-bold text-[#B4251B]">SP</span>{' '}
              <span className="tabular-nums font-bold text-[#171614]">{stats.SP}</span>
            </div>
            <div className="px-1">
              <span className="font-bold text-[#8A5C0C]">SSR</span>{' '}
              <span className="tabular-nums font-bold text-[#171614]">{stats.SSR}</span>
            </div>
            <div className="px-1">
              <span className="font-bold text-[#5B337A]">SR</span>{' '}
              <span className="tabular-nums font-bold text-[#171614]">{stats.SR}</span>
            </div>
            <div className="px-1">
              <span className="font-bold text-[#284B6E]">R</span>{' '}
              <span className="tabular-nums font-bold text-[#171614]">{stats.R}</span>
            </div>
          </div>

          {/* 记录列表 */}
          <div className="scroll-pane flex-1 p-3">
            {records.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-14 text-center text-[#6A6256]">
                <IconScroll className="h-7 w-7 opacity-45" />
                <p className="font-display text-[13px] font-bold text-[#4B453C]">
                  暂无召唤记录
                </p>
                <p className="text-[11px]">前往灵坛绘符启阵后，最近 100 抽将铭刻于此。</p>
              </div>
            ) : (
              <ul className="divide-y divide-[#171614]/10 rounded-[10px] border border-[#171614]/14 bg-[#FAF7F0]">
                {records.slice(0, 100).map((rec) => {
                  const spirit = SPIRIT_MAP[rec.spiritId];
                  const isLimited = rec.poolId === 'limited_up';
                  return (
                    <li
                      key={rec.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 text-[11px]"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`inline-flex w-[34px] shrink-0 items-center justify-center rounded-[5px] border py-[2px] text-[9px] font-bold leading-none ${RARITY_TAG_STYLE[rec.rarity]}`}
                        >
                          {rec.rarity}
                        </span>
                        <span className="font-display truncate text-[12.5px] font-bold text-[#171614]">
                          {spirit ? spirit.name : rec.spiritId}
                        </span>
                        <span
                          className={`inline-flex shrink-0 items-center justify-center rounded-[4px] px-1 py-[1px] text-[8.5px] font-bold leading-none ${
                            rec.isNew
                              ? 'bg-[#C62F24] text-[#FAF7F0]'
                              : 'bg-[#EDE6D8] text-[#4B453C]'
                          }`}
                        >
                          {rec.isNew ? '新' : '重'}
                        </span>
                      </div>

                      <div className="shrink-0 text-right">
                        <div className="text-[9.5px] font-medium text-[#4B453C]">
                          {isLimited ? '限定 UP' : '常驻池'}
                        </div>
                        <div className="tabular-nums flex items-center justify-end gap-0.5 text-[9px] text-[#6A6256]">
                          <IconClock className="h-2.5 w-2.5" />
                          {formatPullTime(rec.timestamp)}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="shrink-0 border-t border-[#171614]/12 bg-[#EDE6D8]/65 px-3.5 py-2 text-center text-[10px] text-[#6A6256]">
            展示最近 {Math.min(100, records.length)} 条记录 · 最多保留 100 条
          </div>
        </div>
      </div>
    </div>
  );

  const portalTarget =
    typeof document !== 'undefined'
      ? (document.querySelector('.phone-frame') as HTMLElement | null)
      : null;

  return portalTarget ? createPortal(modal, portalTarget) : modal;
}
