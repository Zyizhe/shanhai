import { calcActiveBonds, type BondDef, type BondStatBonus } from '@/data/bonds';
import { FACTIONS } from '@/data/factions';
import { SPIRIT_MAP } from '@/data/spirits';
import {
  aggregateArtifactBonuses,
  calcDamage,
  calcFactionResonance,
  calcSpiritStats,
  getFactionMultiplier,
} from '@/engine/formulas';
import type {
  ArtifactSetId,
  EnemyTemplate,
  Faction,
  Rarity,
  ResonanceTier,
  SaveData,
  SpiritRole,
} from '@/types/game';

export type BattleMode = 'campaign' | 'tower' | 'realm';

export type VfxKind =
  | 'slash'
  | 'fire'
  | 'water'
  | 'thunder'
  | 'poison'
  | 'aurora'
  | 'heal'
  | 'shield'
  | 'freeze';

export interface BattleUnit {
  uid: string;
  side: 'ally' | 'enemy';
  slot: number; // 0,1 = 前排; 2,3,4 = 后排
  spiritId: string;
  name: string;
  glyph: string;
  portraitPath: string;
  faction: Faction;
  rarity: Rarity;
  role: SpiritRole;
  level: number;
  isBoss: boolean;
  homeX: number; // 归一化坐标 0..100
  homeY: number;
  x: number;
  y: number;
  maxHp: number;
  hp: number;
  shield: number;
  atk: number;
  def: number;
  spd: number;
  critRate: number;
  critDmg: number;
  lifesteal: number;
  energy: number; // 0..100
  alive: boolean;
  activeSets: ArtifactSetId[];
  attackCooldown: number;
  passiveTimer: number;
  // 状态字段
  burnStacks: number;
  burnTimer: number;
  burnOwnerAtk: number;
  poisonStacks: number;
  poisonTimer: number;
  charmStacks: number;
  charmTimer: number;
  freezeTimer: number;
  stunTimer: number;
  knockupTimer: number;
  slowTimer: number;
  tauntTimer: number;
  tauntSourceUid: string | null;
  armorBreakTimer: number;
  critUpTimer: number;
  speedUpTimer: number;
  atkBuffTimer: number;
  undyingTimer: number;
  undyingUsed: boolean;
  eggTimer: number;
  reviveUsed: boolean;
  dodgeBonus: number;
  dodgeTimer: number;
  atkSpeedStacks: number;
  reflectTimer: number;
  reflectRatio: number;
  antiHealTimer: number;
  critAbsorbLeft: number;
  debuffImmuneCooldown: number;
  lungeTimer: number;
  hitFlashTimer: number;
  knockbackTimer: number;
  deathTimer: number;
  kunForm: boolean;
}

export type BattleEvent =
  | {
      id: number;
      type: 'floating_text';
      x: number;
      y: number;
      text: string;
      tone: 'dmg' | 'crit' | 'counter' | 'heal' | 'shield' | 'dodge' | 'status';
      targetUid?: string;
    }
  | {
      id: number;
      type: 'vfx';
      kind: VfxKind;
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
      color: string;
      attackerUid?: string;
      spiritId?: string;
      faction?: Faction;
      isCrit?: boolean;
      isUlt?: boolean;
    }
  | {
      id: number;
      type: 'ult_banner';
      unitUid: string;
      side: 'ally' | 'enemy';
      spiritId: string;
      unitName: string;
      skillName: string;
      faction: Faction;
      rarity: Rarity;
    }
  | {
      id: number;
      type: 'kill' | 'revive';
      unitUid: string;
      side: 'ally' | 'enemy';
      x: number;
      y: number;
      text: string;
    }
  | {
      id: number;
      type: 'bond_activate';
      side: 'ally' | 'enemy';
      bondIds: string[];
      bondNames: string[];
    }
  | {
      id: number;
      type: 'bond_combo';
      side: 'ally' | 'enemy';
      bondId: string;
      bondName: string;
      fromUid: string;
      toUid: string;
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
      color: string;
      desc: string;
    };

export interface BattleState {
  mode: BattleMode;
  title: string;
  elapsed: number;
  maxDuration: number;
  status: 'running' | 'victory' | 'defeat';
  units: BattleUnit[];
  events: BattleEvent[];
  nextEventId: number;
  allyResonance: ResonanceTier | null;
  enemyResonance: ResonanceTier | null;
  activeAllyBonds: BondDef[];
  activeEnemyBonds: BondDef[];
  totalDamageByUid: Record<string, number>;
  totalHealingByUid: Record<string, number>;
  totalTakenByUid: Record<string, number>;
  dotTickAccum: number;
  rngSeed: number;
}

// 归一化站位（左侧我方 0,1 前排 / 2,3,4 后排；右侧敌方镜像）
const ALLY_POSITIONS: [number, number][] = [
  [33, 35],
  [33, 67],
  [14, 24],
  [14, 51],
  [14, 78],
];

const ENEMY_POSITIONS: [number, number][] = [
  [67, 35],
  [67, 67],
  [86, 24],
  [86, 51],
  [86, 78],
];

function nextRand(state: BattleState): number {
  let x = state.rngSeed | 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  state.rngSeed = x >>> 0 || 1;
  return (state.rngSeed % 10000) / 10000;
}

type DistributiveOmit<T, K extends keyof any> = T extends any ? Omit<T, K> : never;

function pushEvent(
  state: BattleState,
  payload: DistributiveOmit<BattleEvent, 'id'>,
): void {
  const id = state.nextEventId++;
  state.events.push({ ...payload, id } as BattleEvent);
  if (state.events.length > 60) {
    state.events.splice(0, state.events.length - 60);
  }
}

function makeBaseUnit(params: {
  uid: string;
  side: 'ally' | 'enemy';
  slot: number;
  spiritId: string;
  level: number;
  isBoss: boolean;
  stats: ReturnType<typeof calcSpiritStats>;
  activeSets: ArtifactSetId[];
}): BattleUnit {
  const def = SPIRIT_MAP[params.spiritId];
  const [hx, hy] =
    params.side === 'ally'
      ? ALLY_POSITIONS[params.slot] ?? [22, 50]
      : ENEMY_POSITIONS[params.slot] ?? [78, 50];

  const maxHp = Math.max(
    1,
    Math.floor(params.stats.hp * (params.spiritId === 'kunpeng' ? 1.18 : 1)),
  );
  const startShield = params.activeSets.includes('nvwa')
    ? Math.floor(maxHp * 0.12)
    : 0;
  const startEnergy = params.activeSets.includes('donghuang') ? 25 : 0;

  return {
    uid: params.uid,
    side: params.side,
    slot: params.slot,
    spiritId: params.spiritId,
    name: def.name,
    glyph: def.glyph,
    portraitPath: def.portraitPath,
    faction: def.faction,
    rarity: def.rarity,
    role: def.role,
    level: params.level,
    isBoss: params.isBoss,
    homeX: hx,
    homeY: hy,
    x: hx,
    y: hy,
    maxHp,
    hp: maxHp,
    shield: startShield,
    atk: params.stats.atk,
    def: Math.floor(
      params.stats.def * (params.spiritId === 'xuangui' ? 1.15 : 1),
    ),
    spd: params.stats.spd + (params.spiritId === 'lushu' ? 12 : 0),
    critRate: params.stats.critRate,
    critDmg:
      params.stats.critDmg + (params.activeSets.includes('hundun') ? 0.45 : 0),
    lifesteal: params.stats.lifesteal,
    energy: startEnergy,
    alive: true,
    activeSets: params.activeSets,
    attackCooldown: 0.45 + params.slot * 0.08,
    passiveTimer: 0,
    burnStacks: 0,
    burnTimer: 0,
    burnOwnerAtk: 0,
    poisonStacks: 0,
    poisonTimer: 0,
    charmStacks: 0,
    charmTimer: 0,
    freezeTimer: 0,
    stunTimer: 0,
    knockupTimer: 0,
    slowTimer: 0,
    tauntTimer: 0,
    tauntSourceUid: null,
    armorBreakTimer: 0,
    critUpTimer: 0,
    speedUpTimer: 0,
    atkBuffTimer: 0,
    undyingTimer: 0,
    undyingUsed: false,
    eggTimer: 0,
    reviveUsed: false,
    dodgeBonus: params.spiritId === 'xingxing' ? 0.16 : 0,
    dodgeTimer: 0,
    atkSpeedStacks: 0,
    reflectTimer: 0,
    reflectRatio: params.spiritId === 'xuangui' ? 0.18 : 0,
    antiHealTimer: 0,
    critAbsorbLeft: params.spiritId === 'kunpeng' ? 2 : 0,
    debuffImmuneCooldown: 0,
    lungeTimer: 0,
    hitFlashTimer: 0,
    knockbackTimer: 0,
    deathTimer: 0,
    kunForm: params.spiritId === 'kunpeng',
  };
}

export function buildAllyBattleUnits(save: SaveData): {
  units: BattleUnit[];
  resonance: ResonanceTier | null;
} {
  const activeEntries = save.formation.slots
    .map((id, slot) => ({ id, slot }))
    .filter(
      (entry): entry is { id: string; slot: number } =>
        Boolean(entry.id && save.spirits[entry.id] && SPIRIT_MAP[entry.id]),
    );

  const resonance = calcFactionResonance(
    activeEntries.map((e) => SPIRIT_MAP[e.id].faction),
  );

  const units = activeEntries.map(({ id, slot }) => {
    const def = SPIRIT_MAP[id];
    const inst = save.spirits[id];
    const arts = Object.values(inst.equippedArtifacts)
      .filter((aid): aid is string => Boolean(aid && save.artifacts[aid]))
      .map((aid) => save.artifacts[aid]);
    const agg = aggregateArtifactBonuses(arts);
    const stats = calcSpiritStats(def, inst, arts, resonance);

    return makeBaseUnit({
      uid: `ally_${slot}_${id}`,
      side: 'ally',
      slot,
      spiritId: id,
      level: inst.level,
      isBoss: false,
      stats,
      activeSets: agg.activeFourPieceSets,
    });
  });

  return { units, resonance };
}

export function buildEnemyBattleUnits(enemies: EnemyTemplate[]): {
  units: BattleUnit[];
  resonance: ResonanceTier | null;
} {
  const valid = enemies.filter((e) => Boolean(SPIRIT_MAP[e.spiritId]));
  const resonance = calcFactionResonance(
    valid.map((e) => SPIRIT_MAP[e.spiritId].faction),
  );

  const units = valid.map((e) => {
    const def = SPIRIT_MAP[e.spiritId];
    const raw = calcSpiritStats(
      def,
      { level: e.level, breakTier: e.breakTier, starTier: e.starTier },
      [],
      resonance,
    );
    const scale = e.powerScale ?? 1;
    const stats = {
      ...raw,
      hp: Math.max(1, Math.floor(raw.hp * scale)),
      atk: Math.max(1, Math.floor(raw.atk * scale)),
      def: Math.max(1, Math.floor(raw.def * scale)),
    };

    return makeBaseUnit({
      uid: `enemy_${e.slot}_${e.spiritId}`,
      side: 'enemy',
      slot: e.slot,
      spiritId: e.spiritId,
      level: e.level,
      isBoss: Boolean(e.isBoss),
      stats,
      activeSets: [],
    });
  });

  return { units, resonance };
}

function getSideBonds(state: BattleState, side: 'ally' | 'enemy'): BondDef[] {
  return side === 'ally' ? state.activeAllyBonds : state.activeEnemyBonds;
}

function getSideBondBonus(
  state: BattleState,
  side: 'ally' | 'enemy',
): Required<BondStatBonus> {
  const bonds = getSideBonds(state, side);
  const sum: Required<BondStatBonus> = {
    atkPct: 0,
    hpPct: 0,
    critRate: 0,
    critDmg: 0,
    spdFlat: 0,
    healPct: 0,
    dmgReducePct: 0,
    enemyDefBreakPct: 0,
  };
  for (const bond of bonds) {
    sum.atkPct += bond.statBonus.atkPct ?? 0;
    sum.hpPct += bond.statBonus.hpPct ?? 0;
    sum.critRate += bond.statBonus.critRate ?? 0;
    sum.critDmg += bond.statBonus.critDmg ?? 0;
    sum.spdFlat += bond.statBonus.spdFlat ?? 0;
    sum.healPct += bond.statBonus.healPct ?? 0;
    sum.dmgReducePct += bond.statBonus.dmgReducePct ?? 0;
    sum.enemyDefBreakPct += bond.statBonus.enemyDefBreakPct ?? 0;
  }
  return sum;
}

function findActiveBond(
  state: BattleState,
  side: 'ally' | 'enemy',
  bondId: string,
): BondDef | undefined {
  return getSideBonds(state, side).find((b) => b.id === bondId);
}

function applyOpeningBondEffects(
  state: BattleState,
  side: 'ally' | 'enemy',
  bonds: BondDef[],
): void {
  if (bonds.length === 0) return;
  const bonus = getSideBondBonus(state, side);

  for (const unit of state.units) {
    if (unit.side !== side) continue;
    if (bonus.atkPct > 0) {
      unit.atk = Math.max(1, Math.floor(unit.atk * (1 + bonus.atkPct)));
    }
    if (bonus.hpPct > 0) {
      const oldMaxHp = Math.max(1, unit.maxHp);
      const newMaxHp = Math.max(1, Math.floor(oldMaxHp * (1 + bonus.hpPct)));
      unit.maxHp = newMaxHp;
      unit.hp = newMaxHp;
      if (unit.shield > 0) {
        unit.shield = Math.floor((unit.shield * newMaxHp) / oldMaxHp);
      }
    }
    if (bonus.critRate > 0) {
      unit.critRate = Math.min(1, unit.critRate + bonus.critRate);
    }
    if (bonus.critDmg > 0) {
      unit.critDmg += bonus.critDmg;
    }
    if (bonus.spdFlat !== 0) {
      unit.spd = Math.max(1, unit.spd + bonus.spdFlat);
    }
  }

  if (bonus.enemyDefBreakPct > 0) {
    for (const opp of state.units) {
      if (opp.side === side || !opp.alive) continue;
      opp.armorBreakTimer = Math.max(opp.armorBreakTimer, 8);
      pushEvent(state, {
        type: 'floating_text',
        targetUid: opp.uid,
        x: opp.homeX,
        y: opp.homeY - 10,
        text: '天机破甲',
        tone: 'status',
      });
    }
  }

  pushEvent(state, {
    type: 'bond_activate',
    side,
    bondIds: bonds.map((b) => b.id),
    bondNames: bonds.map((b) => b.name),
  });
}

export function createBattleState(params: {
  allies: BattleUnit[];
  enemies: BattleUnit[];
  mode: BattleMode;
  title: string;
  allyResonance?: ResonanceTier | null;
  enemyResonance?: ResonanceTier | null;
  seed?: number;
}): BattleState {
  const activeAllyBonds = calcActiveBonds(params.allies.map((u) => u.spiritId));
  const activeEnemyBonds = calcActiveBonds(params.enemies.map((u) => u.spiritId));

  const state: BattleState = {
    mode: params.mode,
    title: params.title,
    elapsed: 0,
    maxDuration: 90,
    status: 'running',
    units: [...params.allies, ...params.enemies],
    events: [],
    nextEventId: 1,
    allyResonance: params.allyResonance ?? null,
    enemyResonance: params.enemyResonance ?? null,
    activeAllyBonds,
    activeEnemyBonds,
    totalDamageByUid: {},
    totalHealingByUid: {},
    totalTakenByUid: {},
    dotTickAccum: 0,
    rngSeed: (params.seed ?? Date.now()) >>> 0 || 12345,
  };

  // 开局宿命羁绊常驻光环注入与开场破绽
  applyOpeningBondEffects(state, 'ally', activeAllyBonds);
  applyOpeningBondEffects(state, 'enemy', activeEnemyBonds);

  // 开局被动（白泽破绽、重明先手暴击能量）
  for (const unit of state.units) {
    if (unit.spiritId === 'baize') {
      const oppTop = getLivingOpponents(state, unit).sort((a, b) => b.atk - a.atk)[0];
      if (oppTop) {
        oppTop.armorBreakTimer = Math.max(oppTop.armorBreakTimer, 8);
        pushEvent(state, {
          type: 'floating_text',
          targetUid: oppTop.uid,
          x: oppTop.homeX,
          y: oppTop.homeY - 9,
          text: '破绽',
          tone: 'status',
        });
      }
    }
    if (unit.spiritId === 'chongming') {
      const allyTop = getLivingAllies(state, unit).sort((a, b) => b.atk - a.atk)[0];
      if (allyTop) {
        allyTop.critUpTimer = Math.max(allyTop.critUpTimer, 8);
        allyTop.energy = Math.min(100, allyTop.energy + 10);
      }
    }
  }

  return state;
}

function getLivingAllies(state: BattleState, unit: BattleUnit): BattleUnit[] {
  return state.units.filter((u) => u.side === unit.side && u.alive && u.eggTimer <= 0);
}

function getLivingOpponents(state: BattleState, unit: BattleUnit): BattleUnit[] {
  return state.units.filter((u) => u.side !== unit.side && u.alive && u.eggTimer <= 0);
}

function pickVfxForFaction(faction: Faction): VfxKind {
  switch (faction) {
    case 'chiyao':
      return 'fire';
    case 'cangqing':
      return 'heal';
    case 'xuanming':
      return 'water';
    case 'shuangjin':
    default:
      return 'slash';
  }
}

function getEffectiveAtk(unit: BattleUnit, allUnits: BattleUnit[]): number {
  let mult = unit.atkBuffTimer > 0 ? 1.15 : 1;
  if (unit.spiritId === 'xingtian') {
    const missingPct = Math.max(0, 1 - unit.hp / unit.maxHp);
    mult += missingPct * 0.6;
  }
  if (unit.spiritId === 'zhurong') {
    const burns = allUnits
      .filter((u) => u.side !== unit.side && u.alive)
      .reduce((sum, u) => sum + u.burnStacks, 0);
    mult += Math.min(0.36, burns * 0.04);
  }
  return unit.atk * mult;
}

function healUnit(
  state: BattleState,
  healer: BattleUnit,
  target: BattleUnit,
  amount: number,
): void {
  if (!target.alive || target.eggTimer > 0 || target.antiHealTimer > 0) return;
  const bondHealMult = 1 + getSideBondBonus(state, healer.side).healPct;
  const boost = (healer.activeSets.includes('nvwa') ? 1.3 : 1) * bondHealMult;
  const actual = Math.max(1, Math.floor(amount * boost));
  const before = target.hp;
  target.hp = Math.min(target.maxHp, target.hp + actual);
  const gained = target.hp - before;
  if (gained > 0) {
    state.totalHealingByUid[healer.uid] =
      (state.totalHealingByUid[healer.uid] ?? 0) + gained;
    pushEvent(state, {
      type: 'floating_text',
      targetUid: target.uid,
      x: target.homeX,
      y: target.homeY - 7,
      text: `+${gained}`,
      tone: 'heal',
    });
  }
}

function grantShield(
  state: BattleState,
  caster: BattleUnit,
  target: BattleUnit,
  amount: number,
): void {
  if (!target.alive || target.eggTimer > 0) return;
  const boost = caster.activeSets.includes('nvwa') ? 1.3 : 1;
  const added = Math.max(1, Math.floor(amount * boost));
  target.shield = Math.min(Math.floor(target.maxHp * 0.8), target.shield + added);
  pushEvent(state, {
    type: 'floating_text',
    targetUid: target.uid,
    x: target.homeX,
    y: target.homeY - 8,
    text: `盾+${added}`,
    tone: 'shield',
  });
}

function recordTakenDamage(
  state: BattleState,
  targetUid: string,
  amount: number,
): void {
  if (amount <= 0) return;
  state.totalTakenByUid[targetUid] =
    (state.totalTakenByUid[targetUid] ?? 0) + amount;
}

function applyDamageToTarget(
  state: BattleState,
  attacker: BattleUnit,
  target: BattleUnit,
  options: {
    skillMult: number;
    isUlt?: boolean;
    forceCrit?: boolean;
    ignoreDefExtra?: number;
    bonusDmgPct?: number;
    trueDamageFlat?: number;
  },
): { dmg: number; isCrit: boolean } {
  if (!target.alive) return { dmg: 0, isCrit: false };

  // 闪避判定（火卵/冻结/眩晕不可闪避）
  const dodgeChance =
    target.eggTimer <= 0 && target.freezeTimer <= 0 && target.stunTimer <= 0
      ? Math.min(0.45, target.dodgeBonus + (target.dodgeTimer > 0 ? 0.2 : 0))
      : 0;
  if (dodgeChance > 0 && !options.forceCrit && nextRand(state) < dodgeChance) {
    target.energy = Math.min(100, target.energy + 10);
    pushEvent(state, {
      type: 'floating_text',
      targetUid: target.uid,
      x: target.homeX,
      y: target.homeY - 6,
      text: '闪避',
      tone: 'dodge',
    });
    return { dmg: 0, isCrit: false };
  }

  let dmg = options.trueDamageFlat ?? 0;
  let isCrit = false;
  let isCounter = false;

  if (dmg <= 0) {
    const critChance =
      attacker.critRate + (attacker.critUpTimer > 0 ? 0.2 : 0);
    isCrit = Boolean(options.forceCrit || nextRand(state) < critChance);
    if (isCrit && target.critAbsorbLeft > 0) {
      target.critAbsorbLeft -= 1;
      isCrit = false;
    }

    let dmgBonus = options.bonusDmgPct ?? 0;
    if (options.isUlt && attacker.activeSets.includes('donghuang')) {
      dmgBonus += 0.22;
    }
    if (isCrit && attacker.activeSets.includes('xuanyuan')) {
      dmgBonus += 0.15;
    }
    if (
      attacker.activeSets.includes('shennong') &&
      attacker.hp / attacker.maxHp > 0.5
    ) {
      dmgBonus += 0.2;
    }
    if (attacker.spiritId === 'fuzhu' && target.slowTimer > 0) {
      dmgBonus += 0.15;
    }
    if (
      attacker.spiritId === 'yinglong' &&
      (target.slowTimer > 0 || target.freezeTimer > 0)
    ) {
      dmgBonus += 0.25;
    }

    let dmgReduce = getSideBondBonus(state, target.side).dmgReducePct;
    if (target.activeSets.includes('pangu')) dmgReduce += 0.18;
    if (target.spiritId === 'luwu' && target.shield > 0) dmgReduce += 0.25;
    if (target.spiritId === 'kunpeng' && !target.kunForm) dmgReduce += 0.2;

    const openingDefBreak =
      state.elapsed < 8 && target.armorBreakTimer > 0
        ? getSideBondBonus(state, attacker.side).enemyDefBreakPct
        : 0;
    const ignoreDefPct = Math.min(
      0.8,
      (target.armorBreakTimer > 0 ? 0.3 : 0) +
        openingDefBreak +
        (isCrit && attacker.activeSets.includes('xuanyuan') ? 0.25 : 0) +
        (options.ignoreDefExtra ?? 0),
    );

    const calc = calcDamage({
      atk: getEffectiveAtk(attacker, state.units),
      skillMultiplier: options.skillMult,
      defenderDef: target.def,
      attackerLevel: attacker.level,
      attackerFaction: attacker.faction,
      defenderFaction: target.faction,
      isCrit,
      critDmg:
        attacker.critDmg + (target.armorBreakTimer > 0 ? 0.18 : 0),
      dmgBonus,
      dmgReduce,
      ignoreDefPct,
    });
    dmg = calc.damage;
    isCounter = calc.isCounter;
  }

  state.totalDamageByUid[attacker.uid] =
    (state.totalDamageByUid[attacker.uid] ?? 0) + dmg;

  target.hitFlashTimer = 0.18;
  target.knockbackTimer = Math.max(
    target.knockbackTimer,
    isCrit || options.isUlt ? 0.24 : 0.12,
  );
  // 护盾先承伤
  let hpDmg = dmg;
  let absorbed = 0;
  if (target.shield > 0) {
    absorbed = Math.min(target.shield, hpDmg);
    target.shield -= absorbed;
    hpDmg -= absorbed;
  }

  let hpLost = 0;
  // 刑天不屈锁血 / 句芒首次免死
  if (target.hp - hpDmg <= 0) {
    if (target.undyingTimer > 0) {
      hpLost = Math.max(0, target.hp - 1);
      target.hp = 1;
    } else if (target.spiritId === 'xingtian' && !target.undyingUsed) {
      target.undyingUsed = true;
      target.undyingTimer = 4.5;
      hpLost = Math.max(0, target.hp - 1);
      target.hp = 1;
      pushEvent(state, {
        type: 'floating_text',
        targetUid: target.uid,
        x: target.homeX,
        y: target.homeY - 11,
        text: '不屈!',
        tone: 'status',
      });
    } else {
      const jumangProtector = getLivingAllies(state, target).find(
        (u) => u.spiritId === 'jumang' && !u.reviveUsed,
      );
      if (jumangProtector && target.eggTimer <= 0) {
        jumangProtector.reviveUsed = true;
        hpLost = target.hp;
        target.hp = Math.floor(target.maxHp * 0.32);
        pushEvent(state, {
          type: 'revive',
          unitUid: target.uid,
          side: target.side,
          x: target.homeX,
          y: target.homeY,
          text: '万物逢春',
        });
      } else if (target.spiritId === 'fenghuang' && !target.reviveUsed) {
        target.reviveUsed = true;
        target.eggTimer = 3.5;
        hpLost = target.hp;
        target.hp = Math.floor(target.maxHp * 0.4);
        pushEvent(state, {
          type: 'floating_text',
          targetUid: target.uid,
          x: target.homeX,
          y: target.homeY - 10,
          text: '化卵涅槃',
          tone: 'status',
        });
      } else {
        hpLost = target.hp;
        target.hp = 0;
        target.alive = false;
        target.deathTimer = 0.55;
        attacker.energy = Math.min(100, attacker.energy + 20);
        if (attacker.activeSets.includes('hundun')) {
          healUnit(state, attacker, attacker, attacker.maxHp * 0.2);
          attacker.energy = Math.min(100, attacker.energy + 20);
        }
        pushEvent(state, {
          type: 'kill',
          unitUid: target.uid,
          side: target.side,
          x: target.homeX,
          y: target.homeY,
          text: `${target.name}陨落`,
        });
        // 相柳毒扩散
        if (attacker.spiritId === 'xiangliu') {
          healUnit(state, attacker, attacker, attacker.maxHp * 0.18);
        }
      }
    }
  } else {
    hpLost = hpDmg;
    target.hp -= hpDmg;
  }

  recordTakenDamage(state, target.uid, absorbed + hpLost);

  // 吸血
  const effectiveLifesteal =
    attacker.lifesteal *
      (attacker.activeSets.includes('shennong') &&
      attacker.hp / attacker.maxHp <= 0.5
        ? 2
        : 1) +
    (attacker.undyingTimer > 0 ? 0.4 : 0);
  if (effectiveLifesteal > 0 && hpDmg > 0 && attacker.alive) {
    healUnit(state, attacker, attacker, hpDmg * effectiveLifesteal);
  }

  // 受击回能
  if (target.alive && hpDmg > 0) {
    const gain = Math.min(
      14,
      Math.max(3, Math.round((hpDmg / target.maxHp) * 55)),
    );
    target.energy = Math.min(100, target.energy + gain + (target.spiritId === 'luwu' ? 3 : 0));
  }

  // 反伤（玄龟 / 盘古 4 件套）
  const reflectRatio =
    (target.reflectTimer > 0 ? target.reflectRatio : target.spiritId === 'xuangui' ? 0.18 : 0) +
    (target.activeSets.includes('pangu') ? 0.12 : 0);
  if (reflectRatio > 0 && attacker.alive && !options.trueDamageFlat && dmg > 0) {
    const reflected = Math.max(1, Math.floor(dmg * reflectRatio));
    const beforeHp = attacker.hp;
    attacker.hp = Math.max(1, attacker.hp - reflected);
    recordTakenDamage(state, attacker.uid, beforeHp - attacker.hp);
  }

  const prefix = isCounter ? '克 ' : isCrit ? '暴 ' : '';
  pushEvent(state, {
    type: 'floating_text',
    targetUid: target.uid,
    x: target.homeX + (nextRand(state) - 0.5) * 6,
    y: target.homeY - 6,
    text: `${prefix}-${dmg}`,
    tone: isCounter ? 'counter' : isCrit ? 'crit' : 'dmg',
  });

  return { dmg, isCrit };
}

function choosePrimaryTarget(
  state: BattleState,
  attacker: BattleUnit,
  prefer: 'front' | 'lowest' | 'backline',
): BattleUnit | null {
  const opps = getLivingOpponents(state, attacker);
  if (opps.length === 0) return null;

  if (attacker.tauntTimer > 0 && attacker.tauntSourceUid) {
    const taunter = opps.find((u) => u.uid === attacker.tauntSourceUid);
    if (taunter) return taunter;
  }

  if (prefer === 'lowest') {
    return opps.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
  }
  if (prefer === 'backline') {
    const back = opps.filter((u) => u.slot >= 2);
    const pool = back.length > 0 ? back : opps;
    return pool.sort((a, b) => b.atk - a.atk)[0];
  }

  // 优先前排 0/1
  const front = opps.filter((u) => u.slot < 2);
  if (front.length > 0) return front[0];
  return opps[0];
}

function pushVfxEvent(
  state: BattleState,
  actor: BattleUnit,
  params: {
    kind: VfxKind;
    toX: number;
    toY: number;
    color: string;
    isCrit: boolean;
    isUlt: boolean;
  },
): void {
  pushEvent(state, {
    type: 'vfx',
    kind: params.kind,
    fromX: actor.homeX,
    fromY: actor.homeY,
    toX: params.toX,
    toY: params.toY,
    color: params.color,
    attackerUid: actor.uid,
    spiritId: actor.spiritId,
    faction: actor.faction,
    isCrit: params.isCrit,
    isUlt: params.isUlt,
  });
}

function executeBasicAttack(state: BattleState, actor: BattleUnit): void {
  const def = SPIRIT_MAP[actor.spiritId];
  const basic = def.skills[0];
  const target = choosePrimaryTarget(
    state,
    actor,
    actor.role === 'assassin' ? 'backline' : 'front',
  );
  if (!target) return;

  actor.lungeTimer = 0.28;
  actor.energy = Math.min(100, actor.energy + (basic.energyGain ?? 25));

  const hit = applyDamageToTarget(state, actor, target, {
    skillMult: basic.multiplier ?? 1.0,
    forceCrit: actor.spiritId === 'zouwu' && target.hp / target.maxHp < 0.4,
  });

  pushVfxEvent(state, actor, {
    kind: pickVfxForFaction(actor.faction),
    toX: target.homeX,
    toY: target.homeY,
    color: FACTIONS[actor.faction].color,
    isCrit: hit.isCrit,
    isUlt: false,
  });

  // 普攻特色附效
  if (actor.spiritId === 'jiuweihu' && nextRand(state) < 0.35) {
    target.charmStacks = Math.min(3, target.charmStacks + 1);
    target.charmTimer = 6;
  } else if (actor.spiritId === 'jumang') {
    const low = getLivingAllies(state, actor).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (low) healUnit(state, actor, low, actor.atk * 0.85);
  } else if (actor.spiritId === 'dangkang' || actor.spiritId === 'xuangui') {
    healUnit(state, actor, actor, actor.maxHp * 0.05);
  } else if (actor.spiritId === 'zhurong' || actor.spiritId === 'bifang') {
    target.burnStacks = Math.min(5, target.burnStacks + 1);
    target.burnTimer = 5;
    target.burnOwnerAtk = actor.atk;
  } else if (actor.spiritId === 'jingwei') {
    actor.atkSpeedStacks = Math.min(20, actor.atkSpeedStacks + 1);
  } else if (actor.spiritId === 'baize') {
    target.armorBreakTimer = Math.max(target.armorBreakTimer, 4);
  } else if (actor.spiritId === 'fuzhu') {
    target.slowTimer = Math.max(target.slowTimer, 2.5);
  } else if (actor.spiritId === 'xiangliu') {
    target.poisonStacks = Math.min(6, target.poisonStacks + 2);
    target.poisonTimer = 6;
  } else if (actor.spiritId === 'yinglong' && nextRand(state) < 0.25) {
    target.stunTimer = Math.max(target.stunTimer, 0.8);
  } else if (actor.spiritId === 'xingxing') {
    actor.dodgeTimer = Math.max(actor.dodgeTimer, 2);
  }
}

function executeUltimate(state: BattleState, actor: BattleUnit): void {
  const def = SPIRIT_MAP[actor.spiritId];
  const ult = def.skills[1];
  const opps = getLivingOpponents(state, actor);
  const allies = getLivingAllies(state, actor);
  if (opps.length === 0 && ult.targetType !== 'all_allies' && ult.targetType !== 'self') {
    return;
  }

  actor.energy = 0;
  actor.lungeTimer = 0.28;
  pushEvent(state, {
    type: 'ult_banner',
    unitUid: actor.uid,
    side: actor.side,
    spiritId: actor.spiritId,
    unitName: actor.name,
    skillName: ult.name,
    faction: actor.faction,
    rarity: actor.rarity,
  });

  const enemyCenterX = actor.side === 'ally' ? 75 : 25;
  const allyCenterX = actor.side === 'ally' ? 25 : 75;
  let anyCrit = false;

  switch (actor.spiritId) {
    case 'jiuweihu':
      for (const opp of opps) {
        const stacks = opp.charmStacks;
        opp.charmStacks = 0;
        const hit = applyDamageToTarget(state, actor, opp, {
          skillMult: ult.multiplier ?? 1.75,
          isUlt: true,
        });
        anyCrit = anyCrit || hit.isCrit;
        if (stacks > 0 && opp.alive) {
          applyDamageToTarget(state, actor, opp, {
            skillMult: 1,
            isUlt: true,
            trueDamageFlat: Math.floor(actor.atk * 0.65 * stacks),
          });
        }
      }
      pushVfxEvent(state, actor, { kind: 'fire', toX: enemyCenterX, toY: 50, color: '#1C634D', isCrit: anyCrit, isUlt: true });
      break;
    case 'jumang': {
      for (const ally of allies) {
        healUnit(state, actor, ally, actor.atk * 2.1);
        grantShield(state, actor, ally, actor.atk * 1.15);
      }
      const fallen = state.units.find((u) => u.side === actor.side && !u.alive);
      if (fallen) {
        fallen.alive = true;
        fallen.deathTimer = 0;
        fallen.hp = Math.floor(fallen.maxHp * 0.55);
        fallen.energy = 40;
        pushEvent(state, { type: 'revive', unitUid: fallen.uid, side: fallen.side, x: fallen.homeX, y: fallen.homeY, text: '春神复生' });
      }
      pushVfxEvent(state, actor, { kind: 'heal', toX: allyCenterX, toY: 50, color: '#3CB885', isCrit: false, isUlt: true });
      break;
    }
    case 'dangkang':
      for (const ally of allies) {
        healUnit(state, actor, ally, actor.atk * 1.8);
        ally.atkBuffTimer = Math.max(ally.atkBuffTimer, 6);
      }
      pushVfxEvent(state, actor, { kind: 'heal', toX: allyCenterX, toY: 50, color: '#3CB885', isCrit: false, isUlt: true });
      break;
    case 'chongming':
      for (const ally of allies) {
        ally.slowTimer = 0;
        ally.armorBreakTimer = 0;
        ally.poisonStacks = 0;
        ally.critUpTimer = Math.max(ally.critUpTimer, 8);
      }
      pushVfxEvent(state, actor, { kind: 'shield', toX: allyCenterX, toY: 50, color: '#D4A853', isCrit: false, isUlt: true });
      break;
    case 'lushu':
      for (const opp of opps.slice(0, 3)) {
        const hit = applyDamageToTarget(state, actor, opp, { skillMult: 1.35, isUlt: true });
        anyCrit = anyCrit || hit.isCrit;
      }
      for (const ally of allies) {
        ally.speedUpTimer = Math.max(ally.speedUpTimer, 6);
        ally.energy = Math.min(100, ally.energy + 18);
      }
      pushVfxEvent(state, actor, { kind: 'slash', toX: enemyCenterX, toY: 50, color: FACTIONS[actor.faction].color, isCrit: anyCrit, isUlt: true });
      break;
    case 'zhurong':
      for (const opp of opps) {
        const bonus = Math.min(0.75, opp.burnStacks * 0.15);
        const hit = applyDamageToTarget(state, actor, opp, { skillMult: 2.25, isUlt: true, bonusDmgPct: bonus });
        anyCrit = anyCrit || hit.isCrit;
        opp.burnStacks = Math.min(5, opp.burnStacks + 2);
        opp.burnTimer = 6;
        opp.burnOwnerAtk = actor.atk;
      }
      pushVfxEvent(state, actor, { kind: 'fire', toX: enemyCenterX, toY: 50, color: '#C62F24', isCrit: anyCrit, isUlt: true });
      break;
    case 'bifang':
      for (const opp of opps) {
        const hit = applyDamageToTarget(state, actor, opp, { skillMult: 1.65, isUlt: true });
        anyCrit = anyCrit || hit.isCrit;
        if (opp.burnStacks > 0) {
          applyDamageToTarget(state, actor, opp, {
            skillMult: 1,
            isUlt: true,
            trueDamageFlat: Math.floor(actor.atk * 0.45 * opp.burnStacks),
          });
        }
        opp.burnStacks = Math.min(5, opp.burnStacks + 2);
        opp.burnTimer = 5;
        opp.burnOwnerAtk = actor.atk;
      }
      pushVfxEvent(state, actor, { kind: 'fire', toX: enemyCenterX, toY: 50, color: '#E2583E', isCrit: anyCrit, isUlt: true });
      break;
    case 'fenghuang':
      for (const opp of opps) {
        const hit = applyDamageToTarget(state, actor, opp, { skillMult: 2.0, isUlt: true });
        anyCrit = anyCrit || hit.isCrit;
        opp.knockupTimer = Math.max(opp.knockupTimer, 0.8);
      }
      grantShield(state, actor, actor, actor.maxHp * 0.25);
      pushVfxEvent(state, actor, { kind: 'fire', toX: enemyCenterX, toY: 50, color: '#C62F24', isCrit: anyCrit, isUlt: true });
      break;
    case 'xingxing': {
      const target = choosePrimaryTarget(state, actor, 'backline');
      if (target) {
        const hit = applyDamageToTarget(state, actor, target, { skillMult: 2.75, isUlt: true });
        anyCrit = hit.isCrit;
        pushVfxEvent(state, actor, { kind: 'slash', toX: target.homeX, toY: target.homeY, color: FACTIONS[actor.faction].color, isCrit: anyCrit, isUlt: true });
      }
      actor.dodgeTimer = Math.max(actor.dodgeTimer, 4);
      break;
    }
    case 'jingwei': {
      const target = choosePrimaryTarget(state, actor, 'lowest');
      if (target) {
        const hit = applyDamageToTarget(state, actor, target, { skillMult: 3.1, isUlt: true });
        anyCrit = hit.isCrit;
        pushVfxEvent(state, actor, { kind: 'fire', toX: target.homeX, toY: target.homeY, color: FACTIONS[actor.faction].color, isCrit: anyCrit, isUlt: true });
      }
      actor.atkSpeedStacks = Math.min(20, actor.atkSpeedStacks + 2);
      break;
    }
    case 'luwu':
      for (const opp of opps) {
        opp.tauntTimer = 2.5;
        opp.tauntSourceUid = actor.uid;
      }
      grantShield(state, actor, actor, actor.maxHp * 0.32);
      for (const ally of allies) {
        if (ally.uid !== actor.uid) grantShield(state, actor, ally, actor.maxHp * 0.14);
      }
      pushVfxEvent(state, actor, { kind: 'shield', toX: actor.homeX, toY: actor.homeY, color: '#7D5710', isCrit: false, isUlt: true });
      break;
    case 'xingtian':
      for (const opp of opps) {
        const hit = applyDamageToTarget(state, actor, opp, { skillMult: 2.25, isUlt: true });
        anyCrit = anyCrit || hit.isCrit;
      }
      healUnit(state, actor, actor, actor.atk * 1.1);
      actor.atkBuffTimer = Math.max(actor.atkBuffTimer, 4);
      pushVfxEvent(state, actor, { kind: 'slash', toX: enemyCenterX, toY: 50, color: FACTIONS[actor.faction].color, isCrit: anyCrit, isUlt: true });
      break;
    case 'baize':
      for (const opp of opps) {
        opp.armorBreakTimer = Math.max(opp.armorBreakTimer, 6);
      }
      for (const ally of allies) {
        ally.energy = Math.min(100, ally.energy + 22);
      }
      pushVfxEvent(state, actor, { kind: 'aurora', toX: enemyCenterX, toY: 50, color: FACTIONS[actor.faction].color, isCrit: false, isUlt: true });
      break;
    case 'zouwu': {
      const target = choosePrimaryTarget(state, actor, 'lowest');
      if (target) {
        const isExec = target.hp / target.maxHp < 0.4;
        const hit = applyDamageToTarget(state, actor, target, {
          skillMult: isExec ? 3.0 : 2.55,
          isUlt: true,
        });
        anyCrit = hit.isCrit;
        pushVfxEvent(state, actor, { kind: 'slash', toX: target.homeX, toY: target.homeY, color: FACTIONS[actor.faction].color, isCrit: anyCrit, isUlt: true });
        if (!target.alive) {
          actor.energy = Math.min(100, actor.energy + 70);
        }
      }
      break;
    }
    case 'fuzhu':
      for (const opp of opps) {
        const hit = applyDamageToTarget(state, actor, opp, { skillMult: 1.45, isUlt: true });
        anyCrit = anyCrit || hit.isCrit;
        opp.slowTimer = Math.max(opp.slowTimer, 5);
      }
      pushVfxEvent(state, actor, { kind: 'freeze', toX: enemyCenterX, toY: 50, color: '#1B4163', isCrit: anyCrit, isUlt: true });
      break;
    case 'zhulong':
      for (const opp of opps) {
        opp.freezeTimer = Math.max(opp.freezeTimer, 2.2);
        const hit = applyDamageToTarget(state, actor, opp, {
          skillMult: 2.3,
          isUlt: true,
          forceCrit: true,
        });
        anyCrit = anyCrit || hit.isCrit;
      }
      pushVfxEvent(state, actor, { kind: 'aurora', toX: enemyCenterX, toY: 50, color: '#1B4163', isCrit: anyCrit, isUlt: true });
      break;
    case 'kunpeng':
      actor.kunForm = false;
      for (const opp of opps) {
        const hit = applyDamageToTarget(state, actor, opp, { skillMult: 1.85, isUlt: true });
        anyCrit = anyCrit || hit.isCrit;
        opp.knockupTimer = Math.max(opp.knockupTimer, 1.4);
      }
      grantShield(state, actor, actor, actor.maxHp * 0.28);
      pushVfxEvent(state, actor, { kind: 'water', toX: enemyCenterX, toY: 50, color: '#4C82D8', isCrit: anyCrit, isUlt: true });
      break;
    case 'xiangliu':
      for (const opp of opps) {
        const hit = applyDamageToTarget(state, actor, opp, { skillMult: 1.7, isUlt: true });
        anyCrit = anyCrit || hit.isCrit;
        opp.poisonStacks = Math.min(6, opp.poisonStacks + 3);
        opp.poisonTimer = 7;
        opp.antiHealTimer = Math.max(opp.antiHealTimer, 4);
      }
      pushVfxEvent(state, actor, { kind: 'poison', toX: enemyCenterX, toY: 50, color: '#1C634D', isCrit: anyCrit, isUlt: true });
      break;
    case 'yinglong':
      for (const opp of opps) {
        const hit = applyDamageToTarget(state, actor, opp, { skillMult: 1.9, isUlt: true });
        anyCrit = anyCrit || hit.isCrit;
        if (nextRand(state) < 0.45) {
          opp.stunTimer = Math.max(opp.stunTimer, 1.2);
        }
      }
      pushVfxEvent(state, actor, { kind: 'thunder', toX: enemyCenterX, toY: 50, color: '#1B4163', isCrit: anyCrit, isUlt: true });
      break;
    case 'xuangui':
      grantShield(state, actor, actor, actor.maxHp * 0.35);
      actor.reflectTimer = 5;
      actor.reflectRatio = 0.4;
      pushVfxEvent(state, actor, { kind: 'shield', toX: actor.homeX, toY: actor.homeY, color: '#1B4163', isCrit: false, isUlt: true });
      break;
    default: {
      const target = choosePrimaryTarget(state, actor, 'front');
      if (target) {
        const hit = applyDamageToTarget(state, actor, target, { skillMult: 1.8, isUlt: true });
        pushVfxEvent(state, actor, { kind: pickVfxForFaction(actor.faction), toX: target.homeX, toY: target.homeY, color: FACTIONS[actor.faction].color, isCrit: hit.isCrit, isUlt: true });
      }
      break;
    }
  }

  // 宿命羁绊大招连携追击（直接结算，绝不递归调用 executeUltimate）
  triggerBondCombosOnUlt(state, actor);
}

function triggerBondCombosOnUlt(state: BattleState, actor: BattleUnit): void {
  const livingAllies = getLivingAllies(state, actor);

  if (actor.spiritId === 'zhurong') {
    const bond = findActiveBond(state, actor.side, 'zhuye_fentian');
    const zhulong = livingAllies.find((u) => u.spiritId === 'zhulong');
    if (bond && zhulong) {
      zhulong.energy = Math.min(100, zhulong.energy + 30);
      const target = getLivingOpponents(state, actor).sort((a, b) => b.atk - a.atk)[0];
      if (target) {
        zhulong.lungeTimer = Math.max(zhulong.lungeTimer, 0.24);
        const hit = applyDamageToTarget(state, zhulong, target, { skillMult: 1.1 });
        pushVfxEvent(state, zhulong, {
          kind: 'aurora',
          toX: target.homeX,
          toY: target.homeY,
          color: '#1B4163',
          isCrit: hit.isCrit,
          isUlt: false,
        });
      }
      pushEvent(state, {
        type: 'bond_combo',
        side: actor.side,
        bondId: bond.id,
        bondName: bond.name,
        fromUid: actor.uid,
        toUid: zhulong.uid,
        fromX: actor.homeX,
        fromY: actor.homeY,
        toX: zhulong.homeX,
        toY: zhulong.homeY,
        color: bond.accentColor,
        desc: target ? '回能+30 · 极光追击' : '烛龙回能+30',
      });
    }
  } else if (actor.spiritId === 'jiuweihu') {
    const bond = findActiveBond(state, actor.side, 'chiqing_shuangjue');
    const fenghuang = livingAllies.find((u) => u.spiritId === 'fenghuang');
    if (bond && fenghuang) {
      const target = choosePrimaryTarget(state, fenghuang, 'front');
      if (target) {
        fenghuang.lungeTimer = Math.max(fenghuang.lungeTimer, 0.24);
        const hit = applyDamageToTarget(state, fenghuang, target, { skillMult: 1.15 });
        if (target.alive) {
          target.burnStacks = Math.min(5, target.burnStacks + 1);
          target.burnTimer = Math.max(target.burnTimer, 5);
          target.burnOwnerAtk = Math.max(target.burnOwnerAtk, fenghuang.atk);
        }
        pushVfxEvent(state, fenghuang, {
          kind: 'fire',
          toX: target.homeX,
          toY: target.homeY,
          color: bond.accentColor,
          isCrit: hit.isCrit,
          isUlt: false,
        });
        pushEvent(state, {
          type: 'bond_combo',
          side: actor.side,
          bondId: bond.id,
          bondName: bond.name,
          fromUid: actor.uid,
          toUid: fenghuang.uid,
          fromX: actor.homeX,
          fromY: actor.homeY,
          toX: fenghuang.homeX,
          toY: fenghuang.homeY,
          color: bond.accentColor,
          desc: '灼炎羽箭 · 灼烧+1',
        });
      }
    }
  } else if (actor.spiritId === 'luwu') {
    const bond = findActiveBond(state, actor.side, 'kunlun_buqu');
    const xingtian = livingAllies.find((u) => u.spiritId === 'xingtian');
    if (bond && xingtian) {
      xingtian.energy = Math.min(100, xingtian.energy + 20);
      xingtian.speedUpTimer = Math.max(xingtian.speedUpTimer, 5);
      pushEvent(state, {
        type: 'floating_text',
        targetUid: xingtian.uid,
        x: xingtian.homeX,
        y: xingtian.homeY - 10,
        text: '狂战+20',
        tone: 'status',
      });
      pushVfxEvent(state, actor, {
        kind: 'shield',
        toX: xingtian.homeX,
        toY: xingtian.homeY,
        color: bond.accentColor,
        isCrit: false,
        isUlt: false,
      });
      pushEvent(state, {
        type: 'bond_combo',
        side: actor.side,
        bondId: bond.id,
        bondName: bond.name,
        fromUid: actor.uid,
        toUid: xingtian.uid,
        fromX: actor.homeX,
        fromY: actor.homeY,
        toX: xingtian.homeX,
        toY: xingtian.homeY,
        color: bond.accentColor,
        desc: '回能+20 · 狂战5秒',
      });
    }
  } else if (actor.spiritId === 'dangkang') {
    const bond = findActiveBond(state, actor.side, 'dongshan_fengrang');
    const jumang = livingAllies.find((u) => u.spiritId === 'jumang');
    if (bond && jumang) {
      const lowAlly = livingAllies.sort(
        (a, b) => a.hp / a.maxHp - b.hp / b.maxHp,
      )[0];
      if (lowAlly) {
        grantShield(state, actor, lowAlly, actor.maxHp * 0.18);
        pushVfxEvent(state, jumang, {
          kind: 'heal',
          toX: lowAlly.homeX,
          toY: lowAlly.homeY,
          color: bond.accentColor,
          isCrit: false,
          isUlt: false,
        });
        pushEvent(state, {
          type: 'bond_combo',
          side: actor.side,
          bondId: bond.id,
          bondName: bond.name,
          fromUid: actor.uid,
          toUid: jumang.uid,
          fromX: actor.homeX,
          fromY: actor.homeY,
          toX: jumang.homeX,
          toY: jumang.homeY,
          color: bond.accentColor,
          desc: '春木护盾 18%生命',
        });
      }
    }
  } else if (actor.spiritId === 'kunpeng') {
    const bond = findActiveBond(state, actor.side, 'cangming_leinu');
    const yinglong = livingAllies.find((u) => u.spiritId === 'yinglong');
    if (bond && yinglong) {
      const livingOpps = getLivingOpponents(state, actor);
      const frontOpps = livingOpps.filter((u) => u.slot < 2);
      const targets = frontOpps.length > 0 ? frontOpps : livingOpps.slice(0, 1);
      if (targets.length > 0) {
        yinglong.lungeTimer = Math.max(yinglong.lungeTimer, 0.24);
        for (const t of targets) {
          const hit = applyDamageToTarget(state, yinglong, t, { skillMult: 1.05 });
          pushVfxEvent(state, yinglong, {
            kind: 'thunder',
            toX: t.homeX,
            toY: t.homeY,
            color: bond.accentColor,
            isCrit: hit.isCrit,
            isUlt: false,
          });
        }
        pushEvent(state, {
          type: 'bond_combo',
          side: actor.side,
          bondId: bond.id,
          bondName: bond.name,
          fromUid: actor.uid,
          toUid: yinglong.uid,
          fromX: actor.homeX,
          fromY: actor.homeY,
          toX: yinglong.homeX,
          toY: yinglong.homeY,
          color: bond.accentColor,
          desc: '感电雷击 · 前排',
        });
      }
    }
  } else if (actor.spiritId === 'baize') {
    const bond = findActiveBond(state, actor.side, 'baize_tianji');
    if (bond) {
      const partners = livingAllies.filter(
        (u) => u.spiritId === 'bifang' || u.spiritId === 'xiangliu',
      );
      for (const partner of partners) {
        partner.energy = Math.min(100, partner.energy + 25);
        pushEvent(state, {
          type: 'floating_text',
          targetUid: partner.uid,
          x: partner.homeX,
          y: partner.homeY - 10,
          text: '天机+25',
          tone: 'status',
        });
        pushVfxEvent(state, actor, {
          kind: 'aurora',
          toX: partner.homeX,
          toY: partner.homeY,
          color: bond.accentColor,
          isCrit: false,
          isUlt: false,
        });
        pushEvent(state, {
          type: 'bond_combo',
          side: actor.side,
          bondId: bond.id,
          bondName: bond.name,
          fromUid: actor.uid,
          toUid: partner.uid,
          fromX: actor.homeX,
          fromY: actor.homeY,
          toX: partner.homeX,
          toY: partner.homeY,
          color: bond.accentColor,
          desc: '天机回能 +25',
        });
      }
    }
  }
}

export function triggerManualUlt(state: BattleState, unitUid: string): boolean {
  if (state.status !== 'running') return false;
  const actor = state.units.find((u) => u.uid === unitUid);
  if (!actor || !actor.alive || actor.eggTimer > 0) return false;
  if (actor.energy < 100) return false;
  if (actor.freezeTimer > 0 || actor.stunTimer > 0 || actor.knockupTimer > 0) return false;
  executeUltimate(state, actor);
  checkBattleEnd(state);
  return true;
}

function checkBattleEnd(state: BattleState): void {
  const alliesAlive = state.units.some((u) => u.side === 'ally' && u.alive);
  const enemiesAlive = state.units.some((u) => u.side === 'enemy' && u.alive);
  if (!enemiesAlive) {
    state.status = 'victory';
  } else if (!alliesAlive) {
    state.status = 'defeat';
  } else if (state.elapsed >= state.maxDuration) {
    const allyRatio =
      state.units
        .filter((u) => u.side === 'ally' && u.alive)
        .reduce((s, u) => s + u.hp, 0) /
      Math.max(
        1,
        state.units.filter((u) => u.side === 'ally').reduce((s, u) => s + u.maxHp, 0),
      );
    const enemyRatio =
      state.units
        .filter((u) => u.side === 'enemy' && u.alive)
        .reduce((s, u) => s + u.hp, 0) /
      Math.max(
        1,
        state.units.filter((u) => u.side === 'enemy').reduce((s, u) => s + u.maxHp, 0),
      );
    state.status = allyRatio >= enemyRatio ? 'victory' : 'defeat';
  }
}

function stepSingleTick(
  state: BattleState,
  dt: number,
  autoUlt: boolean,
): void {
  if (state.status !== 'running') return;
  state.elapsed += dt;
  state.dotTickAccum += dt;

  // 每 1 秒结算一次灼烧/剧毒 DOT
  const shouldTickDots = state.dotTickAccum >= 1;
  if (shouldTickDots) state.dotTickAccum -= 1;

  for (const unit of state.units) {
    if (!unit.alive) {
      unit.deathTimer = Math.max(0, unit.deathTimer - dt);
      unit.hitFlashTimer = Math.max(0, unit.hitFlashTimer - dt);
      unit.knockbackTimer = Math.max(0, unit.knockbackTimer - dt);
      continue;
    }

    // 衰减计时器
    unit.freezeTimer = Math.max(0, unit.freezeTimer - dt);
    unit.stunTimer = Math.max(0, unit.stunTimer - dt);
    unit.knockupTimer = Math.max(0, unit.knockupTimer - dt);
    unit.slowTimer = Math.max(0, unit.slowTimer - dt);
    unit.tauntTimer = Math.max(0, unit.tauntTimer - dt);
    unit.armorBreakTimer = Math.max(0, unit.armorBreakTimer - dt);
    unit.critUpTimer = Math.max(0, unit.critUpTimer - dt);
    unit.speedUpTimer = Math.max(0, unit.speedUpTimer - dt);
    unit.atkBuffTimer = Math.max(0, unit.atkBuffTimer - dt);
    unit.undyingTimer = Math.max(0, unit.undyingTimer - dt);
    unit.dodgeTimer = Math.max(0, unit.dodgeTimer - dt);
    unit.reflectTimer = Math.max(0, unit.reflectTimer - dt);
    unit.antiHealTimer = Math.max(0, unit.antiHealTimer - dt);
    unit.lungeTimer = Math.max(0, unit.lungeTimer - dt);
    unit.hitFlashTimer = Math.max(0, unit.hitFlashTimer - dt);
    unit.knockbackTimer = Math.max(0, unit.knockbackTimer - dt);
    unit.deathTimer = Math.max(0, unit.deathTimer - dt);

    // 凤凰火卵倒计时
    if (unit.eggTimer > 0) {
      unit.eggTimer = Math.max(0, unit.eggTimer - dt);
      if (unit.eggTimer === 0) {
        unit.hp = Math.floor(unit.maxHp * 0.8);
        unit.atk = Math.floor(unit.atk * 1.15);
        pushEvent(state, {
          type: 'revive',
          unitUid: unit.uid,
          side: unit.side,
          x: unit.homeX,
          y: unit.homeY,
          text: '浴火重生',
        });
      }
      continue;
    }

    // 灼烧/剧毒衰减与结算
    if (unit.burnTimer > 0) {
      unit.burnTimer = Math.max(0, unit.burnTimer - dt);
      if (shouldTickDots && unit.burnStacks > 0) {
        const burnDmg = Math.max(1, Math.floor(unit.burnOwnerAtk * 0.22 * unit.burnStacks));
        const beforeHp = unit.hp;
        unit.hp = Math.max(1, unit.hp - burnDmg);
        recordTakenDamage(state, unit.uid, beforeHp - unit.hp);
        pushEvent(state, {
          type: 'floating_text',
          targetUid: unit.uid,
          x: unit.homeX,
          y: unit.homeY - 4,
          text: `灼-${burnDmg}`,
          tone: 'dmg',
        });
      }
      if (unit.burnTimer === 0) unit.burnStacks = 0;
    }
    if (unit.poisonTimer > 0) {
      unit.poisonTimer = Math.max(0, unit.poisonTimer - dt);
      if (shouldTickDots && unit.poisonStacks > 0) {
        const rawPoison = Math.floor(unit.maxHp * 0.015 * unit.poisonStacks);
        const cap = unit.isBoss ? Math.floor(unit.maxHp * 0.04) : rawPoison;
        const poisonDmg = Math.max(1, Math.min(cap, rawPoison));
        const beforeHp = unit.hp;
        unit.hp = Math.max(1, unit.hp - poisonDmg);
        recordTakenDamage(state, unit.uid, beforeHp - unit.hp);
        pushEvent(state, {
          type: 'floating_text',
          targetUid: unit.uid,
          x: unit.homeX,
          y: unit.homeY - 4,
          text: `毒-${poisonDmg}`,
          tone: 'status',
        });
      }
      if (unit.poisonTimer === 0) unit.poisonStacks = 0;
    }

    // 烛龙 12 秒寒夜脉冲被动
    if (unit.spiritId === 'zhulong') {
      unit.passiveTimer += dt;
      if (unit.passiveTimer >= 12) {
        unit.passiveTimer = 0;
        const opps = getLivingOpponents(state, unit);
        if (opps.length > 0) {
          const picked = opps[Math.floor(nextRand(state) * opps.length) % opps.length];
          picked.freezeTimer = Math.max(picked.freezeTimer, 1.5);
          unit.energy = Math.min(100, unit.energy + 15);
          pushEvent(state, {
            type: 'floating_text',
            targetUid: picked.uid,
            x: picked.homeX,
            y: picked.homeY - 9,
            text: '寒夜冻结',
            tone: 'status',
          });
        }
      }
    }

    // 被控无法行动
    if (unit.freezeTimer > 0 || unit.stunTimer > 0 || unit.knockupTimer > 0) {
      continue;
    }

    // 自动释放大招（敌方始终自动；我方看 autoUlt）
    if (unit.energy >= 100 && (unit.side === 'enemy' || autoUlt)) {
      executeUltimate(state, unit);
      checkBattleEnd(state);
      if (state.status !== 'running') return;
      continue;
    }

    // 普攻冷却
    const speedFactor =
      (unit.spd / 100) *
      (1 + unit.atkSpeedStacks * 0.06) *
      (unit.speedUpTimer > 0 ? 1.2 : 1) *
      (unit.slowTimer > 0 ? 0.65 : 1);
    unit.attackCooldown -= dt * Math.max(0.35, speedFactor);
    if (unit.attackCooldown <= 0) {
      unit.attackCooldown = 1.45;
      executeBasicAttack(state, unit);
      checkBattleEnd(state);
      if (state.status !== 'running') return;
    }
  }

  checkBattleEnd(state);
}

export function stepBattle(
  state: BattleState,
  dtSec: number,
  options: { autoUlt: boolean },
): BattleState {
  if (state.status !== 'running') return state;
  let remaining = Math.min(1.5, Math.max(0, dtSec));
  const maxStep = 0.05;
  while (remaining > 0 && state.status === 'running') {
    const chunk = Math.min(maxStep, remaining);
    stepSingleTick(state, chunk, options.autoUlt);
    remaining -= chunk;
  }
  return state;
}

export function fastForwardBattle(state: BattleState): BattleState {
  let guard = 0;
  while (state.status === 'running' && guard < 2400) {
    stepSingleTick(state, 0.05, true);
    guard++;
  }
  return state;
}

export function getFactionCounterPreview(
  allyFactions: Faction[],
  enemyFactions: Faction[],
): number {
  let count = 0;
  for (const a of allyFactions) {
    if (enemyFactions.some((e) => getFactionMultiplier(a, e) > 1)) count++;
  }
  return count;
}
