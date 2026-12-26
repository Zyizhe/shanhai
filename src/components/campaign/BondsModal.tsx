import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { BONDS, calcActiveBonds, type BondDef } from '@/data/bonds';
import { FACTIONS } from '@/data/factions';
import { SPIRIT_MAP } from '@/data/spirits';
import { playTap } from '@/utils/sfx';
import {
  IconClose,
  IconScroll,
  IconSpark,
} from '@/components/common/WoodcutIcons';

interface BondsModalProps {
  open: boolean;
  onClose: () => void;
  deployedSpiritIds: string[];
  ownedSpiritIds: string[];
}

type BondStatus = 'active' | 'ready' | 'missing';

function getBondStatus(
  bondId: string,
  activeSet: Set<string>,
  readySet: Set<string>,
): BondStatus {
  if (activeSet.has(bondId)) return 'active';
  if (readySet.has(bondId)) return 'ready';
  return 'missing';
}

function formatStatBadges(bond: BondDef): string[] {
  const b = bond.statBonus;
  const items: string[] = [];
  if (b.atkPct) items.push(`全队攻击 +${Math.round(b.atkPct * 100)}%`);
  if (b.hpPct) items.push(`全队生命 +${Math.round(b.hpPct * 100)}%`);
  if (b.critRate) items.push(`全队暴击 +${Math.round(b.critRate * 100)}%`);
  if (b.critDmg) items.push(`全队暴伤 +${Math.round(b.critDmg * 100)}%`);
  if (b.spdFlat) items.push(`全队速度 +${b.spdFlat}`);
  if (b.healPct) items.push(`治疗效果 +${Math.round(b.healPct * 100)}%`);
  if (b.dmgReducePct) items.push(`所受伤害 -${Math.round(b.dmgReducePct * 100)}%`);
  if (b.enemyDefBreakPct) {
    items.push(`开局破甲+${Math.round(b.enemyDefBreakPct * 100)}% (8s)`);
  }
  return items;
}

function BondSpiritAvatar({
  spiritId,
  deployed,
  owned,
  accentColor,
  compact = false,
}: {
  spiritId: string;
  deployed: boolean;
  owned: boolean;
  accentColor: string;
  compact?: boolean;
}) {
  const spirit = SPIRIT_MAP[spiritId];
  const [imgState, setImgState] = useState<'loading' | 'loaded' | 'error'>(
    'loading',
  );

  if (!spirit) return null;
  const factionColor = FACTIONS[spirit.faction].color;
  const sizeClass = compact ? 'h-[48px] w-[36px]' : 'h-[58px] w-[44px]';

  const borderColor = deployed
    ? accentColor
    : owned
      ? 'rgba(28, 99, 77, 0.5)'
      : 'rgba(23, 22, 20, 0.22)';

  const boxShadow = deployed
    ? `0 0 0 1px ${accentColor}55, 0 3px 10px ${accentColor}2A`
    : '0 2px 5px rgba(34, 27, 19, 0.08)';

  return (
    <div className="flex shrink-0 flex-col items-center gap-[3px]">
      <div
        className={`relative overflow-hidden rounded-[8px] border-[1.5px] bg-[#EDE6D8] ${sizeClass}`}
        style={{ borderColor, boxShadow }}
        title={spirit.name}
      >
        {imgState !== 'error' ? (
          <img
            src={spirit.portraitPath}
            alt={spirit.name}
            loading="lazy"
            onLoad={() => setImgState('loaded')}
            onError={() => setImgState('error')}
            className={`h-full w-full object-cover object-top transition-opacity duration-200 ${
              imgState === 'loaded'
                ? owned || deployed
                  ? 'opacity-100'
                  : 'opacity-58 grayscale-[0.78]'
                : 'opacity-0'
            }`}
          />
        ) : null}

        {imgState !== 'loaded' ? (
          <div
            className={`absolute inset-0 flex items-center justify-center ${
              owned || deployed ? '' : 'opacity-65 grayscale-[0.6]'
            }`}
            style={{ backgroundColor: `${factionColor}1F` }}
          >
            <span
              className={`font-display font-bold leading-none ${
                compact ? 'text-[16px]' : 'text-[20px]'
              }`}
              style={{ color: owned || deployed ? '#171614' : '#6A6256' }}
            >
              {spirit.glyph}
            </span>
          </div>
        ) : null}

        {deployed ? (
          <span
            aria-hidden="true"
            className="absolute right-[2px] bottom-[2px] h-[6px] w-[6px] rounded-full border border-[#FAF7F0]"
            style={{ backgroundColor: accentColor }}
          />
        ) : owned ? (
          <span
            aria-hidden="true"
            className="absolute right-[2px] bottom-[2px] h-[6px] w-[6px] rounded-full border border-[#FAF7F0] bg-[#1C634D]"
          />
        ) : null}
      </div>

      <span
        className={`font-display max-w-[44px] truncate text-[9px] font-semibold leading-none ${
          deployed
            ? 'text-[#171614]'
            : owned
              ? 'text-[#1C634D]'
              : 'text-[#6A6256]'
        }`}
      >
        {spirit.name.length > 3 ? spirit.name.slice(-3) : spirit.name}
      </span>
    </div>
  );
}

function BondConnectorGlyph({
  active,
  ready,
  accentColor,
}: {
  active: boolean;
  ready: boolean;
  accentColor: string;
}) {
  const stroke = active ? '#C59632' : ready ? '#1C634D' : '#9B9283';
  const coreFill = active ? accentColor : ready ? '#1C634D' : '#D8CEBC';

  return (
    <svg
      viewBox="0 0 22 22"
      aria-hidden="true"
      className="h-[18px] w-[18px] shrink-0 -translate-y-[6px]"
    >
      <path
        d="M1 11 H6 M16 11 H21"
        stroke={stroke}
        strokeWidth={active ? 1.8 : 1.2}
        strokeLinecap="round"
        strokeOpacity={active ? 0.95 : 0.65}
      />
      <path
        d="M11 4 L17 11 L11 18 L5 11 Z"
        fill={active ? '#F6E9C8' : '#FAF7F0'}
        stroke={stroke}
        strokeWidth={active ? 1.5 : 1.15}
      />
      <circle cx="11" cy="11" r={active ? 2.6 : 2} fill={coreFill} />
    </svg>
  );
}

function StatusStamp({ status }: { status: BondStatus }) {
  if (status === 'active') {
    return (
      <span
        className="inline-flex shrink-0 items-center rounded-[5px] border border-[#D4A853]/85 px-1.5 py-[2px] text-[9.5px] font-bold leading-none tracking-[0.04em] text-[#FAF7F0] whitespace-nowrap"
        style={{
          background: 'linear-gradient(135deg, #B8291E 0%, #9E6E14 100%)',
          boxShadow: '0 2px 6px rgba(184, 41, 30, 0.28)',
        }}
      >
        阵中已激活
      </span>
    );
  }
  if (status === 'ready') {
    return (
      <span className="inline-flex shrink-0 items-center rounded-[5px] border border-[#1C634D]/45 bg-[#DCECE5] px-1.5 py-[2px] text-[9.5px] font-bold leading-none tracking-[0.04em] text-[#1C634D] whitespace-nowrap">
        已集齐可编队
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center rounded-[5px] border border-[#171614]/22 bg-[#EDE6D8] px-1.5 py-[2px] text-[9.5px] font-semibold leading-none tracking-[0.04em] text-[#4B453C] whitespace-nowrap">
      待集齐
    </span>
  );
}

export function BondsModal({
  open,
  onClose,
  deployedSpiritIds,
  ownedSpiritIds,
}: BondsModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        playTap();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const deployedSet = new Set(deployedSpiritIds);
  const ownedSet = new Set([...ownedSpiritIds, ...deployedSpiritIds]);
  const activeBonds = calcActiveBonds(deployedSpiritIds);
  const readyBonds = calcActiveBonds(Array.from(ownedSet));
  const activeSet = new Set(activeBonds.map((b) => b.id));
  const readySet = new Set(readyBonds.map((b) => b.id));

  const readyOnlyCount = BONDS.filter(
    (b) => !activeSet.has(b.id) && readySet.has(b.id),
  ).length;
  const missingCount = BONDS.length - activeBonds.length - readyOnlyCount;

  const portalTarget =
    typeof document !== 'undefined'
      ? document.querySelector('.phone-frame')
      : null;

  const content = (
    <div
      className="absolute inset-0 z-[55] flex items-center justify-center p-2.5"
      style={{ backgroundColor: 'rgba(23, 22, 20, 0.72)' }}
      onClick={() => {
        playTap();
        onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="山海宿命羁绊图谱"
        className="relative flex max-h-[90%] w-full flex-col overflow-hidden rounded-[15px] border-[1.5px] border-[#171614]/58 bg-[#FAF7F0] p-[5px]"
        style={{
          boxShadow:
            '0 18px 44px rgba(23, 22, 20, 0.36), 0 4px 12px rgba(23, 22, 20, 0.14)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[11px] border border-[#171614]/15 bg-[#FAF7F0]">
          {/* 头部 */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#171614]/14 bg-[#EDE6D8] px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] border border-[#9E6E14]/38 bg-[#F6E9C8] text-[#8A5C0C]">
                <IconScroll className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <h2 className="font-display truncate text-[16px] font-bold leading-tight tracking-[0.06em] text-[#171614]">
                  山海宿命羁绊
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                playTap();
                onClose();
              }}
              aria-label="关闭羁绊图谱"
              className="btn-chop-paper flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] text-[#171614]"
            >
              <IconClose className="h-4 w-4" />
            </button>
          </div>

          <div className="scroll-pane min-h-0 flex-1 space-y-2.5 p-2.5">
            {/* 顶部玄墨总览铭牌 */}
            <div className="rounded-[11px] border border-[#171614]/80 bg-gradient-to-br from-[#2B2621] via-[#1C1A17] to-[#151412] px-3 py-2.5 text-[#FAF7F0]">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[10px] font-medium tracking-[0.06em] text-[#D8CEBC]">
                    <IconSpark className="h-3 w-3 shrink-0 text-[#E5C989]" />
                    <span>上阵即启常驻光环 · 大招自动触发连携</span>
                  </div>
                </div>
                <span className="tabular-nums shrink-0 rounded-[5px] border border-[#E5C989]/40 bg-[#FAF7F0]/10 px-2 py-[2px] text-[10px] font-bold text-[#F5E7C6]">
                  共 {BONDS.length} 组
                </span>
              </div>

              <div className="mt-2 grid grid-cols-3 divide-x divide-[#FAF7F0]/14 border-t border-[#FAF7F0]/14 pt-2 text-center">
                <div className="pr-1">
                  <div className="tabular-nums text-[15px] font-bold leading-none text-[#F2B86B]">
                    {activeBonds.length}
                  </div>
                  <div className="mt-1 text-[9.5px] text-[#D8CEBC]">阵中已激活</div>
                </div>
                <div className="px-1">
                  <div className="tabular-nums text-[15px] font-bold leading-none text-[#7BE5CB]">
                    {readyOnlyCount}
                  </div>
                  <div className="mt-1 text-[9.5px] text-[#D8CEBC]">已集齐待编</div>
                </div>
                <div className="pl-1">
                  <div className="tabular-nums text-[15px] font-bold leading-none text-[#CFC5B4]">
                    {missingCount}
                  </div>
                  <div className="mt-1 text-[9.5px] text-[#D8CEBC]">待集齐</div>
                </div>
              </div>
            </div>

            {/* 6 组宿命羁绊卡片 */}
            <div className="space-y-2">
              {BONDS.map((bond) => {
                const status = getBondStatus(bond.id, activeSet, readySet);
                const isActive = status === 'active';
                const isReady = status === 'ready';
                const statBadges = formatStatBadges(bond);

                const cardBorder = isActive
                  ? `${bond.accentColor}88`
                  : isReady
                    ? 'rgba(28, 99, 77, 0.36)'
                    : 'rgba(23, 22, 20, 0.16)';

                const cardBg = isActive
                  ? 'linear-gradient(180deg, #FDF9F0 0%, #FAF2E6 100%)'
                  : '#FAF7F0';

                return (
                  <article
                    key={bond.id}
                    className="relative overflow-hidden rounded-[11px] border px-2.5 py-2.5"
                    style={{
                      borderColor: cardBorder,
                      background: cardBg,
                      boxShadow: isActive
                        ? `0 4px 14px ${bond.accentColor}1C, 0 1px 2px rgba(23,22,20,0.05)`
                        : '0 2px 6px rgba(34, 27, 19, 0.04)',
                    }}
                  >
                    {/* 激活左饰朱金竖栏 */}
                    {isActive ? (
                      <span
                        aria-hidden="true"
                        className="absolute top-0 bottom-0 left-0 w-[3px]"
                        style={{
                          background: `linear-gradient(180deg, ${bond.accentColor} 0%, #C59632 100%)`,
                        }}
                      />
                    ) : isReady ? (
                      <span
                        aria-hidden="true"
                        className="absolute top-0 bottom-0 left-0 w-[3px] bg-[#1C634D]/75"
                      />
                    ) : null}

                    {/* 上半区：左侧双神兽高清头像 + 金色连接符纹；右侧羁绊名、状态印章、副标题 */}
                    <div className="flex items-start gap-2.5">
                      <div className="flex shrink-0 items-center gap-[2px] pt-0.5">
                        {bond.mode === 'all' ? (
                          <>
                            <BondSpiritAvatar
                              spiritId={bond.requiredSpiritIds[0]}
                              deployed={deployedSet.has(bond.requiredSpiritIds[0])}
                              owned={ownedSet.has(bond.requiredSpiritIds[0])}
                              accentColor={bond.accentColor}
                            />
                            <BondConnectorGlyph
                              active={isActive}
                              ready={isReady}
                              accentColor={bond.accentColor}
                            />
                            <BondSpiritAvatar
                              spiritId={bond.requiredSpiritIds[1]}
                              deployed={deployedSet.has(bond.requiredSpiritIds[1])}
                              owned={ownedSet.has(bond.requiredSpiritIds[1])}
                              accentColor={bond.accentColor}
                            />
                          </>
                        ) : (
                          <>
                            <BondSpiritAvatar
                              spiritId={bond.requiredSpiritIds[0]}
                              deployed={deployedSet.has(bond.requiredSpiritIds[0])}
                              owned={ownedSet.has(bond.requiredSpiritIds[0])}
                              accentColor={bond.accentColor}
                              compact
                            />
                            <BondConnectorGlyph
                              active={isActive}
                              ready={isReady}
                              accentColor={bond.accentColor}
                            />
                            <div className="flex flex-col items-center gap-[2px]">
                              <div className="flex items-center gap-[3px]">
                                {(bond.optionalSpiritIds ?? []).map((optId) => (
                                  <BondSpiritAvatar
                                    key={optId}
                                    spiritId={optId}
                                    deployed={deployedSet.has(optId)}
                                    owned={ownedSet.has(optId)}
                                    accentColor={bond.accentColor}
                                    compact
                                  />
                                ))}
                              </div>
                              <span className="rounded-[4px] border border-[#5B337A]/28 bg-[#EDE4F5] px-1.5 py-[0.5px] text-[8px] font-bold leading-none text-[#5B337A]">
                                任一成阵
                              </span>
                            </div>
                          </>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-1.5">
                          <h3
                            className="font-display truncate text-[14.5px] font-bold leading-tight tracking-[0.04em]"
                            style={{ color: isActive ? bond.accentColor : '#171614' }}
                          >
                            {bond.name}
                          </h3>
                          <StatusStamp status={status} />
                        </div>

                        <p className="mt-1 text-[10.5px] font-medium leading-[1.35] text-[#4B453C]">
                          {bond.tagline}
                        </p>

                        {/* 常驻光环数值 */}
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {statBadges.map((badge) => (
                            <span
                              key={badge}
                              className="inline-flex items-center rounded-[5px] border px-1.5 py-[1.5px] text-[9.5px] font-bold leading-none whitespace-nowrap"
                              style={{
                                borderColor: isActive
                                  ? `${bond.accentColor}4D`
                                  : 'rgba(138, 92, 12, 0.28)',
                                backgroundColor: isActive
                                  ? `${bond.accentColor}14`
                                  : '#F5EFE1',
                                color: isActive ? bond.accentColor : '#7D5710',
                              }}
                            >
                              {badge}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* 下半区：实战连携追击与原典简注 */}
                    <div className="mt-2 space-y-1.5 border-t border-[#171614]/10 pt-2">
                      <div className="flex items-start gap-1.5">
                        <span
                          className="mt-[1px] shrink-0 rounded-[4px] border px-1 py-[1px] text-[8.5px] font-bold leading-none text-[#FAF7F0]"
                          style={{
                            backgroundColor: isActive ? bond.accentColor : '#6A6256',
                            borderColor: isActive ? bond.accentColor : '#6A6256',
                          }}
                        >
                          连携
                        </span>
                        <p className="text-[10.5px] leading-[1.42] text-[#2A2621]">
                          {bond.comboDesc}
                        </p>
                      </div>

                      <p className="font-display text-[9.5px] leading-[1.4] text-[#6A6256]">
                        {bond.classicNote}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          {/* 底部收起按钮 */}
          <div className="shrink-0 border-t border-[#171614]/12 bg-[#EDE6D8]/70 px-3 py-2">
            <button
              type="button"
              onClick={() => {
                playTap();
                onClose();
              }}
              className="btn-chop-paper flex h-[38px] w-full items-center justify-center rounded-[10px] text-[13px] font-bold tracking-[0.08em] text-[#171614]"
            >
              收起羁绊图谱
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return portalTarget ? createPortal(content, portalTarget) : content;
}
