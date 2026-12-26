import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BattleUltCutin, type UltCutinPayload } from '@/components/battle/BattleUltCutin';
import { SealBadge } from '@/components/common/SealBadge';
import { SpiritCardThumb } from '@/components/common/SpiritCardThumb';
import {
  IconClock,
  IconClose,
  IconCoin,
  IconCrown,
  IconJade,
  IconRelic,
  IconReset,
  IconScroll,
  IconShield,
  IconSpark,
  IconSword,
} from '@/components/common/WoodcutIcons';
import { ARTIFACT_SET_MAP, ARTIFACT_SLOT_META } from '@/data/artifacts';
import type { BondDef } from '@/data/bonds';
import { CHAPTERS } from '@/data/chapters';
import { FACTIONS, RARITY_META } from '@/data/factions';
import { SPIRIT_MAP } from '@/data/spirits';
import {
  buildAllyBattleUnits,
  buildEnemyBattleUnits,
  createBattleState,
  fastForwardBattle,
  stepBattle,
  triggerManualUlt,
  type BattleMode,
  type BattleState,
  type BattleUnit,
  type VfxKind,
} from '@/engine/battleEngine';
import { calcVipTier, formatNumber } from '@/engine/formulas';
import {
  useGameStore,
  type CampaignRewardReceipt,
  type RealmRewardReceipt,
  type TowerRewardReceipt,
} from '@/store/useGameStore';
import type {
  ArtifactInstance,
  ArtifactSetId,
  EnemyTemplate,
  Faction,
  Rarity,
} from '@/types/game';
import { setBgmScene } from '@/utils/bgm';
import { emitRewardFly, type FlyRewardItem } from '@/utils/rewardFlyer';
import {
  playDefeat,
  playDodge,
  playSpiritImpact,
  playTap,
  playUltCast,
  playUltCutin,
  playUnitFall,
  playVictory,
} from '@/utils/sfx';
import '@/styles/battle-v2.css';

export interface BattleArenaProps {
  mode: BattleMode;
  title: string;
  subtitle?: string;
  enemies: EnemyTemplate[];
  campaignStage?: number;
  towerFloor?: number;
  realmTier?: number;
  realmFocusSetId?: ArtifactSetId | null;
  onClose: () => void;
  onNext?: () => void;
}

type UltCutinMode = 'all' | 'once' | 'off';
type StatMetric = 'damage' | 'taken' | 'healing';
type FloatingTrack = 'damage' | 'recovery' | 'badge';

interface FloatingTextParticle {
  track: FloatingTrack;
  xPct: number;
  yPct: number;
  offsetXPx: number;
  offsetYPx: number;
  vxPx: number;
  vyPx: number;
  text: string;
  subBadge?: string;
  tone: 'dmg' | 'crit' | 'counter' | 'heal' | 'shield' | 'dodge' | 'status' | 'kill' | 'revive';
  age: number;
  duration: number;
}

interface VfxParticle {
  kind: VfxKind;
  fromXPct: number;
  fromYPct: number;
  toXPct: number;
  toYPct: number;
  color: string;
  isCrit: boolean;
  isUlt: boolean;
  age: number;
  duration: number;
  seed: number;
}

interface ImpactSpark {
  xPct: number;
  yPct: number;
  vx: number;
  vy: number;
  gravity: number;
  color: string;
  size: number;
  shape: 'circle' | 'diamond' | 'ink';
  age: number;
  duration: number;
}

interface BondArcParticle {
  fromXPct: number;
  fromYPct: number;
  toXPct: number;
  toYPct: number;
  bondName: string;
  color: string;
  age: number;
  duration: number;
}

interface BondBannerState {
  id: number;
  names: string[];
}

interface UltBannerState {
  id: number;
  unitName: string;
  skillName: string;
  spiritId: string;
  side: 'ally' | 'enemy';
  faction: Faction;
  rarity: Rarity;
}

interface UnitSnapshot {
  uid: string;
  side: 'ally' | 'enemy';
  slot: number;
  spiritId: string;
  name: string;
  glyph: string;
  portraitPath: string;
  faction: Faction;
  rarity: Rarity;
  isBoss: boolean;
  homeX: number;
  homeY: number;
  maxHp: number;
  hp: number;
  shield: number;
  energy: number;
  alive: boolean;
  eggTimer: number;
  burnStacks: number;
  poisonStacks: number;
  charmStacks: number;
  freezeTimer: number;
  stunTimer: number;
  knockupTimer: number;
  slowTimer: number;
  tauntTimer: number;
  armorBreakTimer: number;
  undyingTimer: number;
  reflectTimer: number;
  hitFlashTimer: number;
  lungeTimer: number;
  knockbackTimer: number;
  deathTimer: number;
}

interface BattleSnapshot {
  status: BattleState['status'];
  elapsed: number;
  maxDuration: number;
  allyResonanceLabel: string | null;
  enemyResonanceLabel: string | null;
  activeAllyBonds: BondDef[];
  units: UnitSnapshot[];
  totalDamageByUid: Record<string, number>;
  totalHealingByUid: Record<string, number>;
  totalTakenByUid: Record<string, number>;
}

type SettlementReceipt =
  | { kind: 'campaign'; data: CampaignRewardReceipt }
  | { kind: 'tower'; data: TowerRewardReceipt }
  | { kind: 'realm'; data: RealmRewardReceipt }
  | null;

interface AmbientTheme {
  label: string;
  skyTop: string;
  skyMid: string;
  skyBot: string;
  farMountain: string;
  midMountain: string;
  ridgeStroke: string;
  sunColor: string;
  allyWash: string;
  enemyWash: string;
  borderTint: string;
  particleAnim: 'b2-ambient-rise' | 'b2-ambient-fall' | 'b2-ambient-float';
  particleColors: string[];
  particleShape: 'circle' | 'diamond' | 'flake';
  count: number;
}

const MODE_LABELS: Record<BattleMode, { badge: string; nextLabel: string }> = {
  campaign: { badge: '山海征途', nextLabel: '下一关' },
  tower: { badge: '通天玄塔', nextLabel: '下一层' },
  realm: { badge: '器魂秘境', nextLabel: '再战' },
};

const CUTIN_MODE_META: Record<UltCutinMode, { label: string; next: UltCutinMode; title: string }> = {
  all: { label: '特写:全', next: 'once', title: 'SSR/SP 大招均触发 45° 斜切特写' },
  once: { label: '特写:首', next: 'off', title: '本场每位 SSR/SP 首次大招触发特写' },
  off: { label: '特写:关', next: 'all', title: '关闭大招斜切特写（仅保留横幅）' },
};

const FACTION_PRINT_TONES: Record<Faction, { ink: string; wash: string }> = {
  chiyao: { ink: '#B8291E', wash: '#F4DFDC' },
  cangqing: { ink: '#1C634D', wash: '#DCECE5' },
  xuanming: { ink: '#1B4163', wash: '#DDE7F0' },
  shuangjin: { ink: '#7D5710', wash: '#F1E6CC' },
};

const SET_MINERAL_WASH: Record<ArtifactSetId, string> = {
  xuanyuan: '#F1E6CC',
  nvwa: '#DCECE5',
  donghuang: '#DDE7F0',
  shennong: '#F4DFDC',
  hundun: '#EDE4F5',
  pangu: '#E6E0D3',
};

const RARITY_BADGE_TONE: Record<Rarity, 'cinnabar' | 'gold' | 'ink'> = {
  SP: 'cinnabar',
  SSR: 'gold',
  SR: 'ink',
  R: 'ink',
};

const STAT_META: Record<StatMetric, { label: string; barColor: string; textColor: string }> = {
  damage: { label: '输出', barColor: '#C62F24', textColor: '#9F2219' },
  taken: { label: '承伤', barColor: '#1B4163', textColor: '#1B4163' },
  healing: { label: '治疗', barColor: '#1F7A5D', textColor: '#1C634D' },
};

const CONFETTI_COLORS = [
  '#C62F24',
  '#D89C24',
  '#1C634D',
  '#FAF7F0',
  '#D53A2E',
  '#E3B04B',
];

const ZHULONG_PRELOAD_URLS = [
  './assets/live25d/zhulong/character-closed.webp',
  './assets/live25d/zhulong/character-open.webp',
  './assets/live25d/zhulong/wheel.webp',
];

function resolveArenaTheme(mode: BattleMode, campaignStage?: number): AmbientTheme {
  if (mode === 'tower') {
    return {
      label: '通天玄塔',
      skyTop: '#DFDFEA',
      skyMid: '#ECE7DC',
      skyBot: '#DFD4BF',
      farMountain: '#54556E',
      midMountain: '#42392F',
      ridgeStroke: '#2E2821',
      sunColor: '#C79326',
      allyWash: '#1C634D',
      enemyWash: '#6E2EA8',
      borderTint: '#E9E2D4',
      particleAnim: 'b2-ambient-rise',
      particleColors: ['#F5D276', '#E9D5FF', '#FAF7F0'],
      particleShape: 'diamond',
      count: 14,
    };
  }
  if (mode === 'realm') {
    return {
      label: '器魂秘境',
      skyTop: '#DEE8E6',
      skyMid: '#EFEADF',
      skyBot: '#E6D9C4',
      farMountain: '#476A6E',
      midMountain: '#6C5A34',
      ridgeStroke: '#383024',
      sunColor: '#C79326',
      allyWash: '#1C634D',
      enemyWash: '#7D5710',
      borderTint: '#ECE6D7',
      particleAnim: 'b2-ambient-float',
      particleColors: ['#F5D276', '#6EE7B7', '#FAF7F0'],
      particleShape: 'diamond',
      count: 14,
    };
  }

  const idx = campaignStage
    ? Math.max(0, Math.min(CHAPTERS.length - 1, Math.floor((campaignStage - 1) / 10)))
    : 0;
  const ch = CHAPTERS[idx];

  switch (ch.index) {
    case 1: // 青丘古泽
    case 2: // 东山灵麓
      return {
        label: ch.name,
        skyTop: ch.index === 1 ? '#DAEBE2' : '#D4E9DA',
        skyMid: '#ECECE1',
        skyBot: '#DCE3D2',
        farMountain: '#517D6E',
        midMountain: '#2A5C48',
        ridgeStroke: '#1D4636',
        sunColor: ch.index === 1 ? '#C62F24' : '#3FB896',
        allyWash: '#1C634D',
        enemyWash: '#2F6F56',
        borderTint: '#E9EFE8',
        particleAnim: 'b2-ambient-float',
        particleColors: ['#6EE7B7', '#FDE68A', '#A7F3D0'],
        particleShape: 'circle',
        count: 14,
      };
    case 3: // 丹穴炎谷
    case 4: // 南荒离火
      return {
        label: ch.name,
        skyTop: ch.index === 3 ? '#F2DFD5' : '#EDD3C6',
        skyMid: '#F1E4D6',
        skyBot: '#E6CBB8',
        farMountain: '#8C4432',
        midMountain: '#6E261A',
        ridgeStroke: '#4D1C14',
        sunColor: '#D53A2E',
        allyWash: '#C77A28',
        enemyWash: '#C62F24',
        borderTint: '#F2E7DF',
        particleAnim: 'b2-ambient-rise',
        particleColors: ['#F97316', '#FCD34D', '#DC2626'],
        particleShape: 'circle',
        count: 16,
      };
    case 5: // 敖岸寒渊
      return {
        label: ch.name,
        skyTop: '#DAE6F0',
        skyMid: '#EAEEF0',
        skyBot: '#D6DFE6',
        farMountain: '#4E6B82',
        midMountain: '#344B61',
        ridgeStroke: '#24384A',
        sunColor: '#4D82B8',
        allyWash: '#1B4163',
        enemyWash: '#4D82B8',
        borderTint: '#E8EEF2',
        particleAnim: 'b2-ambient-fall',
        particleColors: ['#FFFFFF', '#BAE6FD', '#E2E8F0'],
        particleShape: 'flake',
        count: 16,
      };
    case 6: // 昆仑天阶
    case 7: // 常羊古战
      return {
        label: ch.name,
        skyTop: ch.index === 6 ? '#EBE4D0' : '#E5D8CA',
        skyMid: '#EFE8D9',
        skyBot: '#DFD0B4',
        farMountain: '#7A6741',
        midMountain: ch.index === 6 ? '#5C4A26' : '#5E3A26',
        ridgeStroke: '#3D301D',
        sunColor: '#D89C24',
        allyWash: '#7D5710',
        enemyWash: '#9F2219',
        borderTint: '#EEE7D9',
        particleAnim: 'b2-ambient-fall',
        particleColors: ['#FDE68A', '#F5D276', '#FAF7F0'],
        particleShape: 'diamond',
        count: 14,
      };
    case 8: // 北冥沧溟
      return {
        label: ch.name,
        skyTop: '#CEDBE8',
        skyMid: '#DFE6EC',
        skyBot: '#C9D5E0',
        farMountain: '#2B4B75',
        midMountain: '#1B3759',
        ridgeStroke: '#152942',
        sunColor: '#38BDF8',
        allyWash: '#1B4163',
        enemyWash: '#284B6E',
        borderTint: '#DFE6EE',
        particleAnim: 'b2-ambient-float',
        particleColors: ['#7DD3FC', '#BAE6FD', '#FDE68A'],
        particleShape: 'circle',
        count: 15,
      };
    case 9: // 钟山永夜
      return {
        label: ch.name,
        skyTop: '#D2D2E8',
        skyMid: '#E0DFEB',
        skyBot: '#CFC9DE',
        farMountain: '#363266',
        midMountain: '#24234E',
        ridgeStroke: '#1A183B',
        sunColor: '#5EEAD4',
        allyWash: '#0F766E',
        enemyWash: '#4C1D95',
        borderTint: '#E2E0EC',
        particleAnim: 'b2-ambient-float',
        particleColors: ['#5EEAD4', '#C4B5FD', '#FDE68A'],
        particleShape: 'diamond',
        count: 15,
      };
    case 10: // 归墟不周
    default:
      return {
        label: ch.name,
        skyTop: '#DFD2E6',
        skyMid: '#E9DFEA',
        skyBot: '#D8C7DA',
        farMountain: '#522C62',
        midMountain: '#381C44',
        ridgeStroke: '#281332',
        sunColor: '#A855F7',
        allyWash: '#6E2EA8',
        enemyWash: '#9F2219',
        borderTint: '#E8E0EC',
        particleAnim: 'b2-ambient-float',
        particleColors: ['#E9D5FF', '#FDE68A', '#7DD3FC'],
        particleShape: 'diamond',
        count: 16,
      };
  }
}

function snapshotBattle(state: BattleState): BattleSnapshot {
  return {
    status: state.status,
    elapsed: state.elapsed,
    maxDuration: state.maxDuration,
    allyResonanceLabel: state.allyResonance?.label ?? null,
    enemyResonanceLabel: state.enemyResonance?.label ?? null,
    activeAllyBonds: state.activeAllyBonds ?? [],
    totalDamageByUid: { ...state.totalDamageByUid },
    totalHealingByUid: { ...(state.totalHealingByUid ?? {}) },
    totalTakenByUid: { ...(state.totalTakenByUid ?? {}) },
    units: state.units.map((u) => ({
      uid: u.uid,
      side: u.side,
      slot: u.slot,
      spiritId: u.spiritId,
      name: u.name,
      glyph: u.glyph,
      portraitPath: u.portraitPath,
      faction: u.faction,
      rarity: u.rarity,
      isBoss: u.isBoss,
      homeX: u.homeX,
      homeY: u.homeY,
      maxHp: u.maxHp,
      hp: u.hp,
      shield: u.shield,
      energy: u.energy,
      alive: u.alive,
      eggTimer: u.eggTimer,
      burnStacks: u.burnStacks,
      poisonStacks: u.poisonStacks,
      charmStacks: u.charmStacks,
      freezeTimer: u.freezeTimer,
      stunTimer: u.stunTimer,
      knockupTimer: u.knockupTimer,
      slowTimer: u.slowTimer,
      tauntTimer: u.tauntTimer,
      armorBreakTimer: u.armorBreakTimer,
      undyingTimer: u.undyingTimer,
      reflectTimer: u.reflectTimer,
      hitFlashTimer: u.hitFlashTimer,
      lungeTimer: u.lungeTimer ?? 0,
      knockbackTimer: u.knockbackTimer ?? 0,
      deathTimer: u.deathTimer ?? 0,
    })),
  };
}

function getStatusChips(unit: UnitSnapshot): Array<{ label: string; bg: string; fg: string }> {
  const chips: Array<{ label: string; bg: string; fg: string }> = [];
  if (unit.eggTimer > 0) chips.push({ label: '卵', bg: '#C62F24', fg: '#FAF7F0' });
  if (unit.undyingTimer > 0) chips.push({ label: '不屈', bg: '#8D1D15', fg: '#FAF7F0' });
  if (unit.freezeTimer > 0) chips.push({ label: '冻', bg: '#1B4163', fg: '#FAF7F0' });
  if (unit.stunTimer > 0 || unit.knockupTimer > 0) chips.push({ label: '晕', bg: '#8A5C0C', fg: '#FAF7F0' });
  if (unit.tauntTimer > 0) chips.push({ label: '嘲', bg: '#4B453C', fg: '#FAF7F0' });
  if (unit.burnStacks > 0) {
    chips.push({ label: unit.burnStacks > 1 ? `灼${unit.burnStacks}` : '灼', bg: '#D53A2E', fg: '#FAF7F0' });
  }
  if (unit.poisonStacks > 0) {
    chips.push({ label: unit.poisonStacks > 1 ? `毒${unit.poisonStacks}` : '毒', bg: '#1C634D', fg: '#FAF7F0' });
  }
  if (unit.shield > 0) chips.push({ label: '盾', bg: '#325E7A', fg: '#FAF7F0' });
  if (unit.armorBreakTimer > 0) chips.push({ label: '破', bg: '#6E2B25', fg: '#FAF7F0' });
  if (unit.charmStacks > 0) chips.push({ label: '魅', bg: '#5B337A', fg: '#FAF7F0' });
  if (unit.slowTimer > 0) chips.push({ label: '缓', bg: '#284B6E', fg: '#FAF7F0' });
  return chips.slice(0, 4);
}

function isUnitControlled(u: Pick<UnitSnapshot, 'freezeTimer' | 'stunTimer' | 'knockupTimer'>): boolean {
  return u.freezeTimer > 0 || u.stunTimer > 0 || u.knockupTimer > 0;
}

function formatCountdown(secondsLeft: number): string {
  const clamped = Math.max(0, Math.ceil(secondsLeft));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatCompactBattleNum(raw: number): string {
  const abs = Math.abs(raw);
  const sign = raw < 0 ? '-' : '';
  if (abs >= 100000000) {
    return `${sign}${(abs / 100000000).toFixed(1).replace(/\.0$/, '')}亿`;
  }
  if (abs >= 10000) {
    return `${sign}${(abs / 10000).toFixed(1).replace(/\.0$/, '')}万`;
  }
  return `${sign}${Math.round(abs).toLocaleString('en-US')}`;
}

function parseFloatingLabel(raw: string, tone: FloatingTextParticle['tone']): {
  text: string;
  subBadge?: string;
} {
  if (tone === 'dmg' || tone === 'crit' || tone === 'counter') {
    const cleaned = raw.replace(/^(克|暴|!|\s)+/, '').trim();
    const dotMatch = cleaned.match(/^(灼|毒|反)\s*-?(\d+(?:\.\d+)?)$/);
    if (dotMatch) {
      return { text: `${dotMatch[1]}-${formatCompactBattleNum(Number(dotMatch[2]))}` };
    }
    const numMatch = cleaned.match(/^(-?\d+(?:\.\d+)?)$/);
    const formatted = numMatch ? formatCompactBattleNum(Number(numMatch[1])) : cleaned;
    const text = formatted.startsWith('-') ? formatted : `-${formatted}`;
    const subBadge = tone === 'crit' ? '暴' : tone === 'counter' ? '克制' : undefined;
    return { text, subBadge };
  }
  if (tone === 'heal') {
    const numMatch = raw.match(/^\+?(\d+(?:\.\d+)?)$/);
    if (numMatch) {
      return { text: `+${formatCompactBattleNum(Number(numMatch[1]))}` };
    }
    return { text: raw };
  }
  if (tone === 'shield') {
    const numMatch = raw.match(/(\d+(?:\.\d+)?)$/);
    if (numMatch) {
      return { text: `盾+${formatCompactBattleNum(Number(numMatch[1]))}` };
    }
    return { text: raw };
  }
  return { text: raw };
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

interface UnitMiniPortraitProps {
  portraitPath: string;
  glyph: string;
  name: string;
  faction: Faction;
  className?: string;
  glyphClassName?: string;
}

function UnitMiniPortrait({
  portraitPath,
  glyph,
  name,
  faction,
  className = '',
  glyphClassName = 'text-[18px]',
}: UnitMiniPortraitProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const tone = FACTION_PRINT_TONES[faction];
  const showImage = failedSrc !== portraitPath && Boolean(portraitPath);

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden ${className}`}
      style={{ backgroundColor: tone.wash }}
    >
      {showImage ? (
        <img
          src={portraitPath}
          alt={name}
          draggable={false}
          onError={() => setFailedSrc(portraitPath)}
          className="h-full w-full object-cover object-top"
        />
      ) : (
        <div className="relative flex h-full w-full items-center justify-center">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-[3px] rounded-[5px] border"
            style={{ borderColor: `${tone.ink}3D` }}
          />
          <span
            className={`font-display font-bold leading-none select-none ${glyphClassName}`}
            style={{ color: tone.ink }}
          >
            {glyph}
          </span>
        </div>
      )}
    </div>
  );
}

function drawVfxParticle(
  ctx: CanvasRenderingContext2D,
  p: VfxParticle,
  w: number,
  h: number,
): void {
  const t = Math.min(1, p.age / p.duration);
  const ease = 1 - Math.pow(1 - t, 3);
  const fade = t < 0.14 ? t / 0.14 : Math.max(0, 1 - (t - 0.14) / 0.86);
  const scaleBoost = p.isUlt ? 1.38 : p.isCrit ? 1.18 : 1;

  const fx = (p.fromXPct / 100) * w;
  const fy = (p.fromYPct / 100) * h;
  const tx = (p.toXPct / 100) * w;
  const ty = (p.toYPct / 100) * h;

  ctx.save();
  ctx.globalAlpha = fade;

  switch (p.kind) {
    case 'slash': {
      // 金色多段斩击弧光 + 刀风残影
      const angle = Math.atan2(ty - fy, tx - fx);
      ctx.translate(tx, ty);
      ctx.rotate(angle + (p.seed - 0.5) * 0.45);
      const segments = p.isUlt ? 3 : p.isCrit ? 2 : 2;
      for (let i = 0; i < segments; i++) {
        const st = Math.max(0, Math.min(1, t * 1.25 - i * 0.16));
        if (st <= 0) continue;
        const r = (22 + st * 22 + i * 7) * scaleBoost;
        const rotOffset = (i - (segments - 1) / 2) * 0.48;
        ctx.save();
        ctx.rotate(rotOffset);
        ctx.beginPath();
        ctx.arc(-6, 0, r, -1.18, 1.18);
        ctx.strokeStyle = i === 0 ? '#171614' : '#B45309';
        ctx.lineWidth = (5.8 - i * 1.2) * (1 - st * 0.48) * scaleBoost;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(-3, 0, r - 1.5, -1.05, 1.05);
        ctx.strokeStyle = p.isCrit || p.isUlt ? '#FDE047' : '#F6CF69';
        ctx.lineWidth = (3.1 - i * 0.7) * (1 - st * 0.4) * scaleBoost;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(-1, 0, r - 2.5, -0.78, 0.78);
        ctx.strokeStyle = '#FFFDF5';
        ctx.lineWidth = 1.6 * (1 - st * 0.5);
        ctx.stroke();
        ctx.restore();
      }
      break;
    }
    case 'fire': {
      // 火焰爆燃双环 + 流弹弧线 + 炽热火星
      const flyT = Math.min(1, t * 1.6);
      if (flyT < 0.92) {
        const px = fx + (tx - fx) * flyT;
        const py = fy + (ty - fy) * flyT - Math.sin(flyT * Math.PI) * 32;
        ctx.beginPath();
        ctx.arc(px, py, 9 * scaleBoost, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(220, 38, 38, 0.42)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(px, py, 5.2 * scaleBoost, 0, Math.PI * 2);
        ctx.fillStyle = '#EA580C';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(px, py, 2.5 * scaleBoost, 0, Math.PI * 2);
        ctx.fillStyle = '#FEF08A';
        ctx.fill();
      }

      // 爆燃双环
      const coreGrad = ctx.createRadialGradient(tx, ty, 2, tx, ty, (32 + ease * 20) * scaleBoost);
      coreGrad.addColorStop(0, `rgba(254, 240, 138, ${0.72 * (1 - t)})`);
      coreGrad.addColorStop(0.45, `rgba(234, 88, 12, ${0.46 * (1 - t)})`);
      coreGrad.addColorStop(1, 'rgba(185, 28, 28, 0)');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(tx, ty, (32 + ease * 20) * scaleBoost, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 2; i++) {
        const rt = Math.max(0, t - i * 0.14);
        const rr = (10 + rt * 44) * scaleBoost;
        ctx.beginPath();
        ctx.arc(tx, ty, rr, 0, Math.PI * 2);
        ctx.strokeStyle = i === 0 ? '#DC2626' : '#FACC15';
        ctx.lineWidth = (4.2 - i * 1.4) * (1 - rt * 0.72);
        ctx.stroke();
      }

      // 四散火星
      const emberCount = p.isUlt ? 10 : 6;
      for (let i = 0; i < emberCount; i++) {
        const ang = (i / emberCount) * Math.PI * 2 + p.seed * 6;
        const dist = (10 + ease * 42) * scaleBoost;
        const ex = tx + Math.cos(ang) * dist;
        const ey = ty + Math.sin(ang) * dist * 0.78 - ease * 18;
        ctx.fillStyle = i % 2 === 0 ? '#FDE047' : '#F97316';
        ctx.beginPath();
        ctx.arc(ex, ey, (2.6 - t * 1.2) * scaleBoost, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'thunder': {
      // 主干锯齿雷链 + 2 条分叉电弧 + 地表电爆环
      const topY = Math.max(6, ty - 135);
      const pts: Array<[number, number]> = [[tx + (p.seed - 0.5) * 26, topY]];
      const segs = 6;
      for (let s = 1; s < segs; s++) {
        const ratio = s / segs;
        const jx = tx + Math.sin(p.seed * 41 + s * 3.1) * 20;
        pts.push([jx, topY + (ty - topY) * ratio]);
      }
      pts.push([tx, ty]);

      const strokeBolt = (coords: Array<[number, number]>, width: number, color: string) => {
        ctx.beginPath();
        coords.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke();
      };

      strokeBolt(pts, 7.2 * (1 - t * 0.65) * scaleBoost, '#1E3A8A');
      strokeBolt(pts, 3.6 * (1 - t * 0.55) * scaleBoost, '#7DD3FC');
      strokeBolt(pts, 1.8 * (1 - t * 0.5) * scaleBoost, '#FEF9C3');

      // 分叉闪电
      for (let b = 0; b < 2; b++) {
        const anchor = pts[Math.min(pts.length - 2, 2 + b * 2)];
        const dir = b === 0 ? -1 : 1;
        const branch: Array<[number, number]> = [
          anchor,
          [anchor[0] + dir * 18, anchor[1] + 18],
          [anchor[0] + dir * 12, anchor[1] + 34],
          [anchor[0] + dir * 32, anchor[1] + 52],
        ];
        strokeBolt(branch, 2.8 * (1 - t * 0.7), '#60A5FA');
        strokeBolt(branch, 1.2 * (1 - t * 0.7), '#FFFBEB');
      }

      const boltRingR = (8 + ease * 36) * scaleBoost;
      ctx.beginPath();
      ctx.ellipse(tx, ty, boltRingR, boltRingR * 0.52, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 2.8 * (1 - t);
      ctx.stroke();
      break;
    }
    case 'poison': {
      // 紫绿毒浪旋涡 + 涌动毒泡
      const waveR = (14 + ease * 38) * scaleBoost;
      ctx.beginPath();
      ctx.arc(tx, ty, waveR, t * 4.5, t * 4.5 + Math.PI * 1.45);
      ctx.strokeStyle = '#15803D';
      ctx.lineWidth = 4.2 * (1 - t * 0.45);
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(tx, ty, waveR * 0.76, -t * 3.8, -t * 3.8 + Math.PI * 1.3);
      ctx.strokeStyle = '#7E22CE';
      ctx.lineWidth = 3.2 * (1 - t * 0.5);
      ctx.stroke();

      const wash = ctx.createRadialGradient(tx, ty, 3, tx, ty, waveR);
      wash.addColorStop(0, `rgba(139, 92, 246, ${0.32 * (1 - t)})`);
      wash.addColorStop(0.55, `rgba(52, 211, 153, ${0.26 * (1 - t)})`);
      wash.addColorStop(1, 'rgba(21, 128, 61, 0)');
      ctx.fillStyle = wash;
      ctx.beginPath();
      ctx.arc(tx, ty, waveR, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 7; i++) {
        const ang = (i / 7) * Math.PI * 2 + p.seed * 5 + t * 2.5;
        const bx = tx + Math.cos(ang) * (10 + ease * 28) * scaleBoost;
        const by = ty + Math.sin(ang) * 14 - ease * (14 + (i % 3) * 8);
        const br = (3.4 + (i % 2) * 1.5) * (1 - t * 0.45) * scaleBoost;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fillStyle = i % 2 === 0 ? '#34D399' : '#A855F7';
        ctx.fill();
        ctx.strokeStyle = '#1E1B4B';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      break;
    }
    case 'aurora': {
      // 玄青极光光柱 + 星辉冲击环
      const pillarW = (34 + (1 - t) * 28) * scaleBoost;
      const grad = ctx.createLinearGradient(tx - pillarW, ty, tx + pillarW, ty);
      grad.addColorStop(0, 'rgba(15, 118, 110, 0)');
      grad.addColorStop(0.24, `rgba(56, 189, 248, ${0.46 * (1 - t * 0.35)})`);
      grad.addColorStop(0.5, `rgba(255, 244, 184, ${0.72 * (1 - t * 0.3)})`);
      grad.addColorStop(0.76, `rgba(45, 212, 191, ${0.44 * (1 - t * 0.35)})`);
      grad.addColorStop(1, 'rgba(76, 29, 149, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(tx - pillarW, 0, pillarW * 2, h);

      ctx.beginPath();
      ctx.ellipse(tx, ty, (18 + ease * 46) * scaleBoost, (10 + ease * 20) * scaleBoost, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#5EEAD4';
      ctx.lineWidth = 3.2 * (1 - t * 0.6);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(tx, ty, (12 + ease * 34) * scaleBoost, 0, Math.PI * 2);
      ctx.strokeStyle = '#FFF4B8';
      ctx.lineWidth = 2.1 * (1 - t * 0.6);
      ctx.stroke();
      break;
    }
    case 'water': {
      // 北冥浪涌：多层波涛弧 + 飞溅水珠
      for (let i = 0; i < 3; i++) {
        const subT = Math.max(0, t - i * 0.12);
        const r = (10 + subT * 48) * scaleBoost;
        ctx.beginPath();
        ctx.ellipse(tx, ty, r, r * 0.56, 0, 0, Math.PI * 2);
        ctx.strokeStyle = i === 0 ? '#1E3A8A' : i === 1 ? '#3B82F6' : '#93C5FD';
        ctx.lineWidth = (3.6 - i * 0.8) * (1 - subT * 0.8);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.quadraticCurveTo((fx + tx) / 2, (fy + ty) / 2 - Math.sin(t * Math.PI * 2) * 20, tx, ty);
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.55)';
      ctx.lineWidth = 3.4 * (1 - t * 0.8);
      ctx.stroke();
      break;
    }
    case 'freeze': {
      // 冰霜六棱晶裂 + 飞溅冰棱
      const r = (16 + ease * 38) * scaleBoost;
      ctx.strokeStyle = '#1B4163';
      ctx.lineWidth = 3.2 * (1 - t * 0.5);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.18;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx + Math.cos(a) * r, ty + Math.sin(a) * r);
        ctx.stroke();

        // 晶刺副叉
        const mx = tx + Math.cos(a) * r * 0.58;
        const my = ty + Math.sin(a) * r * 0.58;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + Math.cos(a + 0.65) * r * 0.24, my + Math.sin(a + 0.65) * r * 0.24);
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + Math.cos(a - 0.65) * r * 0.24, my + Math.sin(a - 0.65) * r * 0.24);
        ctx.stroke();
      }
      // 六棱晶框
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.18;
        const px = tx + Math.cos(a) * r * 0.62;
        const py = ty + Math.sin(a) * r * 0.62;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = `rgba(186, 230, 253, ${0.34 * (1 - t)})`;
      ctx.fill();
      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = 2 * (1 - t * 0.45);
      ctx.stroke();
      break;
    }
    case 'heal': {
      // 翠青治疗光柱 + 上浮灵环与光粒
      const colW = 24 * scaleBoost;
      const g = ctx.createLinearGradient(tx - colW, ty, tx + colW, ty);
      g.addColorStop(0, 'rgba(31, 122, 93, 0)');
      g.addColorStop(0.5, `rgba(52, 211, 153, ${0.42 * (1 - t * 0.5)})`);
      g.addColorStop(1, 'rgba(31, 122, 93, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(tx - colW, ty - 68, colW * 2, 100);

      for (let i = 0; i < 2; i++) {
        const rt = Math.max(0, t - i * 0.18);
        ctx.beginPath();
        ctx.ellipse(
          tx,
          ty + 18 - rt * 32,
          (14 + rt * 28) * scaleBoost,
          (6 + rt * 10) * scaleBoost,
          0,
          0,
          Math.PI * 2,
        );
        ctx.strokeStyle = i === 0 ? '#10B981' : '#A7F3D0';
        ctx.lineWidth = 2.6 * (1 - rt * 0.7);
        ctx.stroke();
      }
      for (let i = 0; i < 5; i++) {
        const px = tx + Math.sin(p.seed * 23 + i * 1.7) * 20;
        const py = ty + 18 - ease * (30 + i * 8);
        ctx.fillStyle = i % 2 === 0 ? '#6EE7B7' : '#FEF08A';
        ctx.beginPath();
        ctx.arc(px, py, 2.8 * (1 - t * 0.35), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'shield': {
      // 金印六角护罩
      const r = (18 + ease * 32) * scaleBoost;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 2 + t * 0.35;
        const x = tx + Math.cos(a) * r;
        const y = ty + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = `rgba(245, 210, 118, ${0.24 * (1 - t * 0.5)})`;
      ctx.fill();
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = 3.2 * (1 - t * 0.55);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(tx, ty, r * 0.72, 0, Math.PI * 2);
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 1.6 * (1 - t * 0.6);
      ctx.stroke();
      break;
    }
  }

  // 大招/暴击附加外扩散冲击金环
  if (p.isUlt || p.isCrit) {
    ctx.beginPath();
    ctx.arc(tx, ty, (14 + ease * 56) * scaleBoost, 0, Math.PI * 2);
    ctx.strokeStyle = p.isUlt ? '#FDE047' : 'rgba(255, 244, 184, 0.85)';
    ctx.lineWidth = (p.isUlt ? 3 : 1.8) * (1 - t);
    ctx.stroke();
  }

  ctx.restore();
}

function drawBondComboArc(
  ctx: CanvasRenderingContext2D,
  arc: BondArcParticle,
  w: number,
  h: number,
): void {
  const t = Math.min(1, arc.age / arc.duration);
  const alpha =
    t < 0.14 ? t / 0.14 : t > 0.72 ? Math.max(0, 1 - (t - 0.72) / 0.28) : 1;

  const fx = (arc.fromXPct / 100) * w;
  const fy = (arc.fromYPct / 100) * h;
  const tx = (arc.toXPct / 100) * w;
  const ty = (arc.toYPct / 100) * h;

  const dx = tx - fx;
  const dy = ty - fy;
  const dist = Math.max(1, Math.hypot(dx, dy));
  const mx = (fx + tx) / 2;
  const my = (fy + ty) / 2;

  // 垂直法线偏移（同列上下连携时向战场内侧弯曲，保证双层光弧饱满可见）
  let nx = -dy / dist;
  let ny = dx / dist;
  if (Math.abs(ny) > Math.abs(nx)) {
    if (ny > 0) {
      nx = -nx;
      ny = -ny;
    }
  } else {
    const towardCenter = mx < w / 2 ? 1 : -1;
    if (nx * towardCenter < 0) {
      nx = -nx;
      ny = -ny;
    }
  }
  const arch = Math.min(72, Math.max(36, dist * 0.42));
  const cx = Math.max(18, Math.min(w - 18, mx + nx * arch));
  const cy = Math.max(24, Math.min(h - 24, my + ny * arch));

  const evalQuad = (u: number) => {
    const inv = 1 - u;
    return {
      x: inv * inv * fx + 2 * inv * u * cx + u * u * tx,
      y: inv * inv * fy + 2 * inv * u * cy + u * u * ty,
    };
  };

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';

  // 两端法阵波纹（纯描边圆环，无滤镜模糊）
  for (const [ex, ey] of [
    [fx, fy],
    [tx, ty],
  ]) {
    const rOuter = 12 + t * 28;
    const rInner = 7 + t * 16;
    ctx.beginPath();
    ctx.arc(ex, ey, rOuter, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(245, 197, 66, 0.56)';
    ctx.lineWidth = Math.max(0.8, 2.4 * (1 - t * 0.65));
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(ex, ey, rInner, 0, Math.PI * 2);
    ctx.strokeStyle = '#FFF7D1';
    ctx.lineWidth = Math.max(0.6, 1.5 * (1 - t * 0.55));
    ctx.stroke();
  }

  // 外层暖金半透光晕弧线
  ctx.beginPath();
  ctx.moveTo(fx, fy);
  ctx.quadraticCurveTo(cx, cy, tx, ty);
  ctx.strokeStyle = 'rgba(232, 179, 58, 0.36)';
  ctx.lineWidth = 9.5 - t * 3.8;
  ctx.stroke();

  // 中层金色能量弧线
  ctx.beginPath();
  ctx.moveTo(fx, fy);
  ctx.quadraticCurveTo(cx, cy, tx, ty);
  ctx.strokeStyle = '#F5C542';
  ctx.lineWidth = 4.2 - t * 1.6;
  ctx.stroke();

  // 内层炽白金核心弧线
  ctx.beginPath();
  ctx.moveTo(fx, fy);
  ctx.quadraticCurveTo(cx, cy, tx, ty);
  ctx.strokeStyle = '#FFFDF0';
  ctx.lineWidth = 1.9 - t * 0.7;
  ctx.stroke();

  // 沿曲线疾驰的金色灵珠与尾迹
  const headU = Math.min(1, t * 1.48);
  for (let k = 4; k >= 0; k--) {
    const u = headU - k * 0.05;
    if (u < 0 || u > 1) continue;
    const pt = evalQuad(u);
    const orbR = k === 0 ? 5.6 : 4.2 - k * 0.65;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, orbR * 1.65, 0, Math.PI * 2);
    ctx.fillStyle =
      k === 0 ? 'rgba(255, 240, 168, 0.55)' : `rgba(245, 197, 66, ${(0.36 - k * 0.06).toFixed(2)})`;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(pt.x, pt.y, orbR, 0, Math.PI * 2);
    ctx.fillStyle = k === 0 ? '#FFFFFF' : '#FDE047';
    ctx.fill();
  }

  // 弧线中点上方飘浮徽标「羁绊连携 · <bondName>」
  const midPt = evalQuad(0.5);
  const labelText = `羁绊连携 · ${arc.bondName}`;
  const riseY = t * 16;
  const pop = t < 0.16 ? 0.78 + (t / 0.16) * 0.28 : t < 0.26 ? 1.06 - ((t - 0.16) / 0.1) * 0.06 : 1;

  ctx.font = '800 10.5px "PingFang SC", "Songti SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tw = ctx.measureText(labelText).width;
  const pw = tw + 16;
  const ph = 19;
  const bx = Math.max(pw / 2 + 8, Math.min(w - pw / 2 - 8, midPt.x));
  const by = Math.max(20, Math.min(h - 20, midPt.y - 16 - riseY));

  ctx.translate(bx, by);
  ctx.scale(pop, pop);
  drawRoundRect(ctx, -pw / 2, -ph / 2, pw, ph, 9.5);
  ctx.fillStyle = 'rgba(42, 22, 14, 0.92)';
  ctx.fill();
  ctx.strokeStyle = '#F5D276';
  ctx.lineWidth = 1.25;
  ctx.stroke();

  ctx.fillStyle = '#FFF4C8';
  ctx.fillText(labelText, 0, 0.5);

  ctx.restore();
}

function drawFloatingText(
  ctx: CanvasRenderingContext2D,
  ft: FloatingTextParticle,
  w: number,
  h: number,
): void {
  const t = Math.min(1, ft.age / ft.duration);
  const rawPx = (ft.xPct / 100) * w + ft.offsetXPx;
  const rawPy = (ft.yPct / 100) * h + ft.offsetYPx;

  // 状态/克制/闪避/陨落轨：圆角微型胶囊徽标
  if (ft.track === 'badge') {
    const pop = t < 0.14 ? 0.68 + (t / 0.14) * 0.44 : t < 0.24 ? 1.12 - ((t - 0.14) / 0.1) * 0.12 : 1;
    const alpha = t < 0.68 ? 1 : Math.max(0, 1 - (t - 0.68) / 0.32);

    let bg = '#4B453C';
    let border = '#FAF7F0';
    let fg = '#FAF7F0';
    if (ft.tone === 'dodge') {
      bg = '#284B6E';
      border = '#BAE6FD';
      fg = '#F0F9FF';
    } else if (ft.tone === 'counter') {
      bg = '#1C634D';
      border = '#A7F3D0';
      fg = '#ECFDF5';
    } else if (ft.tone === 'kill') {
      bg = '#7F1D1D';
      border = '#FCA5A5';
      fg = '#FEF2F2';
    } else if (ft.tone === 'revive') {
      bg = '#0F766E';
      border = '#99F6E4';
      fg = '#F0FDFA';
    } else {
      bg = '#78350F';
      border = '#FDE68A';
      fg = '#FFFBEB';
    }

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '800 10.5px "PingFang SC", "Songti SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const textW = ctx.measureText(ft.text).width;
    const pw = Math.max(30, textW + 14);
    const ph = 18;
    const halfW = (pw / 2 + 2) * pop;
    const px = Math.max(halfW + 6, Math.min(w - halfW - 6, rawPx));
    const py = Math.max(16, Math.min(h - 16, rawPy));

    ctx.translate(px, py);
    ctx.scale(pop, pop);
    drawRoundRect(ctx, -pw / 2, -ph / 2, pw, ph, 9);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = fg;
    ctx.fillText(ft.text, 0, 0.5);
    ctx.restore();
    return;
  }

  // 治疗 / 护盾轨：柔和翠绿 / 浅金上升（独立侧翼轨道）
  if (ft.track === 'recovery') {
    const pop = t < 0.14 ? 0.8 + (t / 0.14) * 0.28 : 1;
    const alpha = t < 0.62 ? 1 : Math.max(0, 1 - (t - 0.62) / 0.38);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '800 12px "Songti SC", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    const tw = ctx.measureText(ft.text).width;
    const halfW = (tw / 2 + 4) * pop;
    const px = Math.max(halfW + 6, Math.min(w - halfW - 6, rawPx));
    const py = Math.max(16, Math.min(h - 16, rawPy));

    ctx.translate(px, py);
    ctx.scale(pop, pop);
    ctx.strokeStyle = 'rgba(23, 22, 20, 0.9)';
    ctx.lineWidth = 3.2;
    ctx.strokeText(ft.text, 0, 0);
    ctx.fillStyle = ft.tone === 'shield' ? '#FDE68A' : '#34D399';
    ctx.fillText(ft.text, 0, 0);
    ctx.restore();
    return;
  }

  // 伤害 / 暴击轨：弹性抛物线 + 粗深墨描边（暴击 1.28x 亮金朱红带「暴」字印，边缘钳制防裁切）
  const isCrit = ft.tone === 'crit';
  const isBurnDot = ft.text.startsWith('灼-');
  const isPoisonDot = ft.text.startsWith('毒-');
  const pop = isCrit
    ? t < 0.14
      ? 0.6 + (t / 0.14) * 0.82
      : t < 0.28
        ? 1.42 - ((t - 0.14) / 0.14) * 0.14
        : 1.28
    : t < 0.14
      ? 0.78 + (t / 0.14) * 0.32
      : 1;
  const alpha = t < 0.66 ? 1 : Math.max(0, 1 - (t - 0.66) / 0.34);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = isCrit
    ? '900 13.5px "Songti SC", "PingFang SC", sans-serif'
    : '800 12px "Songti SC", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  const tw = ctx.measureText(ft.text).width;
  const badgePad = isCrit && ft.subBadge ? 18 : 4;
  const halfW = (tw / 2 + badgePad) * pop;
  const leftOffset = isCrit && ft.subBadge ? 8 * pop : 0;
  const px = Math.max(halfW + 6 + leftOffset, Math.min(w - (tw / 2 + 5) * pop - 6, rawPx));
  const py = Math.max(18, Math.min(h - 18, rawPy));

  ctx.translate(px, py);
  ctx.scale(pop, pop);

  ctx.strokeStyle = 'rgba(23, 22, 20, 0.95)';
  ctx.lineWidth = isCrit ? 4.4 : 3.5;
  ctx.strokeText(ft.text, 0, 0);

  if (isCrit) {
    const grad = ctx.createLinearGradient(0, -8, 0, 8);
    grad.addColorStop(0, '#FFF29C');
    grad.addColorStop(0.55, '#F59E0B');
    grad.addColorStop(1, '#DC2626');
    ctx.fillStyle = grad;
  } else if (isBurnDot) {
    ctx.fillStyle = '#FDBA74';
  } else if (isPoisonDot) {
    ctx.fillStyle = '#A7F3D0';
  } else if (ft.tone === 'counter') {
    ctx.fillStyle = '#FCD34D';
  } else {
    ctx.fillStyle = '#FAF7F0';
  }
  ctx.fillText(ft.text, 0, 0);

  // 暴击数字旁贴一枚迷你朱红「暴」字印
  if (isCrit && ft.subBadge) {
    const bx = -tw / 2 - 11;
    drawRoundRect(ctx, bx - 6, -6.5, 13, 13, 3);
    ctx.fillStyle = '#C62F24';
    ctx.fill();
    ctx.strokeStyle = '#FFF4B8';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.font = '800 8.5px "Songti SC", sans-serif';
    ctx.fillStyle = '#FFF4B8';
    ctx.fillText(ft.subBadge, bx + 0.5, 0.5);
  }
  ctx.restore();
}

export function BattleArenaOverlay({
  mode,
  title,
  subtitle,
  enemies,
  campaignStage,
  towerFloor,
  realmTier,
  realmFocusSetId = null,
  onClose,
  onNext,
}: BattleArenaProps) {
  const save = useGameStore((s) => s.save);
  const setBattleSpeed = useGameStore((s) => s.setBattleSpeed);
  const toggleAutoUlt = useGameStore((s) => s.toggleAutoUlt);
  const setUltCutinMode = useGameStore((s) => s.setUltCutinMode);
  const setTab = useGameStore((s) => s.setTab);
  const showToast = useGameStore((s) => s.showToast);
  const completeCampaignVictory = useGameStore((s) => s.completeCampaignVictory);
  const completeTowerVictory = useGameStore((s) => s.completeTowerVictory);
  const completeRealmVictory = useGameStore((s) => s.completeRealmVictory);

  const vipLevel = calcVipTier(save.mall.totalSimulatedRmb).level;
  const canUse4x = vipLevel >= 5 || save.settings.gmMode;
  const canSkip = vipLevel >= 3 || save.settings.gmMode;
  const battleSpeed = save.settings.battleSpeed;
  const autoUlt = save.settings.autoUlt;
  const ultCutinMode: UltCutinMode = save.settings.ultCutinMode ?? 'all';

  const arenaTheme = useMemo(
    () => resolveArenaTheme(mode, campaignStage),
    [mode, campaignStage],
  );

  const ambientParticles = useMemo(
    () =>
      Array.from({ length: arenaTheme.count }, (_, idx) => ({
        id: idx,
        leftPct: 5 + ((idx * 37 + 11) % 90),
        topPct: 6 + ((idx * 29 + 7) % 86),
        size: arenaTheme.particleShape === 'flake' ? 4 + (idx % 3) * 1.6 : 3 + (idx % 3) * 1.5,
        color: arenaTheme.particleColors[idx % arenaTheme.particleColors.length],
        dur: (arenaTheme.particleAnim === 'b2-ambient-rise' ? 3.8 : 5.2) + (idx % 5) * 0.72,
        delay: -((idx * 0.65) % 4.5),
        driftX: (idx % 2 === 0 ? 1 : -1) * (10 + (idx % 4) * 6),
        alpha: 0.45 + (idx % 3) * 0.16,
      })),
    [arenaTheme],
  );

  const battleKey = useMemo(() => {
    const enemySig = enemies
      .map((e) => `${e.slot}:${e.spiritId}:${e.level}:${e.powerScale ?? 1}:${e.isBoss ? 1 : 0}`)
      .join('|');
    return `${mode}#${campaignStage ?? ''}#${towerFloor ?? ''}#${realmTier ?? ''}#${realmFocusSetId ?? ''}#${title}#${enemySig}`;
  }, [campaignStage, enemies, mode, realmFocusSetId, realmTier, title, towerFloor]);

  const [retryNonce, setRetryNonce] = useState(0);
  const [snapshot, setSnapshot] = useState<BattleSnapshot | null>(null);
  const [ultBanner, setUltBanner] = useState<UltBannerState | null>(null);
  const [bondBanner, setBondBanner] = useState<BondBannerState | null>(null);
  const [ultCutin, setUltCutin] = useState<UltCutinPayload | null>(null);
  const [shakeKind, setShakeKind] = useState<'none' | 'sm' | 'lg'>('none');
  const [hitstopActive, setHitstopActive] = useState(false);
  const [statMetric, setStatMetric] = useState<StatMetric>('damage');
  const [receipt, setReceipt] = useState<SettlementReceipt>(null);
  const [noAlliesError, setNoAlliesError] = useState(false);

  const stateRef = useRef<BattleState | null>(null);
  const settledRef = useRef(false);
  const pendingSettlementRef = useRef<BattleState | null>(null);
  const lastSeenEventIdRef = useRef(0);
  const lastImpactSfxAtRef = useRef(0);
  const lastDodgeSfxAtRef = useRef(0);
  const lastFallSfxAtRef = useRef(0);
  const lastUltSfxAtRef = useRef(0);
  const lastBondSfxAtRef = useRef(0);
  const lastSnapAtRef = useRef(0);
  const hitstopRef = useRef(0);
  const hitstopCooldownRef = useRef(0);
  const cutinActiveRef = useRef<UltCutinPayload | null>(null);
  const cutinQueueRef = useRef<UltCutinPayload[]>([]);
  const seenCutinUidsRef = useRef<Set<string>>(new Set());
  const deathParticlesSpawnedRef = useRef<Set<string>>(new Set());
  const floatingLaneRef = useRef<Map<string, { dmgIdx: number; recIdx: number; badgeIdx: number; lastAt: number }>>(
    new Map(),
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const arenaRef = useRef<HTMLDivElement | null>(null);
  const unitElRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const floatingTextsRef = useRef<FloatingTextParticle[]>([]);
  const vfxListRef = useRef<VfxParticle[]>([]);
  const sparksRef = useRef<ImpactSpark[]>([]);
  const bondArcsRef = useRef<BondArcParticle[]>([]);

  const ultTimerRef = useRef<number | null>(null);
  const bondBannerTimerRef = useRef<number | null>(null);
  const cutinTimerRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);
  const shakeRafRef = useRef<number | null>(null);

  const battleSpeedRef = useRef(battleSpeed);
  const autoUltRef = useRef(autoUlt);
  const ultCutinModeRef = useRef<UltCutinMode>(ultCutinMode);
  const battleConfigRef = useRef({ enemies, mode, title });

  useEffect(() => {
    battleSpeedRef.current = battleSpeed;
  }, [battleSpeed]);
  useEffect(() => {
    autoUltRef.current = autoUlt;
  }, [autoUlt]);
  useEffect(() => {
    ultCutinModeRef.current = ultCutinMode;
  }, [ultCutinMode]);
  useEffect(() => {
    battleConfigRef.current = { enemies, mode, title };
  }, [enemies, mode, title]);

  // 进战场切 battle BGM，卸载恢复当前页对应 BGM
  useEffect(() => {
    setBgmScene('battle');
    return () => {
      const tab = useGameStore.getState().activeTab;
      setBgmScene(tab === 'summon' ? 'summon' : 'main');
    };
  }, []);

  const settleHandlersRef = useRef({
    completeCampaignVictory,
    completeTowerVictory,
    completeRealmVictory,
    mode,
    campaignStage,
    towerFloor,
    realmTier,
    realmFocusSetId,
  });
  useEffect(() => {
    settleHandlersRef.current = {
      completeCampaignVictory,
      completeTowerVictory,
      completeRealmVictory,
      mode,
      campaignStage,
      towerFloor,
      realmTier,
      realmFocusSetId,
    };
  }, [
    campaignStage,
    completeCampaignVictory,
    completeRealmVictory,
    completeTowerVictory,
    mode,
    realmFocusSetId,
    realmTier,
    towerFloor,
  ]);

  const triggerShake = useCallback((intensity: 'sm' | 'lg' = 'sm') => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    setShakeKind('none');
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
    if (shakeRafRef.current !== null) {
      window.cancelAnimationFrame(shakeRafRef.current);
    }
    shakeRafRef.current = window.requestAnimationFrame(() => {
      shakeRafRef.current = null;
      setShakeKind(intensity);
      shakeTimerRef.current = window.setTimeout(() => {
        setShakeKind('none');
        shakeTimerRef.current = null;
      }, intensity === 'lg' ? 410 : 290);
    });
  }, []);

  const settleBattleOnce = useCallback((state: BattleState) => {
    if (settledRef.current) return;
    if (state.status === 'running') return;
    settledRef.current = true;
    setStatMetric('damage');

    if (state.status === 'victory') {
      playVictory();
      const h = settleHandlersRef.current;
      if (h.mode === 'campaign' && h.campaignStage !== undefined) {
        setReceipt({ kind: 'campaign', data: h.completeCampaignVictory(h.campaignStage) });
      } else if (h.mode === 'tower' && h.towerFloor !== undefined) {
        setReceipt({ kind: 'tower', data: h.completeTowerVictory(h.towerFloor) });
      } else if (h.mode === 'realm' && h.realmTier !== undefined) {
        setReceipt({
          kind: 'realm',
          data: h.completeRealmVictory(h.realmTier, h.realmFocusSetId ?? null, 1),
        });
      }
    } else {
      playDefeat();
    }
  }, []);

  const spawnPostCutinExplosion = useCallback((cutin: UltCutinPayload) => {
    const cur = stateRef.current;
    const targets = cur
      ? cur.units.filter((u) => u.side !== cutin.side && u.alive)
      : [];
    const fxX = cutin.side === 'ally' ? 28 : 72;
    const fxY = 50;
    const kind: VfxKind =
      cutin.spiritId === 'zhulong'
        ? 'aurora'
        : cutin.faction === 'chiyao'
          ? 'fire'
          : cutin.faction === 'cangqing'
            ? 'heal'
            : cutin.faction === 'xuanming'
              ? 'thunder'
              : 'slash';

    const burstPoints =
      targets.length > 0
        ? targets.slice(0, 3).map((t) => ({ x: t.homeX, y: t.homeY }))
        : [{ x: cutin.side === 'ally' ? 72 : 28, y: 50 }];

    for (let i = 0; i < burstPoints.length; i++) {
      const pt = burstPoints[i];
      vfxListRef.current.push({
        kind,
        fromXPct: fxX,
        fromYPct: fxY,
        toXPct: pt.x,
        toYPct: pt.y,
        color: cutin.rarity === 'SP' ? '#F6CF69' : '#A855F7',
        isCrit: true,
        isUlt: true,
        age: 0,
        duration: kind === 'aurora' ? 0.62 : 0.48,
        seed: ((cutin.id * 17 + i * 29) % 100) / 100,
      });
      for (let s = 0; s < 10; s++) {
        const ang = (Math.PI * 2 * s) / 10 + i * 0.4;
        const speed = 22 + (s % 3) * 14;
        sparksRef.current.push({
          xPct: pt.x,
          yPct: pt.y,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed * 0.85,
          gravity: 16,
          color:
            cutin.spiritId === 'zhulong'
              ? s % 2 === 0
                ? '#5EEAD4'
                : '#FFF4B8'
              : cutin.rarity === 'SP'
                ? s % 2 === 0
                  ? '#FFF4B8'
                  : '#E03A2B'
                : s % 2 === 0
                  ? '#E9D5FF'
                  : '#F5D276',
          size: s % 3 === 0 ? 4.2 : 2.8,
          shape: s % 2 === 0 ? 'diamond' : 'circle',
          age: 0,
          duration: 0.48,
        });
      }
    }
  }, []);

  const dismissCutinRef = useRef<() => void>(() => {});
  const startCutin = useCallback((payload: UltCutinPayload) => {
    if (cutinTimerRef.current !== null) {
      window.clearTimeout(cutinTimerRef.current);
      cutinTimerRef.current = null;
    }
    cutinActiveRef.current = payload;
    setUltCutin(payload);
    playUltCutin(payload.rarity, payload.faction, payload.spiritId);
    cutinTimerRef.current = window.setTimeout(() => {
      dismissCutinRef.current();
    }, payload.durationMs);
  }, []);

  const dismissCutin = useCallback(() => {
    if (cutinTimerRef.current !== null) {
      window.clearTimeout(cutinTimerRef.current);
      cutinTimerRef.current = null;
    }
    const finished = cutinActiveRef.current;
    if (!finished) return;

    cutinActiveRef.current = null;
    spawnPostCutinExplosion(finished);
    playSpiritImpact({
      spiritId: finished.spiritId,
      faction: finished.faction,
      isCrit: true,
      isUlt: true,
    });
    lastImpactSfxAtRef.current = performance.now();
    triggerShake('lg');
    hitstopRef.current = Math.max(hitstopRef.current, battleSpeedRef.current >= 4 ? 0.04 : 0.055);
    setHitstopActive(true);

    if (cutinQueueRef.current.length > 0 && !pendingSettlementRef.current) {
      const next = cutinQueueRef.current.shift()!;
      startCutin(next);
      return;
    }

    setUltCutin(null);
    if (pendingSettlementRef.current) {
      const doneState = pendingSettlementRef.current;
      pendingSettlementRef.current = null;
      settleBattleOnce(doneState);
      setSnapshot(snapshotBattle(doneState));
    }
  }, [settleBattleOnce, spawnPostCutinExplosion, startCutin, triggerShake]);

  useEffect(() => {
    dismissCutinRef.current = dismissCutin;
  }, [dismissCutin]);

  const spawnDeathInkBurst = useCallback((xPct: number, yPct: number, faction: Faction) => {
    const tone = FACTION_PRINT_TONES[faction].ink;
    const inkPalette = ['#171614', '#2F2B26', '#4B453C', tone, '#C6C0B4'];
    for (let i = 0; i < 22; i++) {
      const ang = (Math.PI * 2 * i) / 22 + (i % 4) * 0.14;
      const spd = 12 + (i % 5) * 9;
      sparksRef.current.push({
        xPct: xPct + (Math.cos(ang) * 2.2),
        yPct: yPct + (Math.sin(ang) * 1.8),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.85 - 10,
        gravity: 28,
        color: inkPalette[i % inkPalette.length],
        size: 2.4 + (i % 4) * 1.1,
        shape: 'ink',
        age: 0,
        duration: 0.58 + (i % 3) * 0.1,
      });
    }
  }, []);

  const queueFloatingText = useCallback(
    (params: {
      key: string;
      xPct: number;
      yPct: number;
      rawText: string;
      tone: FloatingTextParticle['tone'];
      now: number;
    }) => {
      const { key, xPct, yPct, rawText, tone, now } = params;
      let lane = floatingLaneRef.current.get(key);
      if (!lane || now - lane.lastAt > 900) {
        lane = { dmgIdx: 0, recIdx: 0, badgeIdx: 0, lastAt: now };
        floatingLaneRef.current.set(key, lane);
      }
      lane.lastAt = now;

      const parsed = parseFloatingLabel(rawText, tone);
      const isLeftSide = xPct < 50;

      if (tone === 'dmg' || tone === 'crit' || tone === 'counter') {
        // 伤害/暴击/DOT 轨：加大错峰垂直间距 (>= 24px) 并统一初速，防止追尾糊字
        const slot = lane.dmgIdx % 4;
        lane.dmgIdx += 1;
        const sideShift = slot % 2 === 0 ? -12 : 12;
        floatingTextsRef.current.push({
          track: 'damage',
          xPct,
          yPct,
          offsetXPx: sideShift * (slot < 2 ? 0.55 : 1),
          offsetYPx: -14 - slot * 24,
          vxPx: sideShift * 0.85,
          vyPx: -38,
          text: parsed.text,
          subBadge: parsed.subBadge,
          tone,
          age: 0,
          duration: tone === 'crit' ? 1.0 : 0.88,
        });
        // 克制单独落胶囊徽标轨，绝不糊到伤害数字上
        if (tone === 'counter') {
          const bSlot = lane.badgeIdx % 2;
          lane.badgeIdx += 1;
          floatingTextsRef.current.push({
            track: 'badge',
            xPct,
            yPct,
            offsetXPx: isLeftSide ? 14 : -14,
            offsetYPx: 34 + bSlot * 20,
            vxPx: 0,
            vyPx: -10,
            text: '克制',
            tone: 'counter',
            age: 0,
            duration: 0.78,
          });
        }
      } else if (tone === 'heal' || tone === 'shield') {
        // 治疗/护盾轨：走朝向战场中线的内侧翼（我方 +36px，敌方 -36px），与上方伤害轨彻底分道
        const slot = lane.recIdx % 3;
        lane.recIdx += 1;
        floatingTextsRef.current.push({
          track: 'recovery',
          xPct,
          yPct,
          offsetXPx: isLeftSide ? 36 : -36,
          offsetYPx: -6 - slot * 22,
          vxPx: 0,
          vyPx: -24,
          text: parsed.text,
          tone,
          age: 0,
          duration: 0.9,
        });
      } else {
        const slot = lane.badgeIdx % 3;
        lane.badgeIdx += 1;
        const isBottom = tone === 'dodge' || tone === 'kill' || tone === 'revive';
        floatingTextsRef.current.push({
          track: 'badge',
          xPct,
          yPct,
          offsetXPx: (slot - 1) * 14,
          offsetYPx: isBottom ? 34 + slot * 20 : -46 - slot * 20,
          vxPx: 0,
          vyPx: -10,
          text: parsed.text,
          tone,
          age: 0,
          duration: tone === 'kill' || tone === 'revive' ? 1.25 : 0.92,
        });
      }
    },
    [],
  );

  const ingestEvents = useCallback(
    (state: BattleState) => {
      const now = performance.now();
      let spawnedAnyImportant = false;
      const unitByUid = new Map<string, BattleUnit>();
      for (const u of state.units) unitByUid.set(u.uid, u);

      for (const ev of state.events) {
        if (ev.id <= lastSeenEventIdRef.current) continue;
        lastSeenEventIdRef.current = ev.id;

        if (ev.type === 'vfx') {
          const isCrit = Boolean(ev.isCrit);
          const isUlt = Boolean(ev.isUlt);
          vfxListRef.current.push({
            kind: ev.kind,
            fromXPct: ev.fromX,
            fromYPct: ev.fromY,
            toXPct: ev.toX,
            toYPct: ev.toY,
            color: ev.color,
            isCrit,
            isUlt,
            age: 0,
            duration: ev.kind === 'aurora' ? 0.62 : isUlt ? 0.54 : 0.44,
            seed: ((ev.id * 37) % 100) / 100,
          });
          // 若当前帧刚开启 SSR/SP 全屏斜切特写，留待特写收束时统一震屏与爆响，避免音频/震动抢戏
          if (!cutinActiveRef.current) {
            // 差异化神兽打击音效（节流保护耳膜，大招优先放行）
            const minGap = isUlt ? 25 : isCrit ? 45 : 70;
            if (now - lastImpactSfxAtRef.current >= minGap || isUlt) {
              lastImpactSfxAtRef.current = now;
              playSpiritImpact({
                spiritId: ev.spiritId,
                faction: ev.faction,
                vfxKind: ev.kind,
                isCrit,
                isUlt,
              });
            }
            // 暴击 / 大招 50ms 命中顿帧（带冷却防永久定身）
            if ((isCrit || isUlt) && now - hitstopCooldownRef.current > 150) {
              hitstopCooldownRef.current = now;
              const hs = battleSpeedRef.current >= 4 ? 0.036 : isUlt ? 0.056 : 0.048;
              hitstopRef.current = Math.max(hitstopRef.current, hs);
              setHitstopActive(true);
              if (isUlt) triggerShake('lg');
            }
          }
        } else if (ev.type === 'floating_text') {
          const laneKey =
            ev.targetUid ?? `${Math.round(ev.x / 10)}_${Math.round(ev.y / 10)}`;
          queueFloatingText({
            key: laneKey,
            xPct: ev.x,
            yPct: ev.y,
            rawText: ev.text,
            tone: ev.tone,
            now,
          });

          if (ev.tone === 'dodge') {
            if (now - lastDodgeSfxAtRef.current > 90) {
              lastDodgeSfxAtRef.current = now;
              playDodge();
            }
          } else if (ev.tone === 'dmg' || ev.tone === 'crit' || ev.tone === 'counter') {
            const isCrit = ev.tone === 'crit';
            if (isCrit && now - hitstopCooldownRef.current > 160) {
              hitstopCooldownRef.current = now;
              hitstopRef.current = Math.max(
                hitstopRef.current,
                battleSpeedRef.current >= 4 ? 0.034 : 0.046,
              );
              setHitstopActive(true);
            }
            const sparkCount = isCrit ? 9 : 4;
            for (let i = 0; i < sparkCount; i++) {
              const ang = (Math.PI * 2 * i) / sparkCount + ((ev.id + i) % 5) * 0.3;
              const spd = isCrit ? 26 + (i % 3) * 8 : 16;
              sparksRef.current.push({
                xPct: ev.x,
                yPct: ev.y + 3,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd * 0.85,
                gravity: 22,
                color: isCrit
                  ? i % 2 === 0
                    ? '#FDE047'
                    : '#C62F24'
                  : ev.tone === 'counter'
                    ? '#34D399'
                    : '#171614',
                size: isCrit ? 3.1 : 2,
                shape: isCrit && i % 2 === 0 ? 'diamond' : 'circle',
                age: 0,
                duration: isCrit ? 0.42 : 0.32,
              });
            }
          }
        } else if (ev.type === 'ult_banner') {
          spawnedAnyImportant = true;
          const modeNow = ultCutinModeRef.current;
          const isHighRarity = ev.rarity === 'SSR' || ev.rarity === 'SP';
          const shouldCutin =
            isHighRarity &&
            (modeNow === 'all' ||
              (modeNow === 'once' && !seenCutinUidsRef.current.has(ev.unitUid)));

          if (shouldCutin) {
            seenCutinUidsRef.current.add(ev.unitUid);
            const def = SPIRIT_MAP[ev.spiritId];
            const payload: UltCutinPayload = {
              id: ev.id,
              unitName: ev.unitName,
              skillName: ev.skillName,
              spiritId: ev.spiritId,
              side: ev.side,
              faction: ev.faction,
              rarity: ev.rarity as 'SSR' | 'SP',
              portraitPath: def?.portraitPath ?? '',
              glyph: def?.glyph ?? ev.unitName.slice(0, 1),
              durationMs: battleSpeedRef.current >= 4 ? 780 : 950,
            };
            if (cutinActiveRef.current) {
              cutinQueueRef.current.push(payload);
            } else {
              startCutin(payload);
            }
          } else {
            setUltBanner({
              id: ev.id,
              unitName: ev.unitName,
              skillName: ev.skillName,
              spiritId: ev.spiritId,
              side: ev.side,
              faction: ev.faction,
              rarity: ev.rarity,
            });
            if (ultTimerRef.current !== null) {
              window.clearTimeout(ultTimerRef.current);
            }
            ultTimerRef.current = window.setTimeout(() => {
              setUltBanner(null);
              ultTimerRef.current = null;
            }, 1050);
            triggerShake('sm');
            if (now - lastUltSfxAtRef.current > 180) {
              lastUltSfxAtRef.current = now;
              playUltCast();
            }
          }
        } else if (ev.type === 'kill' || ev.type === 'revive') {
          spawnedAnyImportant = true;
          queueFloatingText({
            key: `ev_${ev.unitUid}`,
            xPct: ev.x,
            yPct: ev.y,
            rawText: ev.text,
            tone: ev.type,
            now,
          });
          if (ev.type === 'kill') {
            if (!deathParticlesSpawnedRef.current.has(ev.unitUid)) {
              deathParticlesSpawnedRef.current.add(ev.unitUid);
              const deadUnit = unitByUid.get(ev.unitUid);
              spawnDeathInkBurst(ev.x, ev.y, deadUnit?.faction ?? 'shuangjin');
            }
            if (now - lastFallSfxAtRef.current > 110) {
              lastFallSfxAtRef.current = now;
              playUnitFall();
            }
          } else {
            deathParticlesSpawnedRef.current.delete(ev.unitUid);
          }
        } else if (ev.type === 'bond_activate') {
          if (ev.side === 'ally' && ev.bondNames.length > 0) {
            spawnedAnyImportant = true;
            setBondBanner({ id: ev.id, names: ev.bondNames });
            if (bondBannerTimerRef.current !== null) {
              window.clearTimeout(bondBannerTimerRef.current);
            }
            bondBannerTimerRef.current = window.setTimeout(() => {
              setBondBanner(null);
              bondBannerTimerRef.current = null;
            }, 1350);
          }
        } else if (ev.type === 'bond_combo') {
          bondArcsRef.current.push({
            fromXPct: ev.fromX,
            fromYPct: ev.fromY,
            toXPct: ev.toX,
            toYPct: ev.toY,
            bondName: ev.bondName,
            color: ev.color || '#F5C542',
            age: 0,
            duration: 0.85,
          });
          if (now - lastBondSfxAtRef.current > 240) {
            lastBondSfxAtRef.current = now;
            playUltCast();
          }
        }
      }

      if (bondArcsRef.current.length > 16) {
        bondArcsRef.current.splice(0, bondArcsRef.current.length - 16);
      }
      if (floatingTextsRef.current.length > 52) {
        floatingTextsRef.current.splice(0, floatingTextsRef.current.length - 52);
      }
      if (vfxListRef.current.length > 30) {
        vfxListRef.current.splice(0, vfxListRef.current.length - 30);
      }
      if (sparksRef.current.length > 96) {
        sparksRef.current.splice(0, sparksRef.current.length - 96);
      }

      return spawnedAnyImportant;
    },
    [queueFloatingText, spawnDeathInkBurst, startCutin, triggerShake],
  );

  // 初始化战局并启动 60fps RAF 引擎 + 画布循环
  useEffect(() => {
    const { enemies: initEnemies, mode: initMode, title: initTitle } = battleConfigRef.current;
    const latestSave = useGameStore.getState().save;
    const { units: allies, resonance: allyResonance } = buildAllyBattleUnits(latestSave);
    const { units: foeUnits, resonance: enemyResonance } = buildEnemyBattleUnits(initEnemies);

    settledRef.current = false;
    pendingSettlementRef.current = null;
    lastSeenEventIdRef.current = 0;
    hitstopRef.current = 0;
    hitstopCooldownRef.current = 0;
    cutinActiveRef.current = null;
    cutinQueueRef.current = [];
    seenCutinUidsRef.current.clear();
    deathParticlesSpawnedRef.current.clear();
    floatingLaneRef.current.clear();
    floatingTextsRef.current = [];
    vfxListRef.current = [];
    sparksRef.current = [];
    bondArcsRef.current = [];
    setReceipt(null);
    setUltBanner(null);
    setBondBanner(null);
    setUltCutin(null);
    setShakeKind('none');
    setHitstopActive(false);

    if (allies.length === 0) {
      setNoAlliesError(true);
      setSnapshot(null);
      stateRef.current = null;
      return;
    }
    setNoAlliesError(false);

    // 预加载 SP 烛龙睁闭眼与日月轮盘素材，保证首次特写 0ms 无闪烁
    if ([...allies, ...foeUnits].some((u) => u.spiritId === 'zhulong')) {
      for (const src of ZHULONG_PRELOAD_URLS) {
        const img = new Image();
        img.src = src;
      }
    }

    const battle = createBattleState({
      allies,
      enemies: foeUnits,
      mode: initMode,
      title: initTitle,
      allyResonance,
      enemyResonance,
    });
    stateRef.current = battle;
    ingestEvents(battle);
    setSnapshot(snapshotBattle(battle));
    lastSnapAtRef.current = performance.now();

    let rafId = 0;
    let prevTime = performance.now();

    const syncCanvasSize = () => {
      const canvas = canvasRef.current;
      const arena = arenaRef.current;
      if (!canvas || !arena) return null;
      const rect = arena.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const nextW = Math.max(1, Math.round(rect.width * dpr));
      const nextH = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      return { canvas, width: rect.width, height: rect.height, dpr };
    };

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' && arenaRef.current
        ? new ResizeObserver(() => {
            syncCanvasSize();
          })
        : null;
    if (resizeObserver && arenaRef.current) {
      resizeObserver.observe(arenaRef.current);
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    const applyUnitTransforms = (units: BattleUnit[]) => {
      for (const u of units) {
        const el = unitElRefs.current[u.uid];
        if (!el) continue;

        if (!u.alive) {
          const dt = u.deathTimer ?? 0;
          if (dt > 0) {
            const p = Math.max(0, Math.min(1, dt / 0.55));
            el.style.opacity = `${(0.24 + 0.76 * p).toFixed(2)}`;
            el.style.transform = prefersReducedMotion
              ? 'translate3d(-50%, -50%, 0)'
              : `translate3d(-50%, calc(-50% + ${((1 - p) * 6).toFixed(1)}px), 0) scale(${(0.92 + 0.08 * p).toFixed(3)})`;
          } else {
            el.style.opacity = '0.24';
            el.style.transform = 'translate3d(-50%, -50%, 0)';
          }
          continue;
        }

        el.style.opacity = '1';
        if (prefersReducedMotion) {
          el.style.transform = 'translate3d(-50%, -50%, 0)';
          continue;
        }

        let dx = 0;
        let dy = 0;
        let rot = 0;
        let sx = 1;
        let sy = 1;

        // 攻方前冲 14px + 倾斜 ±6deg
        if (u.lungeTimer > 0) {
          const p = Math.min(1, u.lungeTimer / 0.28);
          const thrust = Math.sin(p * Math.PI);
          dx += (u.side === 'ally' ? 14 : -14) * thrust;
          rot += (u.side === 'ally' ? 6 : -6) * thrust;
          sx *= 1 + 0.05 * thrust;
          sy *= 1 + 0.05 * thrust;
        }

        // 受击后退 8px + scale(0.92, 1.07) 挤压回弹
        const kb = u.knockbackTimer ?? 0;
        if (kb > 0) {
          const p = Math.min(1, kb / 0.24);
          const recoil = Math.sin(p * Math.PI);
          dx += (u.side === 'ally' ? -8 : 8) * recoil;
          sx *= 1 - 0.08 * recoil;
          sy *= 1 + 0.07 * recoil;
        } else if (u.hitFlashTimer > 0) {
          const micro = Math.sin(u.hitFlashTimer * 68) * 3;
          dx += micro;
        }

        if (u.knockupTimer > 0) {
          dy -= 10;
          rot += u.side === 'ally' ? -4 : 4;
        }

        el.style.transform = `translate3d(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px), 0) rotate(${rot.toFixed(1)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
      }
    };

    const loop = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;

      const cur = stateRef.current;
      const frozenByCutin = Boolean(cutinActiveRef.current);

      if (cur && !frozenByCutin) {
        if (hitstopRef.current > 0) {
          hitstopRef.current = Math.max(0, hitstopRef.current - rawDt);
          if (hitstopRef.current === 0) {
            setHitstopActive(false);
          }
        } else if (cur.status === 'running') {
          stepBattle(cur, rawDt * battleSpeedRef.current, {
            autoUlt: autoUltRef.current,
          });
          const important = ingestEvents(cur);
          applyUnitTransforms(cur.units);

          if (cur.status !== 'running') {
            for (const u of cur.units) {
              const el = unitElRefs.current[u.uid];
              if (el) {
                el.style.transform = 'translate3d(-50%, -50%, 0)';
                if (!u.alive) el.style.opacity = '0.24';
              }
            }
            if (cutinActiveRef.current) {
              pendingSettlementRef.current = cur;
            } else {
              settleBattleOnce(cur);
            }
            setSnapshot(snapshotBattle(cur));
            lastSnapAtRef.current = now;
          } else if (important || now - lastSnapAtRef.current >= 50) {
            setSnapshot(snapshotBattle(cur));
            lastSnapAtRef.current = now;
          }
        }
      }

      // 60fps Canvas 特效、水墨消散粒子与三轨防撞飘字渲染
      const sized = syncCanvasSize();
      if (sized) {
        const ctx = sized.canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(sized.dpr, 0, 0, sized.dpr, 0, 0);
          ctx.clearRect(0, 0, sized.width, sized.height);

          // 特效在命中顿帧/特写时缓慢留韵，普通帧全速推进
          const vfxDt = frozenByCutin ? rawDt * 0.15 : hitstopRef.current > 0 ? rawDt * 0.25 : rawDt;

          const vfxArr = vfxListRef.current;
          for (let i = vfxArr.length - 1; i >= 0; i--) {
            const p = vfxArr[i];
            p.age += vfxDt;
            if (p.age >= p.duration) {
              vfxArr.splice(i, 1);
            } else {
              drawVfxParticle(ctx, p, sized.width, sized.height);
            }
          }

          const sparks = sparksRef.current;
          for (let i = sparks.length - 1; i >= 0; i--) {
            const sp = sparks[i];
            sp.age += vfxDt;
            if (sp.age >= sp.duration) {
              sparks.splice(i, 1);
            } else {
              sp.vy += sp.gravity * vfxDt;
              sp.xPct += sp.vx * vfxDt;
              sp.yPct += sp.vy * vfxDt;
              const fade = 1 - sp.age / sp.duration;
              const sx = (sp.xPct / 100) * sized.width;
              const sy = (sp.yPct / 100) * sized.height;
              const sr = Math.max(0.6, sp.size * fade);

              ctx.save();
              ctx.globalAlpha = sp.shape === 'ink' ? fade * 0.85 : fade;
              ctx.fillStyle = sp.color;
              if (sp.shape === 'diamond') {
                ctx.translate(sx, sy);
                ctx.rotate(Math.PI / 4);
                ctx.fillRect(-sr, -sr, sr * 2, sr * 2);
              } else if (sp.shape === 'ink') {
                ctx.beginPath();
                ctx.ellipse(sx, sy, sr * 1.15, sr * 0.85, sp.xPct * 0.1, 0, Math.PI * 2);
                ctx.fill();
              } else {
                ctx.beginPath();
                ctx.arc(sx, sy, sr, 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.restore();
            }
          }

          const bondArcs = bondArcsRef.current;
          for (let i = bondArcs.length - 1; i >= 0; i--) {
            const arc = bondArcs[i];
            arc.age += vfxDt;
            if (arc.age >= arc.duration) {
              bondArcs.splice(i, 1);
            } else {
              drawBondComboArc(ctx, arc, sized.width, sized.height);
            }
          }

          const texts = floatingTextsRef.current;
          for (let i = texts.length - 1; i >= 0; i--) {
            const ft = texts[i];
            ft.age += frozenByCutin ? rawDt * 0.2 : rawDt;
            ft.offsetXPx += ft.vxPx * rawDt;
            ft.offsetYPx += ft.vyPx * rawDt;
            if (ft.track === 'damage') {
              // 弹性抛物线减速并微微下沉
              ft.vyPx += 92 * rawDt;
              ft.vxPx *= Math.pow(0.45, rawDt);
            } else {
              ft.vyPx *= Math.pow(0.32, rawDt);
            }
            if (ft.age >= ft.duration) {
              texts.splice(i, 1);
            } else {
              drawFloatingText(ctx, ft, sized.width, sized.height);
            }
          }
        }
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      if (ultTimerRef.current !== null) {
        window.clearTimeout(ultTimerRef.current);
        ultTimerRef.current = null;
      }
      if (bondBannerTimerRef.current !== null) {
        window.clearTimeout(bondBannerTimerRef.current);
        bondBannerTimerRef.current = null;
      }
      if (cutinTimerRef.current !== null) {
        window.clearTimeout(cutinTimerRef.current);
        cutinTimerRef.current = null;
      }
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
        shakeTimerRef.current = null;
      }
      if (shakeRafRef.current !== null) {
        window.cancelAnimationFrame(shakeRafRef.current);
        shakeRafRef.current = null;
      }
    };
  }, [battleKey, retryNonce, ingestEvents, settleBattleOnce]);

  const handleSpeedSelect = (speed: 1 | 2 | 4) => {
    if (speed === 4 && !canUse4x) {
      showToast('VIP 5 解锁 4x 极速，可前往珍宝阁免费升 VIP 5');
      return;
    }
    playTap();
    setBattleSpeed(speed);
  };

  const handleCycleCutinMode = () => {
    const next = CUTIN_MODE_META[ultCutinMode].next;
    playTap();
    setUltCutinMode(next);
  };

  const handleToggleAuto = () => {
    playTap();
    toggleAutoUlt();
  };

  const handleSkip = () => {
    if (!canSkip) {
      showToast('VIP 3 解锁直接跳过结算，可前往珍宝阁免费升 VIP');
      return;
    }
    const cur = stateRef.current;
    if (!cur || cur.status !== 'running') return;
    playTap();
    if (cutinTimerRef.current !== null) {
      window.clearTimeout(cutinTimerRef.current);
      cutinTimerRef.current = null;
    }
    cutinActiveRef.current = null;
    cutinQueueRef.current = [];
    pendingSettlementRef.current = null;
    setUltCutin(null);
    setUltBanner(null);

    fastForwardBattle(cur);
    const latestId =
      cur.events.length > 0 ? cur.events[cur.events.length - 1].id : lastSeenEventIdRef.current;
    lastSeenEventIdRef.current = Math.max(lastSeenEventIdRef.current, latestId);
    floatingTextsRef.current = [];
    vfxListRef.current = [];
    sparksRef.current = [];
    bondArcsRef.current = [];
    settleBattleOnce(cur);
    setSnapshot(snapshotBattle(cur));
  };

  const handleManualUlt = (unitUid: string) => {
    const cur = stateRef.current;
    if (!cur || cur.status !== 'running' || cutinActiveRef.current) return;
    const triggered = triggerManualUlt(cur, unitUid);
    if (triggered) {
      ingestEvents(cur);
      if (cur.status !== 'running') {
        if (cutinActiveRef.current) {
          pendingSettlementRef.current = cur;
        } else {
          settleBattleOnce(cur);
        }
      }
      setSnapshot(snapshotBattle(cur));
    }
  };

  const handleRetry = () => {
    playTap();
    setRetryNonce((n) => n + 1);
  };

  const handleJump = (tab: 'spirits' | 'realm') => {
    const wasDefeat = snapshot?.status === 'defeat' && !ultCutin;
    playTap();
    setTab(tab);
    onClose();
    if (wasDefeat) {
      useGameStore.getState().triggerFlashDeal('defeat');
    }
  };

  // 派生展示数据
  const units = snapshot?.units ?? [];
  const allies = units.filter((u) => u.side === 'ally');
  const enemyUnits = units.filter((u) => u.side === 'enemy');
  const allyAliveCount = allies.filter((u) => u.alive).length;
  const enemyAliveCount = enemyUnits.filter((u) => u.alive).length;
  const allyTotalHp = allies.reduce((s, u) => s + Math.max(0, u.hp), 0);
  const allyTotalMaxHp = Math.max(1, allies.reduce((s, u) => s + u.maxHp, 0));
  const enemyTotalHp = enemyUnits.reduce((s, u) => s + Math.max(0, u.hp), 0);
  const enemyTotalMaxHp = Math.max(1, enemyUnits.reduce((s, u) => s + u.maxHp, 0));
  const allyHpPct = Math.round((allyTotalHp / allyTotalMaxHp) * 100);
  const enemyHpPct = Math.round((enemyTotalHp / enemyTotalMaxHp) * 100);
  const secondsLeft = snapshot ? snapshot.maxDuration - snapshot.elapsed : 90;

  const allyBySlot = new Map<number, UnitSnapshot>();
  for (const a of allies) allyBySlot.set(a.slot, a);

  // 综合贡献 MVP（输出 × 1.0 + 治疗 × 1.15 + 承伤 × 0.45）与三维战报
  const battleReport = useMemo(() => {
    if (!snapshot) return null;
    const allyList = snapshot.units.filter((u) => u.side === 'ally');
    if (allyList.length === 0) return null;

    const rows = allyList.map((u) => {
      const damage = snapshot.totalDamageByUid[u.uid] ?? 0;
      const healing = snapshot.totalHealingByUid[u.uid] ?? 0;
      const taken = snapshot.totalTakenByUid[u.uid] ?? 0;
      const score = damage + healing * 1.15 + taken * 0.45;
      return { unit: u, def: SPIRIT_MAP[u.spiritId], damage, healing, taken, score };
    });

    const mvp = [...rows].sort((a, b) => b.score - a.score)[0];
    const totals = {
      damage: rows.reduce((s, r) => s + r.damage, 0),
      healing: rows.reduce((s, r) => s + r.healing, 0),
      taken: rows.reduce((s, r) => s + r.taken, 0),
    };
    const maxValues = {
      damage: Math.max(1, ...rows.map((r) => r.damage)),
      healing: Math.max(1, ...rows.map((r) => r.healing)),
      taken: Math.max(1, ...rows.map((r) => r.taken)),
    };
    return { rows, mvp, totals, maxValues };
  }, [snapshot]);

  const confettiPieces = useMemo(
    () =>
      Array.from({ length: 20 }, (_, idx) => ({
        id: idx,
        leftPct: 4 + ((idx * 39) % 92),
        driftX: (idx % 2 === 0 ? 1 : -1) * (10 + ((idx * 17) % 34)),
        spin: (idx % 2 === 0 ? 1 : -1) * (240 + ((idx * 53) % 340)),
        dur: 1.55 + ((idx * 19) % 85) / 100,
        delay: ((idx * 23) % 45) / 100,
        width: idx % 3 === 0 ? 8 : 6,
        height: idx % 3 === 0 ? 11 : 8,
        color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
      })),
    [],
  );

  const rewardSummary = useMemo(() => {
    if (!receipt) {
      return {
        jade: 0,
        summonTicket: 0,
        copper: 0,
        spiritExp: 0,
        breakStone: 0,
        essence: 0,
        tag: null as string | null,
        artifacts: [] as ArtifactInstance[],
      };
    }
    if (receipt.kind === 'campaign') {
      const d = receipt.data;
      return {
        jade: d.jade,
        summonTicket: d.summonTicket,
        copper: d.copper,
        spiritExp: d.spiritExp,
        breakStone: 0,
        essence: 0,
        tag: d.isFirstClear ? '首通大礼' : null,
        artifacts: d.artifact ? [d.artifact] : [],
      };
    }
    if (receipt.kind === 'tower') {
      const d = receipt.data;
      return {
        jade: d.jade,
        summonTicket: 0,
        copper: d.copper,
        spiritExp: 0,
        breakStone: d.breakStone,
        essence: 0,
        tag: d.isNewRecord ? '破境新纪录' : null,
        artifacts: d.artifact ? [d.artifact] : [],
      };
    }
    const d = receipt.data;
    return {
      jade: 0,
      summonTicket: 0,
      copper: d.copper,
      spiritExp: 0,
      breakStone: 0,
      essence: d.essence,
      tag: `第 ${d.tier} 层`,
      artifacts: d.artifacts,
    };
  }, [receipt]);

  const isVictory = snapshot?.status === 'victory' && !ultCutin;
  const isDefeat = snapshot?.status === 'defeat' && !ultCutin;

  const renderReportPanel = () => {
    if (!battleReport) return null;
    const { rows, mvp, totals, maxValues } = battleReport;
    const sortedRows = [...rows].sort((a, b) => b[statMetric] - a[statMetric]);
    const meta = STAT_META[statMetric];

    return (
      <div className="space-y-2.5">
        {/* MVP 高光立绘卡 + 朱红 MVP 印章 */}
        {mvp?.def ? (
          <div className="folio-well relative flex items-center gap-3 overflow-hidden p-2.5">
            <div className="relative w-[68px] shrink-0">
              <SpiritCardThumb spirit={mvp.def} owned size="sm" />
              <span
                aria-label="MVP"
                className="b2-mvp-stamp font-display pointer-events-none absolute -top-1 -right-2 rounded-[5px] border border-[#FFF4B8] bg-[#C62F24] px-1.5 py-[1px] text-[9px] font-black tracking-[0.06em] text-[#FAF7F0]"
                style={{ boxShadow: '0 3px 8px rgba(198, 47, 36, 0.36)' }}
              >
                MVP
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <SealBadge tone="cinnabar">头功</SealBadge>
                <span className="font-display truncate text-[13.5px] font-bold text-[#171614]">
                  {mvp.unit.name}
                </span>
              </div>
              <div className="mt-1.5 grid grid-cols-3 gap-1 text-[9.5px] leading-tight">
                <div className="rounded-[6px] bg-[#FAF7F0]/85 px-1.5 py-1 text-center">
                  <div className="text-[#6A6256]">输出</div>
                  <div className="tabular-nums font-bold text-[#9F2219]">
                    {formatCompactBattleNum(mvp.damage)}
                  </div>
                </div>
                <div className="rounded-[6px] bg-[#FAF7F0]/85 px-1.5 py-1 text-center">
                  <div className="text-[#6A6256]">承伤</div>
                  <div className="tabular-nums font-bold text-[#1B4163]">
                    {formatCompactBattleNum(mvp.taken)}
                  </div>
                </div>
                <div className="rounded-[6px] bg-[#FAF7F0]/85 px-1.5 py-1 text-center">
                  <div className="text-[#6A6256]">治疗</div>
                  <div className="tabular-nums font-bold text-[#1C634D]">
                    {formatCompactBattleNum(mvp.healing)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {/* 三维战报切换：输出 / 承伤 / 治疗 */}
        <div className="folio-box p-2.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#171614]">战功明细</span>
            <div
              role="tablist"
              aria-label="战功维度切换"
              className="flex items-center rounded-[7px] border border-[#171614]/16 bg-[#EDE6D8] p-[2px]"
            >
              {(['damage', 'taken', 'healing'] as const).map((metric) => {
                const active = statMetric === metric;
                return (
                  <button
                    key={metric}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      playTap();
                      setStatMetric(metric);
                    }}
                    className={`rounded-[5px] px-2 py-[2.5px] text-[10px] font-bold leading-none transition-colors ${
                      active
                        ? 'text-[#FAF7F0]'
                        : 'text-[#4B453C] hover:text-[#171614]'
                    }`}
                    style={active ? { backgroundColor: STAT_META[metric].barColor } : undefined}
                  >
                    {STAT_META[metric].label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            {sortedRows.map((row) => {
              const val = row[statMetric];
              const pctOfTeam =
                totals[statMetric] > 0 ? Math.round((val / totals[statMetric]) * 100) : 0;
              const widthPct = val > 0 ? Math.max(6, Math.round((val / maxValues[statMetric]) * 100)) : 0;
              return (
                <div key={row.unit.uid} className="flex items-center gap-2">
                  <UnitMiniPortrait
                    portraitPath={row.unit.portraitPath}
                    glyph={row.unit.glyph}
                    name={row.unit.name}
                    faction={row.unit.faction}
                    className="h-7 w-7 shrink-0 rounded-[6px] border border-[#171614]/18"
                    glyphClassName="text-[12px]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-1 text-[10px] leading-none">
                      <span className="font-display truncate font-bold text-[#171614]">
                        {row.unit.name}
                      </span>
                      <span className="tabular-nums shrink-0 font-bold" style={{ color: meta.textColor }}>
                        {formatNumber(val)}
                        <span className="ml-1 text-[9px] font-medium text-[#6A6256]">
                          {pctOfTeam}%
                        </span>
                      </span>
                    </div>
                    <div className="mt-1 h-[5px] w-full overflow-hidden rounded-full bg-[#171614]/12">
                      <div
                        className="b2-stat-bar-fill h-full rounded-full"
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: meta.barColor,
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const overlayContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`战斗剧场：${title}`}
      className="absolute inset-0 z-[45] flex flex-col overflow-hidden bg-[#171614]"
    >
      {/* 顶栏控制区（双行清爽布局 + 真机安全区，390px 零拥挤） */}
      <header
        className="flex shrink-0 flex-col gap-1.5 border-b-2 border-[#C62F24] bg-[#171614] px-2.5 pb-2 text-[#FAF7F0]"
        style={{ paddingTop: 'max(8px, var(--sat))' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <span className="shrink-0 rounded-[5px] bg-[#C62F24] px-1.5 py-[1px] text-[9px] font-bold tracking-[0.04em] text-[#FAF7F0]">
              {MODE_LABELS[mode].badge}
            </span>
            <h2 className="font-display truncate text-[13.5px] font-bold leading-tight tracking-[0.03em] text-[#FAF7F0]">
              {title}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              playTap();
              onClose();
            }}
            aria-label="退出战斗"
            className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[7px] border border-[#FAF7F0]/22 bg-[#26231E] text-[#FAF7F0] hover:bg-[#3A352E]"
          >
            <IconClose className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 text-[9.5px] leading-none">
            <span
              className={`tabular-nums inline-flex shrink-0 items-center gap-1 rounded-[5px] border px-1.5 py-[2px] font-semibold ${
                secondsLeft <= 15
                  ? 'border-[#C62F24]/80 bg-[#C62F24]/25 text-[#F5D3CD]'
                  : 'border-[#FAF7F0]/20 bg-[#26231E] text-[#EDE6D8]'
              }`}
            >
              <IconClock className="h-2.5 w-2.5" />
              {formatCountdown(secondsLeft)}
            </span>
            {subtitle ? <span className="truncate text-[#C8BEAC]">{subtitle}</span> : null}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {/* 大招 45° 特写开关 */}
            <button
              type="button"
              onClick={handleCycleCutinMode}
              title={CUTIN_MODE_META[ultCutinMode].title}
              className={`h-[24px] rounded-[7px] border px-1.5 text-[9.5px] font-bold leading-none whitespace-nowrap transition-colors ${
                ultCutinMode === 'all'
                  ? 'border-[#D4A853]/75 bg-[#6B1D16] text-[#FFF4B8]'
                  : ultCutinMode === 'once'
                    ? 'border-[#A855F7]/70 bg-[#3B1E5C] text-[#E9D5FF]'
                    : 'border-[#FAF7F0]/20 bg-[#24211C] text-[#9A9081]'
              }`}
            >
              {CUTIN_MODE_META[ultCutinMode].label}
            </button>

            {/* 倍速切换 1x / 2x / 4x */}
            <div
              role="group"
              aria-label="战斗倍速"
              className="flex items-center rounded-[7px] border border-[#FAF7F0]/20 bg-[#24211C] p-[2px]"
            >
              {([1, 2, 4] as const).map((sp) => {
                const active = battleSpeed === sp;
                const locked = sp === 4 && !canUse4x;
                return (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => handleSpeedSelect(sp)}
                    title={locked ? 'VIP 5 解锁 4x 极速' : `${sp} 倍速`}
                    className={`tabular-nums relative rounded-[5px] px-1.5 py-[2.5px] text-[9.5px] font-bold leading-none transition-colors ${
                      active
                        ? 'bg-[#C62F24] text-[#FAF7F0]'
                        : locked
                          ? 'text-[#8C8375]'
                          : 'text-[#D8CEBC] hover:bg-[#FAF7F0]/10'
                    }`}
                  >
                    {sp}x
                    {locked ? (
                      <span aria-hidden="true" className="ml-[1px] text-[8px] text-[#D4A853]">
                        *
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {/* 自动大招 */}
            <button
              type="button"
              onClick={handleToggleAuto}
              aria-pressed={autoUlt}
              className={`h-[24px] rounded-[7px] border px-2 text-[9.5px] font-bold leading-none whitespace-nowrap transition-colors ${
                autoUlt
                  ? 'border-[#8D1D15] bg-[#C62F24] text-[#FAF7F0]'
                  : 'border-[#FAF7F0]/24 bg-[#26231E] text-[#D8CEBC]'
              }`}
            >
              自动
            </button>

            {/* 跳过结算 */}
            <button
              type="button"
              onClick={handleSkip}
              title={canSkip ? '直接快进结算' : 'VIP 3 解锁跳过'}
              className={`h-[24px] rounded-[7px] border px-2 text-[9.5px] font-bold leading-none whitespace-nowrap transition-colors ${
                canSkip
                  ? 'border-[#D4A853]/65 bg-[#3A301F] text-[#F4D993]'
                  : 'border-[#FAF7F0]/18 bg-[#24211C] text-[#9A9081]'
              }`}
            >
              跳过
            </button>
          </div>
        </div>
      </header>

      {/* 阵营共鸣与总血量态势条 */}
      <div
        className="flex shrink-0 items-center justify-between gap-2 border-b border-[#171614]/14 px-2.5 py-1.5 text-[10px]"
        style={{ backgroundColor: arenaTheme.borderTint }}
      >
        <div className="flex min-w-0 items-center gap-1">
          <span className="tabular-nums font-bold text-[#1C634D]">
            我方 {allyAliveCount}/{allies.length || 5}
          </span>
          {snapshot?.allyResonanceLabel ? (
            <SealBadge tone="jade" className="px-1 py-[0.5px] text-[8.5px]">
              {snapshot.allyResonanceLabel}
            </SealBadge>
          ) : null}
          {snapshot && snapshot.activeAllyBonds.length > 0 ? (
            <SealBadge tone="gold" className="px-1 py-[0.5px] text-[8.5px] whitespace-nowrap">
              羁绊×{snapshot.activeAllyBonds.length}
            </SealBadge>
          ) : null}
        </div>

        {/* 双方总血量对比条 */}
        <div className="flex h-[7px] w-[104px] shrink-0 overflow-hidden rounded-full border border-[#171614]/18 bg-[#E4DDD0]">
          <div
            className="h-full bg-[#1F7A5D] transition-[width] duration-150"
            style={{ width: `${allyHpPct / 2}%` }}
          />
          <div className="min-w-0 flex-1" />
          <div
            className="h-full bg-[#C62F24] transition-[width] duration-150"
            style={{ width: `${enemyHpPct / 2}%` }}
          />
        </div>

        <div className="flex min-w-0 items-center justify-end gap-1">
          {snapshot?.enemyResonanceLabel ? (
            <SealBadge tone="cinnabar" className="px-1 py-[0.5px] text-[8.5px]">
              {snapshot.enemyResonanceLabel}
            </SealBadge>
          ) : null}
          <span className="tabular-nums font-bold text-[#B4251B]">
            敌方 {enemyAliveCount}/{enemyUnits.length || 5}
          </span>
        </div>
      </div>

      {/* 主战场：10 章节主题宣纸水墨底 + 环境飘落物 + 10 尊立体单位卡 + 60fps Canvas 特效飘字 */}
      <main
        ref={arenaRef}
        className={`relative min-h-0 flex-1 overflow-hidden ${
          shakeKind === 'lg'
            ? 'b2-shake-lg'
            : shakeKind === 'sm'
              ? 'b2-shake-sm'
              : hitstopActive
                ? 'b2-hitstop-jitter'
                : ''
        }`}
        style={{ backgroundColor: arenaTheme.skyMid }}
      >
        {/* 章节主题山河水墨底（纯矢量渐变） */}
        <svg
          viewBox="0 0 400 520"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <defs>
            <linearGradient id="shArenaSkyV2" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={arenaTheme.skyTop} />
              <stop offset="48%" stopColor={arenaTheme.skyMid} />
              <stop offset="100%" stopColor={arenaTheme.skyBot} />
            </linearGradient>
            <linearGradient id="shArenaFarV2" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={arenaTheme.farMountain} stopOpacity="0.34" />
              <stop offset="100%" stopColor={arenaTheme.skyMid} stopOpacity="0.06" />
            </linearGradient>
            <linearGradient id="shArenaMidV2" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={arenaTheme.midMountain} stopOpacity="0.3" />
              <stop offset="100%" stopColor={arenaTheme.skyBot} stopOpacity="0.08" />
            </linearGradient>
            <radialGradient id="shArenaSunV2" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={arenaTheme.sunColor} stopOpacity="0.22" />
              <stop offset="100%" stopColor={arenaTheme.sunColor} stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect x="0" y="0" width="400" height="520" fill="url(#shArenaSkyV2)" />
          <circle cx="200" cy="112" r="64" fill="url(#shArenaSunV2)" />
          <circle cx="200" cy="112" r="24" fill={arenaTheme.sunColor} fillOpacity="0.16" />
          <path
            d="M-10 198 C34 152, 74 128, 118 148 C156 164, 184 114, 224 128 C264 142, 304 108, 348 134 C376 150, 392 162, 412 172 L412 310 L-10 310 Z"
            fill="url(#shArenaFarV2)"
          />
          <path
            d="M-10 250 C48 214, 96 198, 148 220 C196 240, 232 186, 290 212 C336 232, 372 204, 412 222 L412 360 L-10 360 Z"
            fill="url(#shArenaMidV2)"
          />
          <path
            d="M-10 250 C48 214, 96 198, 148 220 C196 240, 232 186, 290 212 C336 232, 372 204, 412 222"
            fill="none"
            stroke={arenaTheme.ridgeStroke}
            strokeWidth="1.2"
            strokeOpacity="0.24"
          />
          <ellipse
            cx="200"
            cy="275"
            rx="168"
            ry="184"
            fill="none"
            stroke="#171614"
            strokeWidth="1"
            strokeOpacity="0.09"
          />
          <ellipse
            cx="200"
            cy="275"
            rx="116"
            ry="128"
            fill="none"
            stroke="#171614"
            strokeWidth="1"
            strokeDasharray="4 6"
            strokeOpacity="0.11"
          />
          <line
            x1="200"
            y1="26"
            x2="200"
            y2="494"
            stroke={arenaTheme.sunColor}
            strokeWidth="1"
            strokeDasharray="4 6"
            strokeOpacity="0.28"
          />
          <ellipse cx="96" cy="272" rx="76" ry="158" fill={arenaTheme.allyWash} fillOpacity="0.06" />
          <ellipse cx="304" cy="272" rx="76" ry="158" fill={arenaTheme.enemyWash} fillOpacity="0.06" />
        </svg>

        {/* 12–16 颗慢速章节主题环境粒子 */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[2] overflow-hidden">
          {ambientParticles.map((m) => (
            <span
              key={m.id}
              className={`${arenaTheme.particleAnim} absolute`}
              style={{
                left: `${m.leftPct}%`,
                top: `${m.topPct}%`,
                width: `${m.size}px`,
                height: `${m.size}px`,
                backgroundColor: m.color,
                borderRadius: arenaTheme.particleShape === 'diamond' ? '1.5px' : '999px',
                transform: arenaTheme.particleShape === 'diamond' ? 'rotate(45deg)' : undefined,
                boxShadow: `0 0 6px ${m.color}`,
                ['--mote-dur' as string]: `${m.dur}s`,
                ['--mote-delay' as string]: `${m.delay}s`,
                ['--drift-x' as string]: `${m.driftX}px`,
                ['--mote-alpha' as string]: `${m.alpha}`,
              }}
            />
          ))}
        </div>

        {/* 章节主题水印印签 */}
        <div
          aria-hidden="true"
          className="font-display pointer-events-none absolute bottom-2 left-1/2 z-[2] -translate-x-1/2 rounded-full border border-[#171614]/12 bg-[#FAF7F0]/55 px-2.5 py-[2px] text-[9px] font-bold tracking-[0.14em] text-[#4B453C]/78"
        >
          {arenaTheme.label}
        </div>

        {/* 无上阵神兽防御兜底 */}
        {noAlliesError ? (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center p-6 text-center">
            <div className="folio-frame space-y-3 p-5">
              <div className="font-display text-[16px] font-bold text-[#171614]">
                战阵暂无上阵神兽
              </div>
              <p className="text-[12px] text-[#4B453C]">
                请先前往「灵兽」页签编入至少 1 位出战神兽后再启征伐。
              </p>
              <button
                type="button"
                onClick={() => handleJump('spirits')}
                className="btn-chop-cinnabar w-full py-2 text-[12px]"
              >
                前往编队
              </button>
            </div>
          </div>
        ) : null}

        {/* 10 尊实时立体单位卡 */}
        <div className="absolute inset-0 z-10">
          {units.map((unit) => {
            const isAlly = unit.side === 'ally';
            const hpPct = Math.max(0, Math.min(100, (unit.hp / unit.maxHp) * 100));
            const shieldPct = Math.max(0, Math.min(100, (unit.shield / unit.maxHp) * 100));
            const energyPct = Math.max(0, Math.min(100, unit.energy));
            const isReadyUlt =
              isAlly && unit.alive && unit.eggTimer <= 0 && unit.energy >= 100 && !isUnitControlled(unit);
            const chips = unit.alive ? getStatusChips(unit) : [];
            const factionTone = FACTION_PRINT_TONES[unit.faction];
            const isGhost = !unit.alive && unit.deathTimer <= 0;

            return (
              <div
                key={unit.uid}
                ref={(el) => {
                  unitElRefs.current[unit.uid] = el;
                }}
                style={{
                  left: `${unit.homeX}%`,
                  top: `${unit.homeY}%`,
                  transform: 'translate3d(-50%, -50%, 0)',
                  opacity: isGhost ? 0.24 : 1,
                }}
                className={`pointer-events-none absolute w-[62px] select-none ${
                  isGhost ? 'b2-unit-ghost' : ''
                }`}
              >
                {/* 活跃状态徽标 */}
                {chips.length > 0 ? (
                  <div className="mb-[2px] flex flex-wrap items-center justify-center gap-[2px]">
                    {chips.map((c, idx) => (
                      <span
                        key={`${c.label}-${idx}`}
                        className="rounded-[4px] px-[3px] py-[0.5px] text-[8px] font-bold leading-none"
                        style={{ backgroundColor: c.bg, color: c.fg }}
                      >
                        {c.label}
                      </span>
                    ))}
                  </div>
                ) : null}

                {/* 单位卡本体 */}
                <div
                  className={`relative rounded-[10px] border bg-[#FAF7F0] p-[2.5px] transition-colors ${
                    unit.hitFlashTimer > 0
                      ? 'border-[#FFF4B8] bg-[#FFFFFF]'
                      : isReadyUlt
                        ? 'border-[#C62F24] rail-cursor-pulse'
                        : unit.isBoss
                          ? 'border-[1.5px] border-[#8A5C0C]'
                          : isAlly
                            ? 'border-[#1C634D]/45'
                            : 'border-[#C62F24]/45'
                  }`}
                  style={{
                    boxShadow:
                      unit.hitFlashTimer > 0
                        ? '0 0 14px rgba(255, 255, 255, 0.9), 0 0 0 1.5px #C62F24'
                        : unit.isBoss
                          ? '0 4px 14px rgba(198, 47, 36, 0.24)'
                          : '0 3px 10px rgba(34, 27, 19, 0.12)',
                  }}
                >
                  {/* 微型立绘 / glyph 方印 */}
                  <div className="relative overflow-hidden rounded-[8px]">
                    <UnitMiniPortrait
                      portraitPath={unit.portraitPath}
                      glyph={unit.glyph}
                      name={unit.name}
                      faction={unit.faction}
                      className="h-[46px] w-full rounded-[8px]"
                      glyphClassName="text-[20px]"
                    />

                    {/* 受击纯白闪帧 */}
                    {unit.hitFlashTimer > 0 && unit.alive ? (
                      <div
                        aria-hidden="true"
                        className="b2-unit-hit-flash pointer-events-none absolute inset-0 rounded-[8px]"
                      />
                    ) : null}

                    {/* Boss 红点冠标 */}
                    {unit.isBoss ? (
                      <span
                        title="首领"
                        className="absolute top-[2px] right-[2px] flex items-center gap-[2px] rounded-full border border-[#FAF7F0]/85 bg-[#C62F24] px-1 py-[1px] text-[7.5px] font-bold leading-none text-[#FAF7F0]"
                      >
                        <span className="h-[4px] w-[4px] rounded-full bg-[#F6CF69]" />
                        王
                      </span>
                    ) : null}

                    {/* 凤凰火卵遮罩 */}
                    {unit.alive && unit.eggTimer > 0 ? (
                      <div className="absolute inset-0 flex flex-col items-center justify-center rounded-[8px] bg-[#9F2219]/78 text-[#FAF7F0]">
                        <span className="font-display text-[14px] font-bold leading-none">
                          卵
                        </span>
                        <span className="tabular-nums mt-0.5 text-[8px] font-semibold leading-none">
                          {unit.eggTimer.toFixed(1)}s
                        </span>
                      </div>
                    ) : null}

                    {/* 阵亡印记 */}
                    {!unit.alive ? (
                      <div className="absolute inset-0 flex items-center justify-center rounded-[8px] bg-[#171614]/56">
                        <span className="font-display text-[14px] font-bold text-[#FAF7F0]">
                          陨
                        </span>
                      </div>
                    ) : null}
                  </div>

                  {/* 血条 + 白色护盾条 */}
                  <div className="relative mt-[3px] h-[5px] w-full overflow-hidden rounded-full bg-[#171614]/18">
                    <div
                      className="h-full transition-[width] duration-100"
                      style={{
                        width: `${hpPct}%`,
                        backgroundColor: isAlly
                          ? hpPct < 30
                            ? '#D53A2E'
                            : '#1F7A5D'
                          : unit.isBoss
                            ? '#A41D14'
                            : '#C62F24',
                      }}
                    />
                    {shieldPct > 0 ? (
                      <div
                        className="absolute inset-y-0 right-0 border-l border-[#1B4163]/55 bg-[#FAF7F0]"
                        style={{ width: `${shieldPct}%` }}
                      />
                    ) : null}
                  </div>

                  {/* 能量条 */}
                  <div className="mt-[2px] h-[3px] w-full overflow-hidden rounded-full bg-[#171614]/14">
                    <div
                      className="h-full transition-[width] duration-100"
                      style={{
                        width: `${energyPct}%`,
                        backgroundColor: energyPct >= 100 ? '#C62F24' : '#D4A031',
                      }}
                    />
                  </div>

                  {/* 单位姓名 */}
                  <div className="mt-[2px] flex items-center justify-center gap-[2px] px-[1px]">
                    <span
                      aria-hidden="true"
                      className="h-[4px] w-[4px] shrink-0 rounded-full"
                      style={{ backgroundColor: factionTone.ink }}
                    />
                    <span className="font-display truncate text-[9px] font-bold leading-none text-[#171614]">
                      {unit.name}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* 60fps HTML5 Canvas 技能特效、水墨消散与三轨防撞飘字层 */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 h-full w-full"
        />

        {/* 宿命羁绊开场光环非阻塞横幅 */}
        {bondBanner && !ultCutin ? (
          <div
            key={`bond-${bondBanner.id}`}
            className="pointer-events-none absolute inset-x-3 top-[13%] z-30 flex justify-center"
          >
            <div
              className="folio-leaf-enter flex max-w-full items-center gap-1.5 rounded-full border border-[#F5D276]/90 px-3.5 py-1.5 text-[11px] font-bold tracking-[0.04em] text-[#FFF7DA]"
              style={{
                background:
                  'linear-gradient(90deg, rgba(84,22,15,0.92) 0%, rgba(145,38,24,0.95) 50%, rgba(84,22,15,0.92) 100%)',
                boxShadow: '0 6px 18px rgba(23, 22, 20, 0.34)',
              }}
            >
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#FDE68A]"
              />
              <span className="font-display truncate">
                宿命羁绊激活 · {bondBanner.names.join(' · ')}
              </span>
            </div>
          </div>
        ) : null}

        {/* R / SR 或关闭特写时的轻量大招横幅 */}
        {ultBanner && !ultCutin ? (
          <div
            key={ultBanner.id}
            className="pointer-events-none absolute inset-x-0 top-[44%] z-30 -translate-y-1/2"
          >
            <div
              className="folio-leaf-enter flex items-center justify-center gap-2.5 border-y-2 border-[#C62F24] bg-[#171614]/94 px-4 py-2 text-[#FAF7F0]"
              style={{ boxShadow: '0 10px 26px rgba(23, 22, 20, 0.36)' }}
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-[#D4A853]/75 bg-[#2A2621]">
                {SPIRIT_MAP[ultBanner.spiritId] ? (
                  <UnitMiniPortrait
                    portraitPath={SPIRIT_MAP[ultBanner.spiritId].portraitPath}
                    glyph={SPIRIT_MAP[ultBanner.spiritId].glyph}
                    name={ultBanner.unitName}
                    faction={ultBanner.faction}
                    className="h-full w-full"
                    glyphClassName="text-[18px]"
                  />
                ) : null}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`rounded-[5px] px-1.5 py-[1px] text-[9px] font-bold leading-none ${
                      ultBanner.side === 'ally'
                        ? 'bg-[#C62F24] text-[#FAF7F0]'
                        : 'bg-[#4B453C] text-[#F5D3CD]'
                    }`}
                  >
                    {ultBanner.side === 'ally' ? '奥义' : '敌技'}
                  </span>
                  <span className="text-[10px] font-semibold text-[#D8CEBC]">
                    {FACTIONS[ultBanner.faction].name} · {RARITY_META[ultBanner.rarity].label}
                  </span>
                </div>
                <div className="font-display mt-0.5 truncate text-[15px] font-bold tracking-[0.06em] text-[#FAF7F0]">
                  <span className="text-[#F4D993]">{ultBanner.unitName}</span>
                  <span className="mx-1.5 text-[#C62F24]">·</span>
                  <span>{ultBanner.skillName}</span>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </main>

      {/* 底部 5 枚己方手动大招头像框（燃焰抬升 + 「释」字微签 + 真机安全区） */}
      <footer
        className="shrink-0 border-t border-[#C62F24]/55 bg-[#1B1815] px-2.5 pt-2.5"
        style={{ paddingBottom: 'max(10px, calc(var(--sab) - 6px))' }}
      >
        <div className="grid grid-cols-5 gap-1.5">
          {[0, 1, 2, 3, 4].map((slot) => {
            const unit = allyBySlot.get(slot);
            if (!unit) {
              return (
                <div
                  key={`empty-${slot}`}
                  className="flex h-[76px] items-center justify-center rounded-[10px] border border-dashed border-[#FAF7F0]/18 bg-[#24211C]/70 text-[9.5px] font-medium text-[#8C8375]"
                >
                  空位
                </div>
              );
            }
            const hpPct = Math.max(0, Math.min(100, (unit.hp / unit.maxHp) * 100));
            const energyPct = Math.max(0, Math.min(100, Math.floor(unit.energy)));
            const cc = isUnitControlled(unit);
            const ready =
              unit.alive &&
              unit.eggTimer <= 0 &&
              energyPct >= 100 &&
              !cc &&
              !isVictory &&
              !isDefeat &&
              !ultCutin;

            return (
              <button
                key={unit.uid}
                type="button"
                disabled={!ready}
                onClick={() => handleManualUlt(unit.uid)}
                aria-label={`${unit.name} 大招 ${ready ? '可释放' : `${energyPct}%`}`}
                className={`relative flex h-[76px] flex-col overflow-visible rounded-[10px] border p-[2.5px] text-left transition-transform duration-150 ${
                  ready
                    ? 'b2-ult-ready-avatar cursor-pointer'
                    : unit.alive
                      ? 'border-[#FAF7F0]/22 bg-[#26231E] cursor-default'
                      : 'border-[#FAF7F0]/12 bg-[#1F1C18] opacity-42 grayscale cursor-default'
                }`}
              >
                {/* 燃焰「释」字微签 */}
                {ready ? (
                  <span className="b2-ult-flame-tag font-display absolute -top-[8px] right-[3px] z-10 rounded-[5px] border border-[#FFF4B8] bg-gradient-to-b from-[#F59E0B] to-[#C62F24] px-[4px] py-[1px] text-[9px] font-black leading-none text-[#FFFBEB] shadow-[0_2px_6px_rgba(198,47,36,0.65)]">
                    释
                  </span>
                ) : null}

                <div className="relative min-h-0 flex-1 overflow-hidden rounded-[7px]">
                  <UnitMiniPortrait
                    portraitPath={unit.portraitPath}
                    glyph={unit.glyph}
                    name={unit.name}
                    faction={unit.faction}
                    className="h-full w-full"
                    glyphClassName="text-[18px]"
                  />
                  {cc && unit.alive ? (
                    <span className="absolute inset-0 flex items-center justify-center bg-[#171614]/60 text-[10px] font-bold text-[#F5D3CD]">
                      封
                    </span>
                  ) : !unit.alive ? (
                    <span className="absolute inset-0 flex items-center justify-center bg-[#171614]/66 text-[10px] font-bold text-[#D8CEBC]">
                      陨
                    </span>
                  ) : null}
                </div>

                {/* 血条 */}
                <div className="mt-[2.5px] h-[3.5px] w-full overflow-hidden rounded-full bg-[#171614]">
                  <div
                    className="h-full transition-[width] duration-100"
                    style={{
                      width: `${hpPct}%`,
                      backgroundColor: hpPct < 30 ? '#D53A2E' : '#2E9B74',
                    }}
                  />
                </div>

                {/* 能量充能条 */}
                <div className="mt-[2px] flex items-center gap-1">
                  <div className="h-[3.5px] flex-1 overflow-hidden rounded-full bg-[#171614]">
                    <div
                      className="h-full transition-[width] duration-100"
                      style={{
                        width: `${energyPct}%`,
                        backgroundColor: ready ? '#FBBF24' : '#D8A336',
                      }}
                    />
                  </div>
                  <span
                    className={`tabular-nums shrink-0 text-[8px] font-bold leading-none ${
                      ready ? 'text-[#FDE68A]' : 'text-[#D8CEBC]'
                    }`}
                  >
                    {ready ? '满' : `${energyPct}`}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </footer>

      {/* SSR / SP 大招全屏 45° 斜切暗场顿帧立绘特写 */}
      {ultCutin ? <BattleUltCutin cutin={ultCutin} onDismiss={dismissCutin} /> : null}

      {/* 胜利结算弹层（含 MVP 高光立绘 + 三维战报） */}
      {isVictory ? (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center overflow-hidden p-3"
          style={{ backgroundColor: 'rgba(23, 22, 20, 0.72)' }}
        >
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {confettiPieces.map((piece) => (
              <span
                key={piece.id}
                className="confetti-piece absolute top-0 rounded-[2px]"
                style={{
                  left: `${piece.leftPct}%`,
                  width: `${piece.width}px`,
                  height: `${piece.height}px`,
                  backgroundColor: piece.color,
                  animationDelay: `${piece.delay}s`,
                  ['--drift-x' as string]: `${piece.driftX}px`,
                  ['--spin' as string]: `${piece.spin}deg`,
                  ['--dur' as string]: `${piece.dur}s`,
                }}
              />
            ))}
          </div>

          <section
            aria-label="战斗大捷结算"
            className="folio-frame folio-leaf-enter relative z-10 flex max-h-[90%] w-full max-w-[366px] flex-col overflow-hidden p-[5px]"
            style={{ boxShadow: '0 18px 46px rgba(23, 22, 20, 0.42)' }}
          >
            <div className="relative z-[2] flex min-h-0 flex-1 flex-col overflow-hidden rounded-[9px] border border-[#171614]/15 bg-[#FAF7F0]">
              <div className="flex shrink-0 items-center justify-between border-b border-[#171614]/14 bg-[#EDE6D8] px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <div
                    className="font-display flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] border border-[#8D1D15] bg-[#C62F24] text-[15px] font-bold tracking-[0.06em] text-[#FAF7F0]"
                    style={{ boxShadow: '0 4px 12px rgba(198, 47, 36, 0.3)' }}
                  >
                    大捷
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="font-display truncate text-[15.5px] font-bold tracking-[0.05em] text-[#171614]">
                        {title}
                      </h3>
                      {rewardSummary.tag ? (
                        <SealBadge tone="cinnabar">{rewardSummary.tag}</SealBadge>
                      ) : null}
                    </div>
                    <p className="tabular-nums mt-0.5 text-[10.5px] text-[#4B453C]">
                      用时 {Math.max(1, Math.round(snapshot?.elapsed ?? 0))} 秒 · 凯旋收兵
                    </p>
                  </div>
                </div>
                <IconCrown className="h-5 w-5 shrink-0 text-[#8A5C0C]" />
              </div>

              <div className="scroll-pane flex-1 space-y-2.5 p-3">
                {/* 战利品一览 */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#171614]">
                    <span>此战获赏</span>
                    <span className="text-[10px] font-medium text-[#6A6256]">已自动入库</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {rewardSummary.jade > 0 ? (
                      <LootChip
                        icon={<IconJade className="h-3.5 w-3.5 text-[#1C634D]" />}
                        label="仙玉"
                        value={`+${formatNumber(rewardSummary.jade)}`}
                      />
                    ) : null}
                    {rewardSummary.summonTicket > 0 ? (
                      <LootChip
                        icon={<IconScroll className="h-3.5 w-3.5 text-[#B4251B]" />}
                        label="召灵符"
                        value={`+${rewardSummary.summonTicket}`}
                      />
                    ) : null}
                    {rewardSummary.copper > 0 ? (
                      <LootChip
                        icon={<IconCoin className="h-3.5 w-3.5 text-[#8A5C0C]" />}
                        label="铜钱"
                        value={`+${formatNumber(rewardSummary.copper)}`}
                      />
                    ) : null}
                    {rewardSummary.spiritExp > 0 ? (
                      <LootChip
                        icon={<IconSpark className="h-3.5 w-3.5 text-[#1B4163]" />}
                        label="灵气"
                        value={`+${formatNumber(rewardSummary.spiritExp)}`}
                      />
                    ) : null}
                    {rewardSummary.breakStone > 0 ? (
                      <LootChip
                        icon={<IconShield className="h-3.5 w-3.5 text-[#5B337A]" />}
                        label="突破石"
                        value={`+${formatNumber(rewardSummary.breakStone)}`}
                      />
                    ) : null}
                    {rewardSummary.essence > 0 ? (
                      <LootChip
                        icon={<IconRelic className="h-3.5 w-3.5 text-[#7D5710]" />}
                        label="晶砂"
                        value={`+${formatNumber(rewardSummary.essence)}`}
                      />
                    ) : null}
                  </div>
                </div>

                {/* 掉落器魂卡展示 */}
                {rewardSummary.artifacts.length > 0 ? (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-[#171614]">
                      掉落器魂（{rewardSummary.artifacts.length}）
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {rewardSummary.artifacts.slice(0, 6).map((art) => {
                        const setDef = ARTIFACT_SET_MAP[art.setId];
                        const slotMeta = ARTIFACT_SLOT_META[art.slot];
                        return (
                          <div key={art.id} className="folio-box flex items-center gap-2 p-2">
                            <div
                              className="font-display flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[#171614]/16 text-[15px] font-bold text-[#171614]"
                              style={{ backgroundColor: SET_MINERAL_WASH[art.setId] }}
                            >
                              {setDef.glyph}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1">
                                <span className="font-display truncate text-[11px] font-bold text-[#171614]">
                                  {setDef.shortName}
                                </span>
                                <SealBadge
                                  tone={RARITY_BADGE_TONE[art.rarity]}
                                  className="px-1 py-0 text-[8px]"
                                >
                                  {art.rarity}
                                </SealBadge>
                              </div>
                              <div className="mt-0.5 text-[9.5px] text-[#4B453C]">
                                {slotMeta.label} · +{art.level}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                {/* MVP 高光立绘 + 三维战报 */}
                {renderReportPanel()}
              </div>

              <footer className="flex shrink-0 items-center gap-2 border-t border-[#171614]/14 bg-[#EDE6D8] px-3.5 py-2.5">
                <button
                  type="button"
                  onClick={(e: MouseEvent<HTMLButtonElement>) => {
                    playTap();
                    const flyItems: FlyRewardItem[] = [];
                    if (rewardSummary.copper > 0) {
                      flyItems.push({ kind: 'copper', count: 8 });
                    }
                    if (rewardSummary.jade > 0) {
                      flyItems.push({ kind: 'jade', count: 10 });
                    }
                    if (rewardSummary.summonTicket > 0) {
                      flyItems.push({ kind: 'ticket', count: 6 });
                    }
                    if (rewardSummary.artifacts.length > 0) {
                      flyItems.push({
                        kind: 'artifact',
                        count: Math.min(8, Math.max(3, rewardSummary.artifacts.length * 3)),
                      });
                    }
                    if (flyItems.length > 0) {
                      const rect = e.currentTarget.getBoundingClientRect();
                      emitRewardFly({
                        originX: rect.left + rect.width / 2,
                        originY: rect.top + rect.height / 2,
                        items: flyItems,
                      });
                    }
                    const isBossFirstClear =
                      receipt?.kind === 'campaign' &&
                      receipt.data.isFirstClear &&
                      campaignStage !== undefined &&
                      campaignStage % 5 === 0;
                    onClose();
                    if (isBossFirstClear) {
                      useGameStore.getState().triggerFlashDeal('boss_clear');
                    }
                  }}
                  className="btn-chop-paper flex-1 py-2 text-[12px]"
                >
                  返回
                </button>
                {onNext ? (
                  <button
                    type="button"
                    onClick={() => {
                      playTap();
                      onNext();
                    }}
                    className="btn-chop-cinnabar flex-1 py-2 text-[12px]"
                  >
                    {MODE_LABELS[mode].nextLabel}
                  </button>
                ) : null}
              </footer>
            </div>
          </section>
        </div>
      ) : null}

      {/* 失败结算弹层（同步展示 MVP 与三维战报） */}
      {isDefeat ? (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center p-3"
          style={{ backgroundColor: 'rgba(23, 22, 20, 0.72)' }}
        >
          <section
            aria-label="战斗惜败结算"
            className="folio-frame folio-leaf-enter flex max-h-[90%] w-full max-w-[362px] flex-col overflow-hidden p-[5px]"
            style={{ boxShadow: '0 18px 44px rgba(23, 22, 20, 0.4)' }}
          >
            <div className="relative z-[2] flex min-h-0 flex-1 flex-col overflow-hidden rounded-[9px] border border-[#171614]/15 bg-[#FAF7F0]">
              <div className="flex shrink-0 items-center justify-between border-b border-[#171614]/14 bg-[#EDE6D8] px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="font-display flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] border border-[#171614]/80 bg-[#171614] text-[15px] font-bold tracking-[0.06em] text-[#FAF7F0]">
                    惜败
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display truncate text-[15.5px] font-bold tracking-[0.05em] text-[#171614]">
                      {title}
                    </h3>
                    <p className="tabular-nums mt-0.5 text-[10.5px] text-[#4B453C]">
                      鏖战 {Math.max(1, Math.round(snapshot?.elapsed ?? 0))} 秒 · 整备后再战
                    </p>
                  </div>
                </div>
                <IconSword className="h-5 w-5 shrink-0 text-[#4B453C]" />
              </div>

              <div className="scroll-pane flex-1 space-y-2.5 p-3">
                {/* 战报同样可在惜败查看，辅助玩家排查短板 */}
                {renderReportPanel()}

                <div className="grid grid-cols-1 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleJump('spirits')}
                    className="btn-chop-paper flex items-center justify-between px-3 py-2 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <IconSpark className="h-4 w-4 text-[#B4251B]" />
                      <div>
                        <div className="text-[11.5px] font-bold text-[#171614]">前往灵兽 · 升阶提战</div>
                        <div className="text-[9.5px] text-[#6A6256]">升级 / 突破 / 升星 / 调整阵型</div>
                      </div>
                    </div>
                    <SealBadge tone="cinnabar">推荐</SealBadge>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleJump('realm')}
                    className="btn-chop-paper flex items-center justify-between px-3 py-2 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <IconRelic className="h-4 w-4 text-[#7D5710]" />
                      <div>
                        <div className="text-[11.5px] font-bold text-[#171614]">前往秘境 · 淬炼器魂</div>
                        <div className="text-[9.5px] text-[#6A6256]">刷套装词条，激活二/四件套共鸣</div>
                      </div>
                    </div>
                    <SealBadge tone="gold">器魂</SealBadge>
                  </button>
                </div>
              </div>

              <footer className="flex shrink-0 items-center gap-2 border-t border-[#171614]/14 bg-[#EDE6D8] px-3.5 py-2.5">
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    onClose();
                    useGameStore.getState().triggerFlashDeal('defeat');
                  }}
                  className="btn-chop-paper flex-1 py-2 text-[12px]"
                >
                  返回
                </button>
                <button
                  type="button"
                  onClick={handleRetry}
                  className="btn-chop-cinnabar flex flex-1 items-center justify-center gap-1 py-2 text-[12px]"
                >
                  <IconReset className="h-3.5 w-3.5" />
                  重战一次
                </button>
              </footer>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );

  const portalTarget =
    typeof document !== 'undefined'
      ? (document.querySelector('.phone-frame') as HTMLElement | null)
      : null;

  return portalTarget ? createPortal(overlayContent, portalTarget) : overlayContent;
}

interface LootChipProps {
  icon: ReactNode;
  label: string;
  value: string;
}

function LootChip({ icon, label, value }: LootChipProps) {
  return (
    <div className="folio-well flex flex-col items-center justify-center gap-0.5 px-1.5 py-2 text-center">
      {icon}
      <span className="tabular-nums text-[11px] font-bold leading-tight text-[#171614]">
        {value}
      </span>
      <span className="text-[9.5px] text-[#6A6256]">{label}</span>
    </div>
  );
}
