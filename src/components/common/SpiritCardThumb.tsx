import { useState } from 'react';
import { FACTIONS, RARITY_META, STAR_META } from '@/data/factions';
import type { Faction, Rarity, SpiritDef, StarTier } from '@/types/game';

interface SpiritCardThumbProps {
  spirit: SpiritDef;
  owned?: boolean;
  level?: number;
  starTier?: StarTier;
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
}

const SIZE_CLASSES = {
  sm: 'h-[76px] w-full',
  md: 'h-[132px] w-full',
  lg: 'h-[200px] w-[144px]',
} as const;

const FACTION_PRINT_TONES: Record<Faction, { ink: string; wash: string }> = {
  chiyao: { ink: '#B8291E', wash: '#F4E1DE' },
  cangqing: { ink: '#1C634D', wash: '#DFEDE7' },
  xuanming: { ink: '#1B4163', wash: '#E0E9F1' },
  shuangjin: { ink: '#7D5710', wash: '#F2E8D2' },
};

const RARITY_PRINT_TONES: Record<
  Rarity,
  {
    fg: string;
    bg: string;
    badgeBorder: string;
    cardBorder: string;
    shadow: string;
    innerBorder?: string;
  }
> = {
  R: {
    fg: '#284B6E',
    bg: '#E4ECF2',
    badgeBorder: 'rgba(40, 75, 110, 0.36)',
    cardBorder: 'rgba(40, 75, 110, 0.32)',
    shadow: '0 3px 10px rgba(40, 75, 110, 0.08), 0 1px 2px rgba(34, 27, 19, 0.04)',
  },
  SR: {
    fg: '#5B337A',
    bg: '#EDE4F5',
    badgeBorder: 'rgba(91, 51, 122, 0.38)',
    cardBorder: 'rgba(91, 51, 122, 0.36)',
    shadow: '0 3px 11px rgba(91, 51, 122, 0.1), 0 1px 2px rgba(34, 27, 19, 0.04)',
  },
  SSR: {
    fg: '#8A5C0C',
    bg: '#F6E9C8',
    badgeBorder: 'rgba(138, 92, 12, 0.44)',
    cardBorder: 'rgba(138, 92, 12, 0.46)',
    shadow: '0 4px 14px rgba(138, 92, 12, 0.13), 0 1px 2px rgba(34, 27, 19, 0.05)',
    innerBorder: 'rgba(138, 92, 12, 0.28)',
  },
  SP: {
    fg: '#FAF7F0',
    bg: '#C62F24',
    badgeBorder: 'rgba(141, 29, 21, 0.72)',
    cardBorder: 'rgba(162, 34, 25, 0.62)',
    shadow: '0 5px 16px rgba(198, 47, 36, 0.18), 0 1px 3px rgba(23, 22, 20, 0.08)',
    innerBorder: 'rgba(198, 47, 36, 0.32)',
  },
};

const STAR_PRINT_DOTS: Record<StarTier, { fill: string; ring: string }> = {
  0: { fill: '#FAF7F0', ring: 'rgba(23, 22, 20, 0.55)' },
  1: { fill: '#1B4163', ring: '#1B4163' },
  2: { fill: '#5B337A', ring: '#5B337A' },
  3: { fill: '#8A5C0C', ring: '#8A5C0C' },
  4: { fill: '#C62F24', ring: '#9F2219' },
  5: { fill: '#1C634D', ring: '#C62F24' },
};

export function SpiritCardThumb({
  spirit,
  owned = true,
  level,
  starTier = 0,
  size = 'md',
  onClick,
}: SpiritCardThumbProps) {
  const [imgState, setImgState] = useState<{
    src: string;
    status: 'loading' | 'loaded' | 'error';
  }>({ src: spirit.portraitPath, status: 'loading' });

  const imgStatus =
    imgState.src === spirit.portraitPath ? imgState.status : 'loading';
  const portraitReady = imgStatus === 'loaded';

  const faction = FACTIONS[spirit.faction];
  const factionTone = FACTION_PRINT_TONES[spirit.faction];
  const rarity = RARITY_META[spirit.rarity];
  const rarityTone = RARITY_PRINT_TONES[spirit.rarity];
  const star = STAR_META[starTier];
  const starDot = STAR_PRINT_DOTS[starTier];
  const isSp = spirit.rarity === 'SP';

  const outerBorderColor = owned
    ? rarityTone.cardBorder
    : isSp
      ? 'rgba(162, 34, 25, 0.42)'
      : 'rgba(75, 69, 60, 0.24)';

  const outerShadow = owned
    ? rarityTone.shadow
    : '0 2px 7px rgba(34, 27, 19, 0.05)';

  const cardInner = (
    <div
      className={`relative flex flex-col overflow-hidden rounded-[11px] bg-[#FAF7F0] ${SIZE_CLASSES[size]} ${
        isSp ? 'border-[1.5px]' : 'border'
      }`}
      style={{
        borderColor: outerBorderColor,
        boxShadow: outerShadow,
      }}
    >
      {/* 满幅立绘模式（.webp 加载成功时铺满全卡，底部柔墨渐层承载姓名等级，无割裂横硬线） */}
      {imgStatus !== 'error' ? (
        <img
          src={spirit.portraitPath}
          alt={spirit.name}
          loading={size === 'lg' ? 'eager' : 'lazy'}
          onLoad={() =>
            setImgState({ src: spirit.portraitPath, status: 'loaded' })
          }
          onError={() =>
            setImgState({ src: spirit.portraitPath, status: 'error' })
          }
          className={`absolute inset-0 h-full w-full object-cover object-top transition-opacity duration-200 ${
            portraitReady
              ? owned
                ? 'opacity-100'
                : 'opacity-72 grayscale-[0.62]'
              : 'pointer-events-none opacity-0'
          }`}
        />
      ) : null}

      {/* SSR / SP 温润内缩套印细线 */}
      {rarityTone.innerBorder ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[3px] z-20 rounded-[8px] border"
          style={{
            borderColor: portraitReady
              ? 'rgba(250, 247, 240, 0.34)'
              : rarityTone.innerBorder,
          }}
        />
      ) : null}

      {/* 顶部角标（柔和圆角，低饱和框线） */}
      <div className="pointer-events-none absolute top-[5px] right-[5px] left-[5px] z-20 flex items-start justify-between gap-1">
        <span
          className={`rounded-[5px] border px-1.5 py-[1px] font-bold leading-none tracking-[0.04em] ${
            size === 'sm' ? 'text-[8px]' : 'text-[9px]'
          }`}
          style={{
            backgroundColor: rarityTone.bg,
            color: rarityTone.fg,
            borderColor: rarityTone.badgeBorder,
            boxShadow: '0 1px 3px rgba(34, 27, 19, 0.08)',
          }}
        >
          {rarity.label}
        </span>

        {size === 'sm' && owned && level !== undefined ? (
          <span className="tabular-nums rounded-[5px] bg-[#171614]/88 px-1.5 py-[1px] text-[8px] font-semibold leading-none text-[#FAF7F0]">
            {level}
          </span>
        ) : size !== 'sm' ? (
          <span
            className="rounded-[5px] border px-1.5 py-[1px] text-[9px] font-bold leading-none"
            style={{
              backgroundColor: 'rgba(250, 247, 240, 0.94)',
              color: factionTone.ink,
              borderColor: `${factionTone.ink}4D`,
            }}
          >
            {faction.shortName}
          </span>
        ) : null}
      </div>

      {portraitReady ? (
        /* 满幅立绘前景信息层：柔和墨影渐层，无生硬分割线 */
        <>
          <div className="min-h-0 flex-1" />
          <div
            className={`relative z-10 shrink-0 px-2 text-[#FAF7F0] ${
              size === 'sm' ? 'pt-4 pb-1.5 text-center' : 'pt-7 pb-1.5'
            }`}
            style={{
              background: isSp
                ? 'linear-gradient(180deg, rgba(23,22,20,0) 0%, rgba(23,22,20,0.7) 46%, rgba(23,22,20,0.92) 100%)'
                : 'linear-gradient(180deg, rgba(23,22,20,0) 0%, rgba(23,22,20,0.66) 44%, rgba(23,22,20,0.88) 100%)',
            }}
          >
            {size !== 'sm' ? (
              <>
                <div className="flex items-center justify-between gap-1">
                  <span className="font-display truncate text-[12px] font-bold leading-tight text-[#FAF7F0]">
                    {spirit.name}
                  </span>
                  {owned && level !== undefined ? (
                    <span className="tabular-nums shrink-0 text-[10px] font-semibold text-[#F5E0DC]">
                      {level}级
                    </span>
                  ) : null}
                </div>
                {owned ? (
                  <div className="mt-0.5 flex items-center gap-1">
                    <span
                      aria-hidden="true"
                      className="h-[6px] w-[6px] shrink-0 rounded-full border"
                      style={{
                        backgroundColor: starDot.fill,
                        borderColor:
                          starTier === 0 ? '#EDE6D8' : 'rgba(250,247,240,0.72)',
                      }}
                    />
                    <span className="truncate text-[9px] font-medium leading-none text-[#EDE6D8]">
                      {star.name}
                    </span>
                  </div>
                ) : (
                  <div className="mt-0.5 text-[9px] font-medium leading-none text-[#FAF7F0]">
                    未入册
                  </div>
                )}
              </>
            ) : (
              <span className="font-display block truncate text-[10px] font-bold leading-tight text-[#FAF7F0]">
                {spirit.name.length > 3 ? spirit.name.slice(-2) : spirit.name}
              </span>
            )}
          </div>
          {size === 'sm' ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-[5px] bottom-[21px] z-20 h-[7px] w-[7px] rounded-full border border-[#FAF7F0]/85"
              style={{ backgroundColor: factionTone.ink }}
            />
          ) : null}
        </>
      ) : (
        /* 缺失立绘时的温润圆印云纹兽印牌（保留未入册底栏高对比度） */
        <>
          <div
            className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden border-b border-[#171614]/12"
            style={{ backgroundColor: owned ? factionTone.wash : '#EDE7DC' }}
          >
            <div
              className={`relative flex h-full w-full flex-col items-center justify-center ${
                owned ? '' : 'opacity-76 grayscale-[0.55]'
              }`}
            >
              {/* 舒展云纹双圆底纹 */}
              <svg
                viewBox="0 0 120 120"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full"
              >
                <circle
                  cx="60"
                  cy="60"
                  r={size === 'sm' ? 38 : size === 'lg' ? 48 : 44}
                  fill="none"
                  stroke={isSp ? '#C62F24' : factionTone.ink}
                  strokeWidth="1"
                  strokeOpacity={isSp ? 0.28 : 0.22}
                />
                <circle
                  cx="60"
                  cy="60"
                  r={size === 'sm' ? 30 : size === 'lg' ? 39 : 35}
                  fill="rgba(250, 247, 240, 0.38)"
                  stroke={factionTone.ink}
                  strokeWidth="0.9"
                  strokeDasharray="3 4"
                  strokeOpacity="0.28"
                />
                <path
                  d="M12 92 C28 80, 44 96, 60 86 C76 76, 94 94, 110 82"
                  fill="none"
                  stroke={factionTone.ink}
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  strokeOpacity="0.18"
                />
                <path
                  d="M16 102 C34 92, 50 105, 68 96 C84 88, 98 101, 112 93"
                  fill="none"
                  stroke={factionTone.ink}
                  strokeWidth="1"
                  strokeLinecap="round"
                  strokeOpacity="0.12"
                />
              </svg>

              <span
                className={`font-display relative font-bold leading-none select-none ${
                  size === 'sm'
                    ? 'text-[22px]'
                    : size === 'lg'
                      ? 'text-[52px]'
                      : 'text-[32px]'
                }`}
                style={{ color: owned ? '#171614' : '#6A6256' }}
              >
                {spirit.glyph}
              </span>

              {size === 'lg' ? (
                <span
                  className="relative mt-2.5 rounded-full border px-2 py-[1.5px] text-[9px] font-semibold tracking-[0.12em]"
                  style={{
                    borderColor: `${factionTone.ink}55`,
                    color: owned ? factionTone.ink : '#6A6256',
                    backgroundColor: 'rgba(250, 247, 240, 0.92)',
                  }}
                >
                  {faction.realmTitle.slice(0, 2)}印
                </span>
              ) : null}
            </div>

            {size === 'sm' ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-[5px] bottom-[4px] h-[6px] w-[6px] rounded-full border border-[#FAF7F0]/85"
                style={{ backgroundColor: factionTone.ink }}
              />
            ) : null}
          </div>

          {/* 底部姓名与星级纸栏（严格保留未入册高对比度：非 SP #4B453C on #FAF7F0，SP #FAF7F0 on #171614） */}
          <div
            className={`relative z-10 shrink-0 px-2 ${
              size === 'sm' ? 'py-[3px] text-center' : 'py-1.5'
            } ${
              isSp
                ? 'bg-[#171614] text-[#FAF7F0]'
                : 'bg-[#FAF7F0] text-[#171614]'
            }`}
          >
            {size !== 'sm' ? (
              <>
                <div className="flex items-center justify-between gap-1">
                  <span className="font-display truncate text-[12px] font-bold leading-tight">
                    {spirit.name}
                  </span>
                  {owned && level !== undefined ? (
                    <span
                      className={`tabular-nums shrink-0 text-[10px] font-semibold ${
                        isSp ? 'text-[#F5E0DC]' : 'text-[#4B453C]'
                      }`}
                    >
                      {level}级
                    </span>
                  ) : null}
                </div>
                {owned ? (
                  <div className="mt-0.5 flex items-center gap-1">
                    <span
                      aria-hidden="true"
                      className="h-[6px] w-[6px] shrink-0 rounded-full border"
                      style={{
                        backgroundColor: starDot.fill,
                        borderColor:
                          isSp && starTier === 0 ? '#D8CEBC' : starDot.ring,
                      }}
                    />
                    <span
                      className={`truncate text-[9px] font-medium leading-none ${
                        isSp ? 'text-[#D8CEBC]' : 'text-[#4B453C]'
                      }`}
                    >
                      {star.name}
                    </span>
                  </div>
                ) : (
                  <div
                    className={`mt-0.5 text-[9px] font-medium leading-none ${
                      isSp ? 'text-[#FAF7F0]' : 'text-[#4B453C]'
                    }`}
                  >
                    未入册
                  </div>
                )}
              </>
            ) : (
              <span className="font-display block truncate text-[10px] font-bold leading-tight">
                {spirit.name.length > 3 ? spirit.name.slice(-2) : spirit.name}
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`card-interactive block rounded-[11px] text-left ${
          size === 'lg' ? '' : 'w-full'
        }`}
      >
        {cardInner}
      </button>
    );
  }

  return cardInner;
}
