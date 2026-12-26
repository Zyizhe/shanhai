import { useEffect, useMemo, useState } from 'react';
import { FACTIONS } from '@/data/factions';
import { getSpiritUltQuote } from '@/data/ultQuotes';
import type { Faction } from '@/types/game';
import { playSpiritVoice } from '@/utils/voice';
import '@/styles/battle-v2.css';

export interface UltCutinPayload {
  id: number;
  unitName: string;
  skillName: string;
  spiritId: string;
  side: 'ally' | 'enemy';
  faction: Faction;
  rarity: 'SSR' | 'SP';
  portraitPath: string;
  glyph: string;
  /** 实际展示时长（ms）：常规 ~950ms，4x 倍速 ~780ms */
  durationMs: number;
}

interface BattleUltCutinProps {
  cutin: UltCutinPayload;
  onDismiss: () => void;
}

const SPEED_STREAKS = Array.from({ length: 14 }, (_, idx) => ({
  id: idx,
  topPct: 6 + ((idx * 19) % 86),
  widthPct: 24 + ((idx * 13) % 34),
  delayMs: (idx * 37) % 240,
  durMs: 280 + ((idx * 43) % 210),
  opacity: idx % 3 === 0 ? 0.92 : idx % 2 === 0 ? 0.68 : 0.45,
}));

const ZHULONG_CLOSED_SRC = './assets/live25d/zhulong/character-closed.webp';
const ZHULONG_OPEN_SRC = './assets/live25d/zhulong/character-open.webp';
const ZHULONG_WHEEL_SRC = './assets/live25d/zhulong/wheel.webp';

export function BattleUltCutin({ cutin, onDismiss }: BattleUltCutinProps) {
  const isSp = cutin.rarity === 'SP';
  const isZhulong = cutin.spiritId === 'zhulong';
  const [zhulongOpen, setZhulongOpen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [zhulongAssetFailed, setZhulongAssetFailed] = useState(false);

  // 挂载即尝试播放神兽大招语音（未录制的神兽自动优雅静默）
  useEffect(() => {
    playSpiritVoice(cutin.spiritId);
  }, [cutin.id, cutin.spiritId]);

  // SP 烛龙：前半瞬闭目永夜 → 中段骤然睁目极光裂屏
  useEffect(() => {
    setZhulongOpen(false);
    if (!isZhulong) return;
    const switchAt = Math.round(cutin.durationMs * 0.42);
    const timer = window.setTimeout(() => {
      setZhulongOpen(true);
    }, switchAt);
    return () => window.clearTimeout(timer);
  }, [cutin.id, cutin.durationMs, isZhulong]);

  const palette = useMemo(() => {
    if (isZhulong && !zhulongOpen) {
      return {
        outerEdge: '#38BDF8',
        innerEdge: '#93C5FD',
        coreEdge: '#E0F2FE',
        streakColor: '#60A5FA',
        titleShadow: '0 3px 0 #090C1A, 0 0 18px rgba(56, 189, 248, 0.72)',
        accentText: '#BAE6FD',
        sealBg: '#1B4163',
        sealBorder: '#7DD3FC',
        sealText: '瞑晦',
      };
    }
    if (isZhulong && zhulongOpen) {
      return {
        outerEdge: '#E03A2B',
        innerEdge: '#38BDF8',
        coreEdge: '#FFF4B8',
        streakColor: '#5EEAD4',
        titleShadow: '0 3px 0 #1A0810, 0 0 22px rgba(94, 234, 212, 0.88)',
        accentText: '#FFF4B8',
        sealBg: '#C62F24',
        sealBorder: '#FFF4B8',
        sealText: '视明',
      };
    }
    if (isSp) {
      return {
        outerEdge: '#E03A2B',
        innerEdge: '#F0B93A',
        coreEdge: '#FFF4B8',
        streakColor: '#F6CF69',
        titleShadow: '0 3px 0 #2D0806, 0 0 22px rgba(246, 207, 105, 0.88)',
        accentText: '#FFF4B8',
        sealBg: '#C62F24',
        sealBorder: '#FFF4B8',
        sealText: '太古',
      };
    }
    // SSR：紫霞金锋光带
    return {
      outerEdge: '#A855F7',
      innerEdge: '#F5D276',
      coreEdge: '#F3E8FF',
      streakColor: '#E9D5FF',
      titleShadow: '0 3px 0 #1E0C36, 0 0 20px rgba(168, 85, 247, 0.86)',
      accentText: '#FDE68A',
      sealBg: '#C62F24',
      sealBorder: '#F5D276',
      sealText: '奥义',
    };
  }, [isSp, isZhulong, zhulongOpen]);

  const bandClass = isZhulong
    ? zhulongOpen
      ? 'b2-cutin-band-zhulong-open'
      : 'b2-cutin-band-zhulong-closed'
    : isSp
      ? 'b2-cutin-band-sp'
      : 'b2-cutin-band-ssr';

  const factionDef = FACTIONS[cutin.faction];
  const ultQuote = useMemo(() => getSpiritUltQuote(cutin.spiritId), [cutin.spiritId]);
  const skillParts = cutin.skillName.split('·').map((s) => s.trim()).filter(Boolean);
  const displaySkillPrimary = skillParts[0] ?? cutin.skillName;
  const displaySkillSub = skillParts.length > 1 ? skillParts.slice(1).join('·') : null;

  return (
    <div
      key={cutin.id}
      role="button"
      tabIndex={0}
      aria-label={`${cutin.unitName}释放${cutin.skillName}，点击跳过`}
      onClick={onDismiss}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onDismiss();
        }
      }}
      style={{ ['--cutin-dur' as string]: `${cutin.durationMs}ms` }}
      className="b2-cutin-backdrop absolute inset-0 z-[38] cursor-pointer overflow-hidden select-none"
    >
      {/* 烛龙睁目极光瞬闪 / SP 裂屏瞬闪 */}
      {isZhulong && zhulongOpen ? (
        <div
          aria-hidden="true"
          className="b2-cutin-flash pointer-events-none absolute inset-0 z-[4]"
          style={{
            background:
              'linear-gradient(156deg, rgba(56,189,248,0.18) 0%, rgba(255,244,184,0.68) 48%, rgba(224,58,43,0.28) 100%)',
          }}
        />
      ) : null}

      {/* 45° 斜切平行四边形大特写带：polygon(0% 56%, 100% 18%, 100% 56%, 0% 94%) */}
      <div className={`b2-cutin-band ${bandClass} pointer-events-none absolute inset-0 z-[1]`}>
        {/* 高速斜向速度线（沿平行斜角 -21deg 方向冲刺） */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ transform: 'rotate(-20.8deg) scale(1.22)' }}
        >
          {SPEED_STREAKS.map((st) => (
            <span
              key={st.id}
              className="b2-cutin-speed-streak"
              style={{
                top: `${st.topPct}%`,
                left: '-18%',
                width: `${st.widthPct}%`,
                opacity: st.opacity,
                background: `linear-gradient(90deg, rgba(255,255,255,0) 0%, ${palette.streakColor} 65%, #FFFFFF 100%)`,
                ['--streak-dur' as string]: `${st.durMs}ms`,
                ['--streak-delay' as string]: `${st.delayMs}ms`,
              }}
            />
          ))}
        </div>

        {/* 装饰暗纹圆环（增强层次，纯 CSS/SVG 无 blur） */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[61%] left-[30%] h-[230px] w-[230px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#FAF7F0]/20"
        />

        {/* SP 烛龙专属：日月轮盘旋转 + 睁目极光带 */}
        {isZhulong && !zhulongAssetFailed ? (
          <>
            <img
              src={ZHULONG_WHEEL_SRC}
              alt=""
              aria-hidden="true"
              draggable={false}
              decoding="sync"
              onError={() => setZhulongAssetFailed(true)}
              className={`pointer-events-none absolute top-[59%] left-[30%] h-[228px] w-[228px] object-contain ${
                zhulongOpen ? 'b2-zhulong-wheel-open opacity-95' : 'b2-zhulong-wheel-closed opacity-62'
              }`}
            />
            {zhulongOpen ? (
              <div
                aria-hidden="true"
                className="b2-zhulong-aurora pointer-events-none absolute top-[52%] -left-[10%] h-[96px] w-[130%]"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(56,189,248,0) 0%, rgba(56,189,248,0.58) 28%, rgba(255,244,184,0.84) 52%, rgba(224,58,43,0.52) 78%, rgba(224,58,43,0) 100%)',
                }}
              />
            ) : null}
          </>
        ) : null}

        {/* 高清立绘大特写高速斜入 → 中央顿住定格 */}
        <div className="b2-cutin-hero pointer-events-none absolute inset-0">
          {isZhulong && !zhulongAssetFailed ? (
            <div className="relative h-full w-full">
              {/* 闭目永夜态（始终挂载，0ms 切换无白闪） */}
              <img
                src={ZHULONG_CLOSED_SRC}
                alt={cutin.unitName}
                draggable={false}
                decoding="sync"
                onError={() => setZhulongAssetFailed(true)}
                className={`pointer-events-none absolute top-[61%] left-[30%] h-[92%] w-auto max-w-none object-contain transition-opacity duration-75 ${
                  zhulongOpen ? 'opacity-0' : 'opacity-100'
                }`}
                style={{
                  transform: 'translate(-50%, -33%) scale(1.26)',
                  filter: 'drop-shadow(0 8px 18px rgba(0, 0, 0, 0.65)) brightness(0.92)',
                }}
              />
              {/* 睁目极光态 */}
              <img
                src={ZHULONG_OPEN_SRC}
                alt={cutin.unitName}
                draggable={false}
                decoding="sync"
                onError={() => setZhulongAssetFailed(true)}
                className={`pointer-events-none absolute top-[61%] left-[30%] h-[92%] w-auto max-w-none object-contain transition-opacity duration-75 ${
                  zhulongOpen ? 'opacity-100' : 'opacity-0'
                }`}
                style={{
                  transform: 'translate(-50%, -33%) scale(1.32)',
                  filter: 'drop-shadow(0 0 22px rgba(94, 234, 212, 0.72)) drop-shadow(0 10px 22px rgba(0,0,0,0.62))',
                }}
              />
            </div>
          ) : !imgFailed && cutin.portraitPath ? (
            <div
              className="absolute top-[37%] left-[1%] h-[53%] w-[64%] overflow-hidden"
              style={{
                maskImage: 'linear-gradient(90deg, transparent 0%, black 7%, black 74%, transparent 99%)',
                WebkitMaskImage:
                  'linear-gradient(90deg, transparent 0%, black 7%, black 74%, transparent 99%)',
              }}
            >
              <img
                src={cutin.portraitPath}
                alt={cutin.unitName}
                draggable={false}
                decoding="sync"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover object-[50%_18%]"
                style={{
                  transform: isSp ? 'scale(1.03)' : 'scale(1.0)',
                  filter: isSp
                    ? 'drop-shadow(0 0 18px rgba(246, 207, 105, 0.62)) contrast(1.06)'
                    : 'drop-shadow(0 0 16px rgba(168, 85, 247, 0.56)) contrast(1.04)',
                }}
              />
            </div>
          ) : (
            <div className="absolute top-[62%] left-[28%] flex h-[164px] w-[164px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-2xl border-2 border-[#FFF4B8]/55 bg-[#171614]/65">
              <span className="font-display text-[84px] font-bold leading-none text-[#FFF4B8]">
                {cutin.glyph}
              </span>
            </div>
          )}
        </div>

        {/* 右侧暗幕渐变衬托巨幅书法文字，保证任何亮色立绘下高可读 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(108deg, rgba(17,12,18,0.06) 24%, rgba(17,12,18,0.58) 54%, rgba(17,12,18,0.88) 88%)',
          }}
        />
      </div>

      {/* 双侧发光斜边刀线（完全贴合 polygon 平行双斜线：0,56→100,18 与 0,94→100,56） */}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[2] h-full w-full"
      >
        {/* 上斜边外光晕 */}
        <line
          x1="0" y1="56" x2="100" y2="18"
          stroke={palette.outerEdge}
          strokeWidth="2.4"
          strokeOpacity="0.62"
          vectorEffect="non-scaling-stroke"
          className="b2-cutin-edge-line"
        />
        {/* 上斜边锋刃主线 */}
        <line
          x1="0" y1="56" x2="100" y2="18"
          stroke={palette.innerEdge}
          strokeWidth="1.15"
          vectorEffect="non-scaling-stroke"
          className="b2-cutin-edge-line"
        />
        <line
          x1="0" y1="56.5" x2="100" y2="18.5"
          stroke={palette.coreEdge}
          strokeWidth="0.45"
          strokeOpacity="0.95"
          vectorEffect="non-scaling-stroke"
          className="b2-cutin-edge-line"
        />

        {/* 下斜边外光晕 */}
        <line
          x1="0" y1="94" x2="100" y2="56"
          stroke={palette.outerEdge}
          strokeWidth="2.4"
          strokeOpacity="0.62"
          vectorEffect="non-scaling-stroke"
          className="b2-cutin-edge-line"
        />
        {/* 下斜边锋刃主线 */}
        <line
          x1="0" y1="94" x2="100" y2="56"
          stroke={palette.innerEdge}
          strokeWidth="1.15"
          vectorEffect="non-scaling-stroke"
          className="b2-cutin-edge-line"
        />
        <line
          x1="0" y1="93.5" x2="100" y2="55.5"
          stroke={palette.coreEdge}
          strokeWidth="0.45"
          strokeOpacity="0.95"
          vectorEffect="non-scaling-stroke"
          className="b2-cutin-edge-line"
        />

        {/* SP / 烛龙睁目 裂屏斜向金电纹 */}
        {isSp || (isZhulong && zhulongOpen) ? (
          <path
            d="M 4 74 L 22 65 L 28 69 L 48 53 L 55 57 L 78 39 L 85 43 L 98 32"
            fill="none"
            stroke={isZhulong ? '#5EEAD4' : '#FFF4B8'}
            strokeWidth="0.55"
            strokeOpacity="0.72"
            vectorEffect="non-scaling-stroke"
            className="b2-cutin-crack"
          />
        ) : null}
      </svg>

      {/* 巨幅书法招式名 + 神兽名 + 印章轰然盖下（精确收束在右侧斜带内 y: 23%..56%） */}
      <div className="pointer-events-none absolute top-[23%] right-3.5 left-[42%] z-[5] flex h-[33%] flex-col items-end justify-center text-right">
        <div className="b2-cutin-skill-slam flex items-center gap-1.5">
          <span
            className="rounded-[5px] border px-1.5 py-[1.5px] text-[9.5px] font-bold tracking-[0.06em]"
            style={{
              backgroundColor: cutin.side === 'ally' ? '#C62F24' : '#2C2722',
              borderColor: palette.coreEdge,
              color: '#FAF7F0',
            }}
          >
            {cutin.side === 'ally' ? '我方奥义' : '敌方绝技'}
          </span>
          <span
            className="rounded-[5px] border border-[#FAF7F0]/35 bg-[#171614]/82 px-1.5 py-[1.5px] text-[9.5px] font-bold tracking-[0.05em]"
            style={{ color: palette.accentText }}
          >
            {factionDef.shortName} · {cutin.rarity}
          </span>
        </div>

        <div
          className="b2-cutin-skill-slam font-display mt-1 text-[14px] font-bold tracking-[0.14em]"
          style={{
            color: palette.accentText,
            textShadow: '0 2px 6px rgba(0, 0, 0, 0.85)',
          }}
        >
          {isZhulong ? (zhulongOpen ? '烛龙 · 极光睁目' : '烛龙 · 闭目永夜') : cutin.unitName}
        </div>

        <div className="mt-0.5 flex items-center justify-end gap-2">
          {/* 朱红印章轰然盖下（紧贴招式名右侧/左侧，保持斜带内不越下界） */}
          <div
            className="b2-cutin-seal-stamp font-display flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[10px] border-2 text-[13px] font-black tracking-[0.06em] text-[#FAF7F0]"
            style={{
              backgroundColor: palette.sealBg,
              borderColor: palette.sealBorder,
              boxShadow: '0 6px 18px rgba(0, 0, 0, 0.52), inset 0 0 0 2px rgba(255, 244, 184, 0.28)',
            }}
          >
            <span className="leading-[1.05] [writing-mode:vertical-rl]">
              {palette.sealText}
            </span>
          </div>

          <div className="flex flex-col items-end">
            <div
              className="b2-cutin-skill-slam font-display text-[28px] font-black leading-[1.06] tracking-[0.06em] text-[#FAF7F0] whitespace-nowrap"
              style={{
                textShadow: palette.titleShadow,
              }}
            >
              {displaySkillPrimary}
            </div>
            {displaySkillSub ? (
              <div
                className="b2-cutin-skill-slam font-display mt-0.5 text-[16px] font-bold leading-tight tracking-[0.1em] whitespace-nowrap"
                style={{
                  color: palette.coreEdge,
                  textShadow: palette.titleShadow,
                }}
              >
                {displaySkillSub}
              </div>
            ) : null}
          </div>
        </div>

        {ultQuote ? (
          <div
            className="b2-cutin-skill-slam font-display mt-1.5 max-w-[208px] rounded-[6px] border px-2 py-[3px] text-right text-[11px] font-semibold leading-[1.3] tracking-[0.04em] text-[#FFF4D6]"
            style={{
              backgroundColor: 'rgba(18, 12, 16, 0.84)',
              borderColor: `${palette.innerEdge}B8`,
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.44)',
            }}
          >
            「{ultQuote}」
          </div>
        ) : null}
      </div>

      {/* 底部轻触跳过提示（抬高至底栏头像上方，彻底避开充能数字） */}
      <div
        className="pointer-events-none absolute right-3.5 z-[5] rounded-full border border-[#FAF7F0]/26 bg-[#171614]/84 px-2.5 py-[3px] text-[9.5px] font-medium tracking-[0.08em] text-[#FAF7F0]/86"
        style={{ bottom: 'calc(max(10px, var(--sab)) + 100px)' }}
      >
        轻触任意处跳过
      </div>
    </div>
  );
}
