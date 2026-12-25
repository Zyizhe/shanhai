import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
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
import {
  playDefeat,
  playHit,
  playTap,
  playUltCast,
  playVictory,
} from '@/utils/sfx';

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

interface FloatingTextParticle {
  xPct: number;
  yPct: number;
  vyPct: number;
  text: string;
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
  age: number;
  duration: number;
  seed: number;
}

interface ImpactSpark {
  xPct: number;
  yPct: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  age: number;
  duration: number;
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
}

interface BattleSnapshot {
  status: BattleState['status'];
  elapsed: number;
  maxDuration: number;
  allyResonanceLabel: string | null;
  enemyResonanceLabel: string | null;
  units: UnitSnapshot[];
  totalDamageByUid: Record<string, number>;
}

type SettlementReceipt =
  | { kind: 'campaign'; data: CampaignRewardReceipt }
  | { kind: 'tower'; data: TowerRewardReceipt }
  | { kind: 'realm'; data: RealmRewardReceipt }
  | null;

const MODE_LABELS: Record<BattleMode, { badge: string; nextLabel: string }> = {
  campaign: { badge: '山海征途', nextLabel: '下一关' },
  tower: { badge: '通天玄塔', nextLabel: '下一层' },
  realm: { badge: '器魂秘境', nextLabel: '再战' },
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

const CONFETTI_COLORS = [
  '#C62F24',
  '#D89C24',
  '#1C634D',
  '#FAF7F0',
  '#D53A2E',
  '#E3B04B',
];

function snapshotBattle(state: BattleState): BattleSnapshot {
  return {
    status: state.status,
    elapsed: state.elapsed,
    maxDuration: state.maxDuration,
    allyResonanceLabel: state.allyResonance?.label ?? null,
    enemyResonanceLabel: state.enemyResonance?.label ?? null,
    totalDamageByUid: { ...state.totalDamageByUid },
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
    })),
  };
}

function getStatusChips(unit: UnitSnapshot): Array<{ label: string; bg: string; fg: string }> {
  const chips: Array<{ label: string; bg: string; fg: string }> = [];
  if (unit.eggTimer > 0) {
    chips.push({ label: '卵', bg: '#C62F24', fg: '#FAF7F0' });
  }
  if (unit.undyingTimer > 0) {
    chips.push({ label: '不屈', bg: '#8D1D15', fg: '#FAF7F0' });
  }
  if (unit.freezeTimer > 0) {
    chips.push({ label: '冻', bg: '#1B4163', fg: '#FAF7F0' });
  }
  if (unit.stunTimer > 0 || unit.knockupTimer > 0) {
    chips.push({ label: '晕', bg: '#8A5C0C', fg: '#FAF7F0' });
  }
  if (unit.tauntTimer > 0) {
    chips.push({ label: '嘲', bg: '#4B453C', fg: '#FAF7F0' });
  }
  if (unit.burnStacks > 0) {
    chips.push({
      label: unit.burnStacks > 1 ? `灼${unit.burnStacks}` : '灼',
      bg: '#D53A2E',
      fg: '#FAF7F0',
    });
  }
  if (unit.poisonStacks > 0) {
    chips.push({
      label: unit.poisonStacks > 1 ? `毒${unit.poisonStacks}` : '毒',
      bg: '#1C634D',
      fg: '#FAF7F0',
    });
  }
  if (unit.shield > 0) {
    chips.push({ label: '盾', bg: '#325E7A', fg: '#FAF7F0' });
  }
  if (unit.armorBreakTimer > 0) {
    chips.push({ label: '破', bg: '#6E2B25', fg: '#FAF7F0' });
  }
  if (unit.charmStacks > 0) {
    chips.push({ label: '魅', bg: '#5B337A', fg: '#FAF7F0' });
  }
  if (unit.slowTimer > 0) {
    chips.push({ label: '缓', bg: '#284B6E', fg: '#FAF7F0' });
  }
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
  const fade = t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.2) / 0.8);

  const fx = (p.fromXPct / 100) * w;
  const fy = (p.fromYPct / 100) * h;
  const tx = (p.toXPct / 100) * w;
  const ty = (p.toYPct / 100) * h;

  ctx.save();
  ctx.globalAlpha = fade;

  switch (p.kind) {
    case 'slash': {
      // 墨锋弧斩：自攻方向目标扫过一弯刀光
      const cx = fx + (tx - fx) * Math.min(1, ease * 1.15);
      const cy = fy + (ty - fy) * Math.min(1, ease * 1.15);
      const angle = Math.atan2(ty - fy, tx - fx);
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.arc(-8, 0, 20 + ease * 10, -1.05, 1.05);
      ctx.strokeStyle = '#171614';
      ctx.lineWidth = 4.5 * (1 - t * 0.55);
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-5, 0, 18 + ease * 9, -0.92, 0.92);
      ctx.strokeStyle = '#FAF7F0';
      ctx.lineWidth = 2 * (1 - t * 0.45);
      ctx.stroke();
      break;
    }
    case 'fire': {
      // 朱炎流火：流弹弧线 + 落点炽环
      const px = fx + (tx - fx) * Math.min(1, t * 1.35);
      const arcLift = Math.sin(Math.min(1, t * 1.35) * Math.PI) * 26;
      const py = fy + (ty - fy) * Math.min(1, t * 1.35) - arcLift;
      if (t < 0.72) {
        ctx.beginPath();
        ctx.arc(px, py, 7 + (1 - t) * 4, 0, Math.PI * 2);
        ctx.fillStyle = '#C62F24';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(px, py, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = '#F5C453';
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(tx, ty, 10 + ease * 36, 0, Math.PI * 2);
      ctx.strokeStyle = t > 0.5 ? '#C62F24' : '#E28A3E';
      ctx.lineWidth = 3.2 * (1 - t * 0.7);
      ctx.stroke();
      break;
    }
    case 'water': {
      // 玄冥水波：双层扩散水纹
      for (let i = 0; i < 2; i++) {
        const subT = Math.max(0, t - i * 0.16);
        const r = 8 + subT * 48;
        ctx.beginPath();
        ctx.ellipse(tx, ty, r, r * 0.58, 0, 0, Math.PI * 2);
        ctx.strokeStyle = i === 0 ? '#1B4163' : '#4C82D8';
        ctx.lineWidth = 2.6 * (1 - subT);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      const midX = (fx + tx) / 2;
      const midY = (fy + ty) / 2 - Math.sin(t * Math.PI * 2) * 14;
      ctx.quadraticCurveTo(midX, midY, tx, ty);
      ctx.strokeStyle = 'rgba(76, 130, 216, 0.55)';
      ctx.lineWidth = 2.4 * (1 - t);
      ctx.stroke();
      break;
    }
    case 'thunder': {
      // 雷霆折电：天降苍雷折线
      const topY = Math.max(12, ty - 110);
      ctx.beginPath();
      ctx.moveTo(tx + (p.seed - 0.5) * 20, topY);
      const segs = 5;
      for (let s = 1; s < segs; s++) {
        const ratio = s / segs;
        const jx = tx + Math.sin(p.seed * 31 + s * 2.7) * 16;
        ctx.lineTo(jx, topY + (ty - topY) * ratio);
      }
      ctx.lineTo(tx, ty);
      ctx.strokeStyle = '#1B4163';
      ctx.lineWidth = 5 * (1 - t * 0.7);
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.strokeStyle = '#F6CF69';
      ctx.lineWidth = 2 * (1 - t * 0.6);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(tx, ty, 6 + ease * 32, 0, Math.PI * 2);
      ctx.strokeStyle = '#F6CF69';
      ctx.lineWidth = 2.2 * (1 - t);
      ctx.stroke();
      break;
    }
    case 'poison': {
      // 碧毒旋雾：青墨毒环与气泡
      ctx.beginPath();
      ctx.arc(tx, ty, 12 + ease * 38, t * 4, t * 4 + Math.PI * 1.45);
      ctx.strokeStyle = '#1C634D';
      ctx.lineWidth = 3.2 * (1 - t * 0.5);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + t * 3;
        const bx = tx + Math.cos(ang) * (10 + ease * 26);
        const by = ty + Math.sin(ang) * (8 + ease * 18) - t * 14;
        ctx.beginPath();
        ctx.arc(bx, by, 3.2 * (1 - t * 0.5), 0, Math.PI * 2);
        ctx.fillStyle = '#3CB885';
        ctx.fill();
      }
      break;
    }
    case 'aurora': {
      // 烛龙极光：宽幅靛青/琥珀扫带
      const bandW = 54 + ease * 58;
      const grad = ctx.createLinearGradient(tx - bandW, ty - 70, tx + bandW, ty + 70);
      grad.addColorStop(0, 'rgba(27, 65, 99, 0)');
      grad.addColorStop(0.35, 'rgba(60, 184, 133, 0.34)');
      grad.addColorStop(0.65, 'rgba(27, 65, 99, 0.42)');
      grad.addColorStop(1, 'rgba(246, 207, 105, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(tx - bandW, ty - 75, bandW * 2, 150);
      ctx.beginPath();
      ctx.arc(tx, ty, 16 + ease * 44, 0, Math.PI * 2);
      ctx.strokeStyle = '#F6CF69';
      ctx.lineWidth = 2.2 * (1 - t);
      ctx.stroke();
      break;
    }
    case 'heal': {
      // 灵泽青环：上浮玉色圆光与光粒
      ctx.beginPath();
      ctx.ellipse(tx, ty + 14 - ease * 18, 16 + ease * 26, 7 + ease * 10, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#1F7A5D';
      ctx.lineWidth = 2.4 * (1 - t * 0.6);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const px = tx + Math.sin(p.seed * 19 + i * 1.9) * 20;
        const py = ty + 16 - ease * (28 + i * 6);
        ctx.fillStyle = '#3CB885';
        ctx.beginPath();
        ctx.arc(px, py, 2.8 * (1 - t * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'shield': {
      // 金印护罩：六角/双圆结界扩散
      const r = 16 + ease * 32;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
        const x = tx + Math.cos(a) * r;
        const y = ty + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = p.color || '#C79326';
      ctx.lineWidth = 2.8 * (1 - t * 0.65);
      ctx.stroke();
      ctx.fillStyle = 'rgba(212, 168, 83, 0.16)';
      ctx.fill();
      break;
    }
    case 'freeze': {
      // 玄冰六芒霜华
      const r = 14 + ease * 36;
      ctx.strokeStyle = '#1B4163';
      ctx.lineWidth = 2.2 * (1 - t * 0.55);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.2;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx + Math.cos(a) * r, ty + Math.sin(a) * r);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(tx, ty, r * 0.55, 0, Math.PI * 2);
      ctx.strokeStyle = '#9BC1E2';
      ctx.lineWidth = 2 * (1 - t * 0.45);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

function drawFloatingText(
  ctx: CanvasRenderingContext2D,
  ft: FloatingTextParticle,
  w: number,
  h: number,
): void {
  const t = Math.min(1, ft.age / ft.duration);
  const pop =
    ft.tone === 'crit'
      ? t < 0.16
        ? 0.72 + (t / 0.16) * 0.5
        : t < 0.3
          ? 1.22 - ((t - 0.16) / 0.14) * 0.22
          : 1
      : t < 0.14
        ? 0.85 + (t / 0.14) * 0.2
        : 1;
  const alpha = t < 0.62 ? 1 : Math.max(0, 1 - (t - 0.62) / 0.38);

  const px = (ft.xPct / 100) * w;
  const py = (ft.yPct / 100) * h;

  let color = '#171614';
  let fontSize = 12;
  let fontWeight = '700';

  switch (ft.tone) {
    case 'crit':
      color = '#C62F24';
      fontSize = 16.5;
      fontWeight = '900';
      break;
    case 'counter':
      color = '#1C634D';
      fontSize = 13.5;
      fontWeight = '800';
      break;
    case 'heal':
      color = '#1F7A5D';
      fontSize = 12.5;
      fontWeight = '800';
      break;
    case 'shield':
      color = '#24587A';
      fontSize = 11.5;
      fontWeight = '700';
      break;
    case 'dodge':
      color = '#6A6256';
      fontSize = 12;
      fontWeight = '700';
      break;
    case 'status':
      color = '#8A5C0C';
      fontSize = 11.5;
      fontWeight = '700';
      break;
    case 'kill':
      color = '#9F2219';
      fontSize = 13;
      fontWeight = '800';
      break;
    case 'revive':
      color = '#1C634D';
      fontSize = 13;
      fontWeight = '800';
      break;
    default:
      color = '#171614';
      fontSize = 12;
      fontWeight = '700';
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(px, py);
  ctx.scale(pop, pop);
  ctx.font = `${fontWeight} ${fontSize}px "Songti SC", "PingFang SC", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(250, 247, 240, 0.94)';
  ctx.lineWidth = ft.tone === 'crit' ? 4 : 3.2;
  ctx.strokeText(ft.text, 0, 0);
  ctx.fillStyle = color;
  ctx.fillText(ft.text, 0, 0);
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

  const battleKey = useMemo(() => {
    const enemySig = enemies
      .map((e) => `${e.slot}:${e.spiritId}:${e.level}:${e.powerScale ?? 1}:${e.isBoss ? 1 : 0}`)
      .join('|');
    return `${mode}#${campaignStage ?? ''}#${towerFloor ?? ''}#${realmTier ?? ''}#${realmFocusSetId ?? ''}#${title}#${enemySig}`;
  }, [campaignStage, enemies, mode, realmFocusSetId, realmTier, title, towerFloor]);

  const [retryNonce, setRetryNonce] = useState(0);
  const [snapshot, setSnapshot] = useState<BattleSnapshot | null>(null);
  const [ultBanner, setUltBanner] = useState<UltBannerState | null>(null);
  const [shakeActive, setShakeActive] = useState(false);
  const [receipt, setReceipt] = useState<SettlementReceipt>(null);
  const [noAlliesError, setNoAlliesError] = useState(false);

  const stateRef = useRef<BattleState | null>(null);
  const settledRef = useRef(false);
  const lastSeenEventIdRef = useRef(0);
  const lastHitSfxAtRef = useRef(0);
  const lastUltSfxAtRef = useRef(0);
  const lastSnapAtRef = useRef(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const arenaRef = useRef<HTMLDivElement | null>(null);
  const unitElRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const floatingTextsRef = useRef<FloatingTextParticle[]>([]);
  const vfxListRef = useRef<VfxParticle[]>([]);
  const sparksRef = useRef<ImpactSpark[]>([]);

  const ultTimerRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);
  const shakeRafRef = useRef<number | null>(null);

  const battleSpeedRef = useRef(battleSpeed);
  const autoUltRef = useRef(autoUlt);
  const battleConfigRef = useRef({ enemies, mode, title });
  useEffect(() => {
    battleSpeedRef.current = battleSpeed;
  }, [battleSpeed]);
  useEffect(() => {
    autoUltRef.current = autoUlt;
  }, [autoUlt]);
  useEffect(() => {
    battleConfigRef.current = { enemies, mode, title };
  }, [enemies, mode, title]);

  // 记录最新的结算回调，避免 battle 初始化 effect 因引用变动重开战局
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

  const triggerShake = useCallback(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    setShakeActive(false);
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
    if (shakeRafRef.current !== null) {
      window.cancelAnimationFrame(shakeRafRef.current);
    }
    shakeRafRef.current = window.requestAnimationFrame(() => {
      shakeRafRef.current = null;
      setShakeActive(true);
      shakeTimerRef.current = window.setTimeout(() => {
        setShakeActive(false);
        shakeTimerRef.current = null;
      }, 290);
    });
  }, []);

  const settleBattleOnce = useCallback((state: BattleState) => {
    if (settledRef.current) return;
    if (state.status === 'running') return;
    settledRef.current = true;

    if (state.status === 'victory') {
      playVictory();
      const h = settleHandlersRef.current;
      if (h.mode === 'campaign' && h.campaignStage !== undefined) {
        setReceipt({
          kind: 'campaign',
          data: h.completeCampaignVictory(h.campaignStage),
        });
      } else if (h.mode === 'tower' && h.towerFloor !== undefined) {
        setReceipt({
          kind: 'tower',
          data: h.completeTowerVictory(h.towerFloor),
        });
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

  const ingestEvents = useCallback(
    (state: BattleState) => {
      const now = performance.now();
      let spawnedAnyImportant = false;

      for (const ev of state.events) {
        if (ev.id <= lastSeenEventIdRef.current) continue;
        lastSeenEventIdRef.current = ev.id;

        if (ev.type === 'vfx') {
          vfxListRef.current.push({
            kind: ev.kind,
            fromXPct: ev.fromX,
            fromYPct: ev.fromY,
            toXPct: ev.toX,
            toYPct: ev.toY,
            color: ev.color,
            age: 0,
            duration: ev.kind === 'aurora' ? 0.56 : 0.42,
            seed: ((ev.id * 37) % 100) / 100,
          });
        } else if (ev.type === 'floating_text') {
          floatingTextsRef.current.push({
            xPct: ev.x,
            yPct: ev.y,
            vyPct: ev.tone === 'crit' ? -15 : -11,
            text: ev.text,
            tone: ev.tone,
            age: 0,
            duration: ev.tone === 'crit' ? 1.0 : 0.82,
          });
          if (ev.tone === 'dmg' || ev.tone === 'crit' || ev.tone === 'counter') {
            const isCrit = ev.tone === 'crit';
            if (now - lastHitSfxAtRef.current > (isCrit ? 65 : 100)) {
              lastHitSfxAtRef.current = now;
              playHit(isCrit);
            }
            const sparkCount = isCrit ? 6 : 3;
            for (let i = 0; i < sparkCount; i++) {
              const ang = (Math.PI * 2 * i) / sparkCount + ((ev.id + i) % 5) * 0.28;
              sparksRef.current.push({
                xPct: ev.x,
                yPct: ev.y + 4,
                vx: Math.cos(ang) * (isCrit ? 22 : 14),
                vy: Math.sin(ang) * (isCrit ? 18 : 11),
                color: isCrit ? '#C62F24' : ev.tone === 'counter' ? '#1C634D' : '#171614',
                size: isCrit ? 2.6 : 1.8,
                age: 0,
                duration: 0.34,
              });
            }
          }
        } else if (ev.type === 'ult_banner') {
          spawnedAnyImportant = true;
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
          }, 1100);
          triggerShake();
          if (now - lastUltSfxAtRef.current > 180) {
            lastUltSfxAtRef.current = now;
            playUltCast();
          }
        } else if (ev.type === 'kill' || ev.type === 'revive') {
          spawnedAnyImportant = true;
          floatingTextsRef.current.push({
            xPct: ev.x,
            yPct: ev.y - 6,
            vyPct: -10,
            text: ev.text,
            tone: ev.type,
            age: 0,
            duration: 1.15,
          });
        }
      }

      if (floatingTextsRef.current.length > 48) {
        floatingTextsRef.current.splice(0, floatingTextsRef.current.length - 48);
      }
      if (vfxListRef.current.length > 26) {
        vfxListRef.current.splice(0, vfxListRef.current.length - 26);
      }
      if (sparksRef.current.length > 40) {
        sparksRef.current.splice(0, sparksRef.current.length - 40);
      }

      return spawnedAnyImportant;
    },
    [triggerShake],
  );

  // 初始化战局并启动 60fps RAF 引擎 + 画布循环（仅在 battleKey / retryNonce 变化时重开）
  useEffect(() => {
    const { enemies: initEnemies, mode: initMode, title: initTitle } = battleConfigRef.current;
    const latestSave = useGameStore.getState().save;
    const { units: allies, resonance: allyResonance } = buildAllyBattleUnits(latestSave);
    const { units: foeUnits, resonance: enemyResonance } = buildEnemyBattleUnits(initEnemies);

    settledRef.current = false;
    lastSeenEventIdRef.current = 0;
    floatingTextsRef.current = [];
    vfxListRef.current = [];
    sparksRef.current = [];
    setReceipt(null);
    setUltBanner(null);
    setShakeActive(false);

    if (allies.length === 0) {
      setNoAlliesError(true);
      setSnapshot(null);
      stateRef.current = null;
      return;
    }
    setNoAlliesError(false);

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
        if (prefersReducedMotion || !u.alive) {
          el.style.transform = 'translate3d(-50%, -50%, 0)';
          continue;
        }
        let dx = 0;
        let dy = 0;
        if (u.lungeTimer > 0) {
          const p = Math.min(1, u.lungeTimer / 0.28);
          const thrust = Math.sin(p * Math.PI) * 18;
          dx += u.side === 'ally' ? thrust : -thrust;
        }
        if (u.hitFlashTimer > 0) {
          const recoil = Math.sin(u.hitFlashTimer * 65) * 4.5;
          dx += u.side === 'ally' ? -Math.abs(recoil) * 0.6 + recoil : Math.abs(recoil) * 0.6 + recoil;
        }
        if (u.knockupTimer > 0) {
          dy -= 7;
        }
        el.style.transform = `translate3d(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px), 0)`;
      }
    };

    const loop = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;

      const cur = stateRef.current;
      if (cur) {
        if (cur.status === 'running') {
          stepBattle(cur, rawDt * battleSpeedRef.current, {
            autoUlt: autoUltRef.current,
          });
          const important = ingestEvents(cur);
          applyUnitTransforms(cur.units);

          if (cur.status !== 'running') {
            for (const u of cur.units) {
              const el = unitElRefs.current[u.uid];
              if (el) el.style.transform = 'translate3d(-50%, -50%, 0)';
            }
            settleBattleOnce(cur);
            setSnapshot(snapshotBattle(cur));
            lastSnapAtRef.current = now;
          } else if (important || now - lastSnapAtRef.current >= 50) {
            setSnapshot(snapshotBattle(cur));
            lastSnapAtRef.current = now;
          }
        }
      }

      // 60fps Canvas 特效与描边飘字渲染
      const sized = syncCanvasSize();
      if (sized) {
        const ctx = sized.canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(sized.dpr, 0, 0, sized.dpr, 0, 0);
          ctx.clearRect(0, 0, sized.width, sized.height);

          // 技能光效
          const vfxArr = vfxListRef.current;
          for (let i = vfxArr.length - 1; i >= 0; i--) {
            const p = vfxArr[i];
            p.age += rawDt;
            if (p.age >= p.duration) {
              vfxArr.splice(i, 1);
            } else {
              drawVfxParticle(ctx, p, sized.width, sized.height);
            }
          }

          // 打击墨星火花
          const sparks = sparksRef.current;
          for (let i = sparks.length - 1; i >= 0; i--) {
            const sp = sparks[i];
            sp.age += rawDt;
            if (sp.age >= sp.duration) {
              sparks.splice(i, 1);
            } else {
              sp.xPct += sp.vx * rawDt;
              sp.yPct += sp.vy * rawDt;
              const fade = 1 - sp.age / sp.duration;
              ctx.save();
              ctx.globalAlpha = fade;
              ctx.fillStyle = sp.color;
              ctx.beginPath();
              ctx.arc(
                (sp.xPct / 100) * sized.width,
                (sp.yPct / 100) * sized.height,
                sp.size * fade,
                0,
                Math.PI * 2,
              );
              ctx.fill();
              ctx.restore();
            }
          }

          // 描边飘字
          const texts = floatingTextsRef.current;
          for (let i = texts.length - 1; i >= 0; i--) {
            const ft = texts[i];
            ft.age += rawDt;
            ft.yPct += ft.vyPct * rawDt;
            ft.vyPct *= Math.pow(0.28, rawDt);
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
    fastForwardBattle(cur);
    const latestId = cur.events.length > 0 ? cur.events[cur.events.length - 1].id : lastSeenEventIdRef.current;
    lastSeenEventIdRef.current = Math.max(lastSeenEventIdRef.current, latestId);
    floatingTextsRef.current = [];
    vfxListRef.current = [];
    sparksRef.current = [];
    setUltBanner(null);
    settleBattleOnce(cur);
    setSnapshot(snapshotBattle(cur));
  };

  const handleManualUlt = (unitUid: string) => {
    const cur = stateRef.current;
    if (!cur || cur.status !== 'running') return;
    const triggered = triggerManualUlt(cur, unitUid);
    if (triggered) {
      ingestEvents(cur);
      if (cur.status !== 'running') {
        settleBattleOnce(cur);
      }
      setSnapshot(snapshotBattle(cur));
    }
  };

  const handleRetry = () => {
    playTap();
    setRetryNonce((n) => n + 1);
  };

  const handleJump = (tab: 'spirits' | 'realm') => {
    playTap();
    setTab(tab);
    onClose();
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

  const mvpInfo = useMemo(() => {
    if (!snapshot) return null;
    const allyList = snapshot.units.filter((u) => u.side === 'ally');
    if (allyList.length === 0) return null;
    let best = allyList[0];
    let bestDmg = snapshot.totalDamageByUid[best.uid] ?? 0;
    let teamDmg = 0;
    for (const u of allyList) {
      const d = snapshot.totalDamageByUid[u.uid] ?? 0;
      teamDmg += d;
      if (d > bestDmg) {
        best = u;
        bestDmg = d;
      }
    }
    const share = teamDmg > 0 ? Math.round((bestDmg / teamDmg) * 100) : 0;
    const def = SPIRIT_MAP[best.spiritId];
    return def ? { unit: best, def, damage: bestDmg, share } : null;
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

  // 结算战利品归整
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

  const isVictory = snapshot?.status === 'victory';
  const isDefeat = snapshot?.status === 'defeat';

  const overlayContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`战斗剧场：${title}`}
      className="absolute inset-0 z-50 flex flex-col overflow-hidden bg-[#171614]"
    >
      {/* 顶栏控制区（松烟黑底 + 朱砂底线） */}
      <header className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-[#C62F24] bg-[#171614] px-2.5 pt-[calc(8px+var(--sat))] pb-2 text-[#FAF7F0]">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="shrink-0 rounded-[5px] bg-[#C62F24] px-1.5 py-[1px] text-[9px] font-bold tracking-[0.04em] text-[#FAF7F0]">
              {MODE_LABELS[mode].badge}
            </span>
            <h2 className="font-display truncate text-[13px] font-bold leading-tight tracking-[0.04em] text-[#FAF7F0]">
              {title}
            </h2>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[10px] leading-none">
            <span
              className={`tabular-nums inline-flex items-center gap-1 rounded-[5px] border px-1.5 py-[1.5px] font-semibold ${
                secondsLeft <= 15
                  ? 'border-[#C62F24]/80 bg-[#C62F24]/25 text-[#F5D3CD]'
                  : 'border-[#FAF7F0]/20 bg-[#26231E] text-[#EDE6D8]'
              }`}
            >
              <IconClock className="h-2.5 w-2.5" />
              {formatCountdown(secondsLeft)}
            </span>
            {subtitle ? (
              <span className="truncate text-[#C8BEAC]">{subtitle}</span>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {/* 倍速切换 1x / 2x / 4x */}
          <div
            role="group"
            aria-label="战斗倍速"
            className="flex items-center rounded-[8px] border border-[#FAF7F0]/20 bg-[#24211C] p-[2px]"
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
                  className={`tabular-nums relative rounded-[6px] px-1.5 py-[3px] text-[10px] font-bold leading-none transition-colors ${
                    active
                      ? 'bg-[#C62F24] text-[#FAF7F0]'
                      : locked
                        ? 'text-[#8C8375]'
                        : 'text-[#D8CEBC] hover:bg-[#FAF7F0]/10'
                  }`}
                >
                  {sp}x
                  {locked ? (
                    <span
                      aria-hidden="true"
                      className="ml-[1px] text-[8px] text-[#D4A853]"
                    >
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
            className={`h-[26px] rounded-[8px] border px-2 text-[10px] font-bold leading-none whitespace-nowrap transition-colors ${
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
            className={`h-[26px] rounded-[8px] border px-2 text-[10px] font-bold leading-none whitespace-nowrap transition-colors ${
              canSkip
                ? 'border-[#D4A853]/65 bg-[#3A301F] text-[#F4D993]'
                : 'border-[#FAF7F0]/18 bg-[#24211C] text-[#9A9081]'
            }`}
          >
            跳过
          </button>

          {/* 退出 */}
          <button
            type="button"
            onClick={() => {
              playTap();
              onClose();
            }}
            aria-label="退出战斗"
            className="flex h-[26px] w-[26px] items-center justify-center rounded-[8px] border border-[#FAF7F0]/22 bg-[#26231E] text-[#FAF7F0] hover:bg-[#3A352E]"
          >
            <IconClose className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* 阵营共鸣与总血量态势条 */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#171614]/14 bg-[#F5F1E8] px-2.5 py-1.5 text-[10px]">
        <div className="flex min-w-0 items-center gap-1">
          <span className="tabular-nums font-bold text-[#1C634D]">
            我方 {allyAliveCount}/{allies.length || 5}
          </span>
          {snapshot?.allyResonanceLabel ? (
            <SealBadge tone="jade" className="px-1 py-[0.5px] text-[8.5px]">
              {snapshot.allyResonanceLabel}
            </SealBadge>
          ) : null}
        </div>

        {/* 双方总血量对比条 */}
        <div className="flex h-[7px] w-[108px] shrink-0 overflow-hidden rounded-full border border-[#171614]/18 bg-[#E4DDD0]">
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

      {/* 主战场：宣纸青绿山河底 + 10 尊单位卡 + 60fps Canvas 特效飘字 */}
      <main
        ref={arenaRef}
        className={`relative min-h-0 flex-1 overflow-hidden bg-[#F2ECE0] ${
          shakeActive ? 'screen-shake-sm' : ''
        }`}
      >
        {/* 青绿山河水墨底（纯矢量渐变） */}
        <svg
          viewBox="0 0 400 520"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <defs>
            <linearGradient id="shArenaSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#E4ECE6" />
              <stop offset="46%" stopColor="#EFEADF" />
              <stop offset="100%" stopColor="#E6DCCB" />
            </linearGradient>
            <linearGradient id="shArenaFar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6F8C88" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#C8D6CF" stopOpacity="0.12" />
            </linearGradient>
            <linearGradient id="shArenaMid" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3B6257" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#D7DFD5" stopOpacity="0.06" />
            </linearGradient>
            <radialGradient id="shArenaSun" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#C62F24" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#C62F24" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect x="0" y="0" width="400" height="520" fill="url(#shArenaSky)" />
          <circle cx="200" cy="112" r="56" fill="url(#shArenaSun)" />
          <circle cx="200" cy="112" r="24" fill="#C62F24" fillOpacity="0.14" />
          {/* 远山青岚 */}
          <path
            d="M-10 198 C34 152, 74 128, 118 148 C156 164, 184 114, 224 128 C264 142, 304 108, 348 134 C376 150, 392 162, 412 172 L412 310 L-10 310 Z"
            fill="url(#shArenaFar)"
          />
          {/* 中景翠岭 */}
          <path
            d="M-10 250 C48 214, 96 198, 148 220 C196 240, 232 186, 290 212 C336 232, 372 204, 412 222 L412 360 L-10 360 Z"
            fill="url(#shArenaMid)"
          />
          <path
            d="M-10 250 C48 214, 96 198, 148 220 C196 240, 232 186, 290 212 C336 232, 372 204, 412 222"
            fill="none"
            stroke="#2B4B42"
            strokeWidth="1.2"
            strokeOpacity="0.22"
          />
          {/* 对弈山河罗盘演武阵纹 */}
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
          {/* 中央楚河界线 */}
          <line
            x1="200"
            y1="26"
            x2="200"
            y2="494"
            stroke="#C62F24"
            strokeWidth="1"
            strokeDasharray="4 6"
            strokeOpacity="0.22"
          />
          {/* 我方阵地淡青印 / 敌方阵地淡朱印 */}
          <ellipse cx="96" cy="272" rx="76" ry="158" fill="#1C634D" fillOpacity="0.05" />
          <ellipse cx="304" cy="272" rx="76" ry="158" fill="#C62F24" fillOpacity="0.05" />
        </svg>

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

        {/* 10 尊实时动态单位卡 */}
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
                }}
                className={`pointer-events-none absolute w-[62px] select-none transition-opacity duration-200 ${
                  unit.alive ? 'opacity-100' : 'opacity-35 grayscale'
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
                      ? 'border-[#C62F24] bg-[#FDECE9]'
                      : isReadyUlt
                        ? 'border-[#C62F24] rail-cursor-pulse'
                        : unit.isBoss
                          ? 'border-[1.5px] border-[#8A5C0C]'
                          : isAlly
                            ? 'border-[#1C634D]/45'
                            : 'border-[#C62F24]/45'
                  }`}
                  style={{
                    boxShadow: unit.isBoss
                      ? '0 4px 14px rgba(198, 47, 36, 0.24)'
                      : '0 3px 10px rgba(34, 27, 19, 0.12)',
                  }}
                >
                  {/* 微型立绘 / glyph 方印 */}
                  <div className="relative">
                    <UnitMiniPortrait
                      portraitPath={unit.portraitPath}
                      glyph={unit.glyph}
                      name={unit.name}
                      faction={unit.faction}
                      className="h-[46px] w-full rounded-[8px]"
                      glyphClassName="text-[20px]"
                    />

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

        {/* 60fps HTML5 Canvas 技能特效与描边飘字层 */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 h-full w-full"
        />

        {/* 大招特写横幅（松烟朱砂实底） */}
        {ultBanner ? (
          <div
            key={ultBanner.id}
            className="pointer-events-none absolute inset-x-0 top-[44%] z-30 -translate-y-1/2"
          >
            <div
              className="folio-leaf-enter flex items-center justify-center gap-2.5 border-y-2 border-[#C62F24] bg-[#171614]/94 px-4 py-2.5 text-[#FAF7F0]"
              style={{ boxShadow: '0 10px 26px rgba(23, 22, 20, 0.36)' }}
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[9px] border border-[#D4A853]/75 bg-[#2A2621]">
                {SPIRIT_MAP[ultBanner.spiritId] ? (
                  <UnitMiniPortrait
                    portraitPath={SPIRIT_MAP[ultBanner.spiritId].portraitPath}
                    glyph={SPIRIT_MAP[ultBanner.spiritId].glyph}
                    name={ultBanner.unitName}
                    faction={ultBanner.faction}
                    className="h-full w-full"
                    glyphClassName="text-[19px]"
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
                <div className="font-display mt-0.5 truncate text-[16px] font-bold tracking-[0.06em] text-[#FAF7F0]">
                  <span className="text-[#F4D993]">{ultBanner.unitName}</span>
                  <span className="mx-1.5 text-[#C62F24]">·</span>
                  <span>{ultBanner.skillName}</span>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </main>

      {/* 底部 5 枚己方手动大招头像框 */}
      <footer className="shrink-0 border-t border-[#C62F24]/55 bg-[#1B1815] px-2.5 pt-2 pb-[calc(10px+var(--sab))]">
        <div className="grid grid-cols-5 gap-1.5">
          {[0, 1, 2, 3, 4].map((slot) => {
            const unit = allyBySlot.get(slot);
            if (!unit) {
              return (
                <div
                  key={`empty-${slot}`}
                  className="flex h-[74px] items-center justify-center rounded-[10px] border border-dashed border-[#FAF7F0]/18 bg-[#24211C]/70 text-[9.5px] font-medium text-[#8C8375]"
                >
                  空位
                </div>
              );
            }
            const hpPct = Math.max(0, Math.min(100, (unit.hp / unit.maxHp) * 100));
            const energyPct = Math.max(0, Math.min(100, Math.floor(unit.energy)));
            const cc = isUnitControlled(unit);
            const ready = unit.alive && unit.eggTimer <= 0 && energyPct >= 100 && !cc && !isVictory && !isDefeat;

            return (
              <button
                key={unit.uid}
                type="button"
                disabled={!ready}
                onClick={() => handleManualUlt(unit.uid)}
                aria-label={`${unit.name} 大招 ${ready ? '可释放' : `${energyPct}%`}`}
                className={`relative flex h-[74px] flex-col overflow-hidden rounded-[10px] border p-[2.5px] text-left transition-transform duration-150 ${
                  ready
                    ? '-translate-y-1 border-[#C62F24] bg-[#2D1B18] rail-cursor-pulse cursor-pointer active:translate-y-0 active:scale-[0.97]'
                    : unit.alive
                      ? 'border-[#FAF7F0]/22 bg-[#26231E] cursor-default'
                      : 'border-[#FAF7F0]/12 bg-[#1F1C18] opacity-42 grayscale cursor-default'
                }`}
              >
                <div className="relative min-h-0 flex-1 overflow-hidden rounded-[7px]">
                  <UnitMiniPortrait
                    portraitPath={unit.portraitPath}
                    glyph={unit.glyph}
                    name={unit.name}
                    faction={unit.faction}
                    className="h-full w-full"
                    glyphClassName="text-[18px]"
                  />
                  {ready ? (
                    <span className="absolute top-[2px] right-[2px] rounded-[4px] bg-[#C62F24] px-1 py-[0.5px] text-[8px] font-bold leading-none text-[#FAF7F0]">
                      绝
                    </span>
                  ) : cc && unit.alive ? (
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
                        backgroundColor: ready ? '#C62F24' : '#D8A336',
                      }}
                    />
                  </div>
                  <span
                    className={`tabular-nums shrink-0 text-[8px] font-bold leading-none ${
                      ready ? 'text-[#F5B7AF]' : 'text-[#D8CEBC]'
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

      {/* 胜利结算弹层 */}
      {isVictory ? (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center overflow-hidden p-3.5"
          style={{ backgroundColor: 'rgba(23, 22, 20, 0.72)' }}
        >
          {/* 20 枚纸片撒花 */}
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
            className="folio-frame folio-leaf-enter relative z-10 flex max-h-[88%] w-full max-w-[360px] flex-col overflow-hidden p-[5px]"
            style={{ boxShadow: '0 18px 46px rgba(23, 22, 20, 0.42)' }}
          >
            <div className="relative z-[2] flex min-h-0 flex-1 flex-col overflow-hidden rounded-[9px] border border-[#171614]/15 bg-[#FAF7F0]">
              {/* 顶部朱印大捷横头 */}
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
                      <h3 className="font-display truncate text-[16px] font-bold tracking-[0.05em] text-[#171614]">
                        {title}
                      </h3>
                      {rewardSummary.tag ? (
                        <SealBadge tone="cinnabar">{rewardSummary.tag}</SealBadge>
                      ) : null}
                    </div>
                    <p className="tabular-nums mt-0.5 text-[11px] text-[#4B453C]">
                      用时 {Math.max(1, Math.round(snapshot?.elapsed ?? 0))} 秒 · 凯旋收兵
                    </p>
                  </div>
                </div>
                <IconCrown className="h-5 w-5 shrink-0 text-[#8A5C0C]" />
              </div>

              <div className="scroll-pane flex-1 space-y-3 p-3.5">
                {/* 战功 MVP 展示（复用 SpiritCardThumb） */}
                {mvpInfo ? (
                  <div className="folio-well flex items-center gap-3 p-2.5">
                    <div className="w-[62px] shrink-0">
                      <SpiritCardThumb
                        spirit={mvpInfo.def}
                        owned
                        size="sm"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <SealBadge tone="gold">头功 MVP</SealBadge>
                        <span className="font-display truncate text-[13px] font-bold text-[#171614]">
                          {mvpInfo.unit.name}
                        </span>
                      </div>
                      <p className="tabular-nums mt-1 text-[11px] font-semibold text-[#171614]">
                        总输出 {formatNumber(mvpInfo.damage)}
                      </p>
                      <div className="mt-1.5 h-[5px] w-full overflow-hidden rounded-full bg-[#171614]/14">
                        <div
                          className="h-full rounded-full bg-[#C62F24]"
                          style={{ width: `${Math.max(8, mvpInfo.share)}%` }}
                        />
                      </div>
                      <p className="tabular-nums mt-0.5 text-[9.5px] text-[#6A6256]">
                        占全队输出 {mvpInfo.share}%
                      </p>
                    </div>
                  </div>
                ) : null}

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
                          <div
                            key={art.id}
                            className="folio-box flex items-center gap-2 p-2"
                          >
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
              </div>

              {/* 底部按钮 */}
              <footer className="flex shrink-0 items-center gap-2 border-t border-[#171614]/14 bg-[#EDE6D8] px-3.5 py-2.5">
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    onClose();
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

      {/* 失败结算弹层 */}
      {isDefeat ? (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center p-3.5"
          style={{ backgroundColor: 'rgba(23, 22, 20, 0.72)' }}
        >
          <section
            aria-label="战斗惜败结算"
            className="folio-frame folio-leaf-enter flex w-full max-w-[348px] flex-col overflow-hidden p-[5px]"
            style={{ boxShadow: '0 18px 44px rgba(23, 22, 20, 0.4)' }}
          >
            <div className="relative z-[2] flex flex-col overflow-hidden rounded-[9px] border border-[#171614]/15 bg-[#FAF7F0]">
              <div className="flex items-center justify-between border-b border-[#171614]/14 bg-[#EDE6D8] px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="font-display flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] border border-[#171614]/80 bg-[#171614] text-[15px] font-bold tracking-[0.06em] text-[#FAF7F0]">
                    惜败
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display truncate text-[16px] font-bold tracking-[0.05em] text-[#171614]">
                      {title}
                    </h3>
                    <p className="tabular-nums mt-0.5 text-[11px] text-[#4B453C]">
                      鏖战 {Math.max(1, Math.round(snapshot?.elapsed ?? 0))} 秒 · 整备后再战
                    </p>
                  </div>
                </div>
                <IconSword className="h-5 w-5 shrink-0 text-[#4B453C]" />
              </div>

              <div className="space-y-2.5 p-3.5">
                <p className="text-[11.5px] leading-relaxed text-[#4B453C]">
                  敌势暂强，可先强化主力神兽等级突破，或前往器魂秘境换上高阶套装后再行破阵。
                </p>

                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => handleJump('spirits')}
                    className="btn-chop-paper flex items-center justify-between px-3 py-2.5 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <IconSpark className="h-4 w-4 text-[#B4251B]" />
                      <div>
                        <div className="text-[12px] font-bold text-[#171614]">前往灵兽 · 升阶提战</div>
                        <div className="text-[10px] text-[#6A6256]">升级 / 突破 / 升星 / 调整阵型</div>
                      </div>
                    </div>
                    <SealBadge tone="cinnabar">推荐</SealBadge>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleJump('realm')}
                    className="btn-chop-paper flex items-center justify-between px-3 py-2.5 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <IconRelic className="h-4 w-4 text-[#7D5710]" />
                      <div>
                        <div className="text-[12px] font-bold text-[#171614]">前往秘境 · 淬炼器魂</div>
                        <div className="text-[10px] text-[#6A6256]">刷套装词条，激活二/四件套共鸣</div>
                      </div>
                    </div>
                    <SealBadge tone="gold">器魂</SealBadge>
                  </button>
                </div>
              </div>

              <footer className="flex items-center gap-2 border-t border-[#171614]/14 bg-[#EDE6D8] px-3.5 py-2.5">
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    onClose();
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
      <span className="tabular-nums text-[11.5px] font-bold leading-tight text-[#171614]">
        {value}
      </span>
      <span className="text-[9.5px] text-[#6A6256]">{label}</span>
    </div>
  );
}
