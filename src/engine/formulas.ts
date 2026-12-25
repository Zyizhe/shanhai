import { ARTIFACT_SET_MAP } from '@/data/artifacts';
import { FACTIONS, FACTION_COUNTER_BONUS, RARITY_META, RESONANCE_TIERS, STAR_META } from '@/data/factions';
import { IPHONE_PRO_MAX_PRICE, MILK_TEA_PRICE, VIP_TIERS } from '@/data/mall';
import { SPIRIT_MAP } from '@/data/spirits';
import type {
  ArtifactInstance,
  ArtifactSetId,
  ArtifactStatKey,
  ComputedStats,
  Faction,
  ResonanceTier,
  SpiritDef,
  SpiritInstance,
  VipTierDef,
} from '@/types/game';

export const AFK_MAX_SECONDS = 12 * 3600; // 12 小时封顶

export function getLevelMultiplier(level: number): number {
  const L = Math.max(1, Math.floor(level));
  return 1 + 0.115 * (L - 1) + 0.0042 * (L - 1) * (L - 1);
}

export function getBreakMultiplier(breakTier: number): number {
  const B = Math.max(0, Math.floor(breakTier));
  return Math.pow(1.16, B);
}

export function getStarMultiplier(starTier: SpiritInstance['starTier']): number {
  return STAR_META[starTier].mult;
}

function addArtifactStat(
  bucket: Record<ArtifactStatKey, number>,
  stat: ArtifactStatKey,
  value: number,
): void {
  bucket[stat] = (bucket[stat] ?? 0) + value;
}

export function aggregateArtifactBonuses(artifacts: ArtifactInstance[]): {
  stats: Record<ArtifactStatKey, number>;
  activeTwoPieceSets: ArtifactSetId[];
  activeFourPieceSets: ArtifactSetId[];
} {
  const stats: Record<ArtifactStatKey, number> = {
    hp: 0,
    hpPct: 0,
    atk: 0,
    atkPct: 0,
    def: 0,
    defPct: 0,
    spd: 0,
    critRate: 0,
    critDmg: 0,
    lifesteal: 0,
  };
  const counts: Partial<Record<ArtifactSetId, number>> = {};

  for (const art of artifacts) {
    counts[art.setId] = (counts[art.setId] ?? 0) + 1;
    addArtifactStat(stats, art.mainStat, art.mainValue);
    for (const sub of art.substats) {
      addArtifactStat(stats, sub.stat, sub.value);
    }
  }

  const activeTwoPieceSets: ArtifactSetId[] = [];
  const activeFourPieceSets: ArtifactSetId[] = [];

  for (const [setId, count] of Object.entries(counts) as [ArtifactSetId, number][]) {
    if (count >= 2) {
      activeTwoPieceSets.push(setId);
      const setDef = ARTIFACT_SET_MAP[setId];
      for (const [k, v] of Object.entries(setDef.twoPieceBonus) as [ArtifactStatKey, number][]) {
        addArtifactStat(stats, k, v);
      }
    }
    if (count >= 4) {
      activeFourPieceSets.push(setId);
    }
  }

  return { stats, activeTwoPieceSets, activeFourPieceSets };
}

export function calcCombatPower(stats: Omit<ComputedStats, 'power'>): number {
  const rawBase = stats.hp * 0.16 + stats.atk * 2.4 + stats.def * 1.5 + stats.spd * 6;
  const critFactor = 1 + Math.min(1, Math.max(0, stats.critRate)) * Math.max(0, stats.critDmg - 1);
  return Math.max(1, Math.round(rawBase * critFactor));
}

export function calcSpiritStats(
  def: SpiritDef,
  instance: Pick<SpiritInstance, 'level' | 'breakTier' | 'starTier'>,
  equippedArtifacts: ArtifactInstance[] = [],
  resonance: ResonanceTier | null = null,
): ComputedStats {
  const growth =
    RARITY_META[def.rarity].baseMult *
    getLevelMultiplier(instance.level) *
    getBreakMultiplier(instance.breakTier) *
    getStarMultiplier(instance.starTier);

  const { stats: art } = aggregateArtifactBonuses(equippedArtifacts);
  const resHp = resonance?.hpPct ?? 0;
  const resAtk = resonance?.atkPct ?? 0;
  const resSpd = resonance?.spdFlat ?? 0;
  const resCrit = resonance?.critRate ?? 0;

  const hp = Math.max(1, Math.floor((def.baseStats.hp * growth + art.hp) * (1 + art.hpPct + resHp)));
  const atk = Math.max(1, Math.floor((def.baseStats.atk * growth + art.atk) * (1 + art.atkPct + resAtk)));
  const defVal = Math.max(1, Math.floor((def.baseStats.def * growth + art.def) * (1 + art.defPct)));
  const spd = Math.max(1, Math.round(def.baseStats.spd + art.spd + resSpd));
  const critRate = Math.min(1, Math.max(0, def.baseStats.critRate + art.critRate + resCrit));
  const critDmg = Math.max(1.2, def.baseStats.critDmg + art.critDmg);
  const lifesteal = Math.min(0.85, Math.max(0, def.baseStats.lifesteal + art.lifesteal));

  const partial = { hp, atk, def: defVal, spd, critRate, critDmg, lifesteal };
  return { ...partial, power: calcCombatPower(partial) };
}

export function getFactionMultiplier(attacker: Faction, defender: Faction): number {
  return FACTIONS[attacker].counters === defender ? FACTION_COUNTER_BONUS : 1;
}

export function calcFactionResonance(factions: Faction[]): ResonanceTier | null {
  if (factions.length < 3) return null;
  const counts: Record<Faction, number> = {
    chiyao: 0,
    cangqing: 0,
    xuanming: 0,
    shuangjin: 0,
  };
  for (const f of factions) counts[f]++;
  const sorted = Object.values(counts).sort((a, b) => b - a);
  if (sorted[0] >= 5) return RESONANCE_TIERS['5'];
  if (sorted[0] >= 4) return RESONANCE_TIERS['4'];
  if (sorted[0] === 3 && sorted[1] >= 2) return RESONANCE_TIERS['3+2'];
  if (sorted[0] >= 3) return RESONANCE_TIERS['3'];
  return null;
}

export interface DamageCalcInput {
  atk: number;
  skillMultiplier: number;
  defenderDef: number;
  attackerLevel: number;
  attackerFaction: Faction;
  defenderFaction: Faction;
  isCrit: boolean;
  critDmg?: number;
  dmgBonus?: number;
  dmgReduce?: number;
  ignoreDefPct?: number;
}

export function calcDamage(input: DamageCalcInput): {
  damage: number;
  isCounter: boolean;
  mitigation: number;
} {
  const effectiveDef = Math.max(0, input.defenderDef * (1 - (input.ignoreDefPct ?? 0)));
  const mitigation = effectiveDef / (effectiveDef + 420 + 28 * Math.max(1, input.attackerLevel));
  const factionMult = getFactionMultiplier(input.attackerFaction, input.defenderFaction);
  const critMult = input.isCrit ? (input.critDmg ?? 1.5) : 1;
  const bonusMult = 1 + (input.dmgBonus ?? 0);
  const reduceMult = Math.max(0.15, 1 - (input.dmgReduce ?? 0));

  const raw =
    input.atk *
    input.skillMultiplier *
    (1 - mitigation) *
    factionMult *
    critMult *
    bonusMult *
    reduceMult;

  return {
    damage: Math.max(1, Math.floor(raw)),
    isCounter: factionMult > 1,
    mitigation,
  };
}

export function calcLevelUpCost(currentLevel: number): { copper: number; spiritExp: number } {
  const L = Math.max(1, Math.floor(currentLevel));
  return {
    copper: Math.round(120 * Math.pow(L, 1.45)),
    spiritExp: Math.round(80 * Math.pow(L, 1.38)),
  };
}

export function calcBreakthroughCost(nextBreakTier: number): { copper: number; breakStone: number } {
  const B = Math.max(1, Math.floor(nextBreakTier));
  return {
    copper: Math.round(1500 * Math.pow(2.05, B - 1)),
    breakStone: Math.round(25 * Math.pow(2.1, B - 1)),
  };
}

export function calcResetRefund(level: number, breakTier: number): {
  copper: number;
  spiritExp: number;
  breakStone: number;
} {
  let copper = 0;
  let spiritExp = 0;
  let breakStone = 0;

  for (let l = 1; l < Math.max(1, Math.floor(level)); l++) {
    const c = calcLevelUpCost(l);
    copper += c.copper;
    spiritExp += c.spiritExp;
  }

  for (let b = 1; b <= Math.max(0, Math.floor(breakTier)); b++) {
    const c = calcBreakthroughCost(b);
    copper += c.copper;
    breakStone += c.breakStone;
  }

  return { copper, spiritExp, breakStone };
}

export function calcVipTier(totalSimulatedRmb: number): VipTierDef {
  let current = VIP_TIERS[0];
  for (const tier of VIP_TIERS) {
    if (totalSimulatedRmb >= tier.requiredRmb) current = tier;
    else break;
  }
  return current;
}

export function getNextVipTier(level: number): VipTierDef | null {
  return VIP_TIERS.find((t) => t.level === level + 1) ?? null;
}

export function calcWalletSavings(totalSimulatedRmb: number): {
  actualSpentRmb: number;
  iphonesSaved: number;
  milkTeasSaved: number;
} {
  const safe = Math.max(0, totalSimulatedRmb);
  return {
    actualSpentRmb: 0,
    iphonesSaved: Number((safe / IPHONE_PRO_MAX_PRICE).toFixed(2)),
    milkTeasSaved: Math.floor(safe / MILK_TEA_PRICE),
  };
}

export interface AfkRewardSummary {
  clampedSeconds: number;
  isCapped: boolean;
  copper: number;
  spiritExp: number;
  breakStone: number;
  artifactDrops: number;
  dangkangBonusActive: boolean;
  vipBonusPct: number;
  copperPerMin: number;
  expPerMin: number;
}

export function calcAfkRewards(params: {
  maxClearedStage: number;
  elapsedSeconds: number;
  ownedSpiritIds: string[];
  vipLevel: number;
}): AfkRewardSummary {
  const S = Math.max(1, params.maxClearedStage);
  const clampedSeconds = Math.max(0, Math.min(AFK_MAX_SECONDS, Math.floor(params.elapsedSeconds)));
  const isCapped = params.elapsedSeconds >= AFK_MAX_SECONDS;
  const minutes = clampedSeconds / 60;
  const hours = clampedSeconds / 3600;

  // 全局被动检测（如当康「丰穰祥瑞」：拥有即 +15% 铜钱）
  let globalCopperBonus = 0;
  let dangkangBonusActive = false;
  for (const id of params.ownedSpiritIds) {
    const def = SPIRIT_MAP[id];
    if (def?.globalPassive?.kind === 'afk_copper_pct') {
      globalCopperBonus += def.globalPassive.value;
      if (id === 'dangkang') dangkangBonusActive = true;
    }
  }

  const vipTier = VIP_TIERS[Math.max(0, Math.min(VIP_TIERS.length - 1, params.vipLevel))];
  const vipMult = 1 + vipTier.afkBonusPct / 100;

  const baseCopperPerMin = Math.round(45 + S * 14 + Math.pow(S, 1.35) * 1.4);
  const baseExpPerMin = Math.round(32 + S * 10 + Math.pow(S, 1.32) * 1.1);
  const baseStonePerHour = Math.round(6 + S * 0.55);

  const copperPerMin = Math.round(baseCopperPerMin * (1 + globalCopperBonus) * vipMult);
  const expPerMin = Math.round(baseExpPerMin * vipMult);

  const copper = Math.floor(copperPerMin * minutes);
  const spiritExp = Math.floor(expPerMin * minutes);
  const breakStone = Math.floor(baseStonePerHour * hours * vipMult);
  const artifactDrops = Math.min(6, Math.floor(clampedSeconds / 7200));

  return {
    clampedSeconds,
    isCapped,
    copper,
    spiritExp,
    breakStone,
    artifactDrops,
    dangkangBonusActive,
    vipBonusPct: vipTier.afkBonusPct,
    copperPerMin,
    expPerMin,
  };
}

export function formatNumber(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 100_000_000) return `${(n / 100_000_000).toFixed(2)}亿`;
  if (abs >= 10_000) return `${(n / 10_000).toFixed(abs >= 1_000_000 ? 0 : 1)}万`;
  return Math.floor(n).toLocaleString('zh-CN');
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}
