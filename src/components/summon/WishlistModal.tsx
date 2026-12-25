import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { SealBadge } from '@/components/common/SealBadge';
import { SpiritCardThumb } from '@/components/common/SpiritCardThumb';
import { IconCheck, IconClose, IconSpark } from '@/components/common/WoodcutIcons';
import { FACTIONS, ROLE_META } from '@/data/factions';
import { SPIRITS_BY_RARITY } from '@/data/spirits';
import { useGameStore } from '@/store/useGameStore';
import type { SpiritDef } from '@/types/game';
import { playTap } from '@/utils/sfx';

interface WishlistModalProps {
  open: boolean;
  onClose: () => void;
}

export function WishlistModal({ open, onClose }: WishlistModalProps) {
  const wishlistSpiritId = useGameStore((s) => s.save.gacha.wishlistSpiritId);
  const ownedSpirits = useGameStore((s) => s.save.spirits);
  const setWishlist = useGameStore((s) => s.setWishlist);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSelect = (spiritId: string) => {
    playTap();
    setWishlist(spiritId);
    onClose();
  };

  const handleClear = () => {
    playTap();
    setWishlist(null);
    onClose();
  };

  const renderSection = (title: string, tag: string, list: SpiritDef[]) => (
    <section className="space-y-2">
      <div className="fishtail-divider">
        <span className="font-display text-[12px] font-bold tracking-[0.08em]">
          {title}
        </span>
        <span className="text-[10px] text-[#D8CEBC]">{tag}</span>
      </div>

      <div className="grid grid-cols-1 gap-2">
        {list.map((spirit) => {
          const selected = wishlistSpiritId === spirit.id;
          const owned = Boolean(ownedSpirits[spirit.id]);
          const faction = FACTIONS[spirit.faction];
          return (
            <button
              key={spirit.id}
              type="button"
              onClick={() => handleSelect(spirit.id)}
              aria-pressed={selected}
              className={`relative flex items-center gap-2.5 rounded-[11px] border p-2 text-left transition-[transform,background-color,border-color,box-shadow] duration-150 active:scale-[0.985] ${
                selected
                  ? 'border-[#C62F24] bg-[#F5E0DC]/55 shadow-[0_4px_12px_rgba(198,47,36,0.14)]'
                  : 'border-[#171614]/18 bg-[#FAF7F0] hover:bg-[#EFE8DA]/75'
              }`}
            >
              <div className="w-[62px] shrink-0">
                <SpiritCardThumb spirit={spirit} owned={owned} size="sm" />
              </div>

              <div className="min-w-0 flex-1 pr-12">
                <div className="flex items-center gap-1.5">
                  <span className="font-display truncate text-[14px] font-bold text-[#171614]">
                    {spirit.name}
                  </span>
                  {owned ? (
                    <span className="shrink-0 rounded-[4px] bg-[#DCECE5] px-1.5 py-[1px] text-[9px] font-semibold text-[#1C634D]">
                      已收录
                    </span>
                  ) : null}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px] text-[#4B453C]">
                  <span className="rounded-[4px] border border-[#171614]/16 bg-[#EDE6D8] px-1.5 py-[1px] font-medium">
                    {faction.name}
                  </span>
                  <span className="rounded-[4px] border border-[#171614]/16 bg-[#FAF7F0] px-1.5 py-[1px] font-medium">
                    {ROLE_META[spirit.role].label}
                  </span>
                </div>
                <p className="mt-1 truncate text-[10px] text-[#6A6256]">
                  {spirit.archetypeTag}
                </p>
              </div>

              {/* 右上朱砂方印选中标记 */}
              {selected ? (
                <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-0.5 rounded-[5px] border border-[#8D1D15] bg-[#C62F24] px-1.5 py-1 text-[9.5px] font-bold leading-none text-[#FAF7F0] shadow-[0_2px_6px_rgba(198,47,36,0.28)]">
                  <IconCheck className="h-2.5 w-2.5" />
                  心愿
                </span>
              ) : (
                <span className="absolute top-2.5 right-2.5 rounded-[5px] border border-[#171614]/18 bg-[#EDE6D8]/75 px-1.5 py-1 text-[9.5px] font-semibold leading-none text-[#6A6256]">
                  选定
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );

  const modal = (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center p-3.5"
      style={{ backgroundColor: 'rgba(23, 22, 20, 0.68)' }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="自选心愿单"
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
                自选心愿单
              </h2>
              <SealBadge tone="cinnabar">45% 权重UP</SealBadge>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭心愿单"
              className="btn-chop-paper flex h-7 w-7 items-center justify-center rounded-[9px] text-[#171614]"
            >
              <IconClose className="h-4 w-4" />
            </button>
          </div>

          {/* 提示说明 */}
          <div className="shrink-0 border-b border-[#171614]/10 bg-[#F5F1E8] px-3.5 py-2 text-[11px] leading-relaxed text-[#4B453C]">
            <IconSpark className="mr-1 -mt-0.5 inline h-3 w-3 text-[#B4251B]" />
            出金或显圣命中对应稀有度时，心愿神兽享 <strong>45%</strong> 定向权重（常驻与限定池通用）。
          </div>

          {/* 滚动列表 */}
          <div className="scroll-pane flex-1 space-y-3.5 p-3">
            {renderSection('SP · 太古至灵', `${SPIRITS_BY_RARITY.SP.length} 尊`, SPIRITS_BY_RARITY.SP)}
            {renderSection('SSR · 镇世神兽', `${SPIRITS_BY_RARITY.SSR.length} 尊`, SPIRITS_BY_RARITY.SSR)}
          </div>

          {/* 底部 */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#171614]/12 bg-[#EDE6D8]/70 px-3 py-2">
            <button
              type="button"
              onClick={handleClear}
              disabled={!wishlistSpiritId}
              className="btn-chop-paper px-3 py-1.5 text-[11px] text-[#4B453C]"
            >
              暂不指定
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn-chop-ink px-4 py-1.5 text-[11px]"
            >
              完成
            </button>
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
