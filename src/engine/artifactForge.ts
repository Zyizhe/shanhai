import { ARTIFACT_SETS, SUBSTAT_WEIGHTS } from '@/data/artifacts';
import { createArtifactInstance } from '@/engine/artifactFactory';
import type {
  ArtifactInstance,
  ArtifactSetId,
  ArtifactStatKey,
  EnemyTemplate,
  Rarity,
} from '@/types/game';

export interface RealmTierDef {
  tier: number;
  name: string;
  subtitle: string;
  recommendedPower: number;
  essenceReward: number;
  copperReward: number;
  dropCount: [number, number];
  rarityRates: Record<Rarity, number>;
  enemies: EnemyTemplate[];
}

export const REALM_TIERS: RealmTierDef[] = [
  {
    tier: 1,
    name: '试剑丘',
    subtitle: '初探混沌，产出 R–SSR 器魂',
    recommendedPower: 6500,
    essenceReward: 60,
    copperReward: 8000,
    dropCount: [2, 2],
    rarityRates: { R: 0.45, SR: 0.4, SSR: 0.14, SP: 0.01 },
    enemies: [
      { spiritId: 'xuangui', level: 10, breakTier: 0, starTier: 0, slot: 0, powerScale: 0.9 },
      { spiritId: 'dangkang', level: 10, breakTier: 0, starTier: 0, slot: 1, powerScale: 0.9 },
      { spiritId: 'lushu', level: 10, breakTier: 0, starTier: 0, slot: 2, powerScale: 0.85 },
      { spiritId: 'jingwei', level: 10, breakTier: 0, starTier: 0, slot: 3, powerScale: 0.85 },
      { spiritId: 'fuzhu', level: 10, breakTier: 0, starTier: 0, slot: 4, powerScale: 0.85 },
    ],
  },
  {
    tier: 2,
    name: '赤铜炉',
    subtitle: '烈焰铸胚，SR 掉率大幅提升',
    recommendedPower: 22000,
    essenceReward: 110,
    copperReward: 18000,
    dropCount: [2, 3],
    rarityRates: { R: 0.25, SR: 0.48, SSR: 0.24, SP: 0.03 },
    enemies: [
      { spiritId: 'luwu', level: 26, breakTier: 1, starTier: 1, slot: 0, powerScale: 1.0 },
      { spiritId: 'fenghuang', level: 26, breakTier: 1, starTier: 1, slot: 1, powerScale: 1.0 },
      { spiritId: 'bifang', level: 26, breakTier: 1, starTier: 1, slot: 2, powerScale: 0.95 },
      { spiritId: 'xingxing', level: 26, breakTier: 1, starTier: 1, slot: 3, powerScale: 0.95 },
      { spiritId: 'chongming', level: 26, breakTier: 1, starTier: 1, slot: 4, powerScale: 0.95 },
    ],
  },
  {
    tier: 3,
    name: '玄铁殿',
    subtitle: '重器沉渊，稳定产出 SSR 器魂',
    recommendedPower: 65000,
    essenceReward: 180,
    copperReward: 38000,
    dropCount: [2, 3],
    rarityRates: { R: 0.1, SR: 0.42, SSR: 0.4, SP: 0.08 },
    enemies: [
      { spiritId: 'kunpeng', level: 52, breakTier: 2, starTier: 2, slot: 0, isBoss: true, powerScale: 1.2 },
      { spiritId: 'xingtian', level: 50, breakTier: 2, starTier: 2, slot: 1, powerScale: 1.05 },
      { spiritId: 'baize', level: 50, breakTier: 2, starTier: 2, slot: 2, powerScale: 1.0 },
      { spiritId: 'xiangliu', level: 50, breakTier: 2, starTier: 2, slot: 3, powerScale: 1.0 },
      { spiritId: 'yinglong', level: 50, breakTier: 2, starTier: 2, slot: 4, powerScale: 1.0 },
    ],
  },
  {
    tier: 4,
    name: '紫微台',
    subtitle: '星辉萃炼，高爆 SSR / SP 器魂',
    recommendedPower: 180000,
    essenceReward: 280,
    copperReward: 76000,
    dropCount: [3, 3],
    rarityRates: { R: 0.04, SR: 0.28, SSR: 0.52, SP: 0.16 },
    enemies: [
      { spiritId: 'luwu', level: 88, breakTier: 4, starTier: 3, slot: 0, isBoss: true, powerScale: 1.3 },
      { spiritId: 'xingtian', level: 86, breakTier: 4, starTier: 3, slot: 1, powerScale: 1.15 },
      { spiritId: 'jiuweihu', level: 86, breakTier: 4, starTier: 3, slot: 2, powerScale: 1.1 },
      { spiritId: 'jumang', level: 86, breakTier: 4, starTier: 3, slot: 3, powerScale: 1.1 },
      { spiritId: 'zouwu', level: 86, breakTier: 4, starTier: 3, slot: 4, powerScale: 1.1 },
    ],
  },
  {
    tier: 5,
    name: '混沌终渊',
    subtitle: '太古遗珍，SP 神品器魂试炼',
    recommendedPower: 420000,
    essenceReward: 420,
    copperReward: 140000,
    dropCount: [3, 3],
    rarityRates: { R: 0, SR: 0.18, SSR: 0.54, SP: 0.28 },
    enemies: [
      { spiritId: 'kunpeng', level: 132, breakTier: 6, starTier: 4, slot: 0, isBoss: true, powerScale: 1.38 },
      { spiritId: 'fenghuang', level: 128, breakTier: 6, starTier: 4, slot: 1, powerScale: 1.2 },
      { spiritId: 'zhurong', level: 128, breakTier: 6, starTier: 4, slot: 2, powerScale: 1.2 },
      { spiritId: 'zhulong', level: 128, breakTier: 6, starTier: 4, slot: 3, powerScale: 1.2 },
      { spiritId: 'jumang', level: 128, breakTier: 6, starTier: 4, slot: 4, powerScale: 1.2 },
    ],
  },
];

export const MAX_ARTIFACT_LEVEL = 15;

export function pickArtifactRarityForStage(
  globalStage: number,
  rng: () => number = Math.random,
): Rarity {
  const r = rng();
  if (globalStage >= 60) {
    if (r < 0.2) return 'SP';
    if (r < 0.68) return 'SSR';
    return 'SR';
  }
  if (globalStage >= 25) {
    if (r < 0.08) return 'SP';
    if (r < 0.45) return 'SSR';
    if (r < 0.85) return 'SR';
    return 'R';
  }
  if (r < 0.22) return 'SSR';
  if (r < 0.65) return 'SR';
  return 'R';
}

export function rollRealmDrops(params: {
  tier: number;
  focusSetId: ArtifactSetId | null;
  runs: 1 | 5;
  rng?: () => number;
}): {
  artifacts: ArtifactInstance[];
  essence: number;
  copper: number;
} {
  const rng = params.rng ?? Math.random;
  const def =
    REALM_TIERS.find((t) => t.tier === params.tier) ?? REALM_TIERS[0];
  const artifacts: ArtifactInstance[] = [];
  const allSets = ARTIFACT_SETS.map((s) => s.id);

  for (let run = 0; run < params.runs; run++) {
    const [minC, maxC] = def.dropCount;
    const count = minC + Math.floor(rng() * (maxC - minC + 1));
    for (let i = 0; i < count; i++) {
      const rr = rng();
      let rarity: Rarity = 'R';
      if (rr < def.rarityRates.SP) rarity = 'SP';
      else if (rr < def.rarityRates.SP + def.rarityRates.SSR) rarity = 'SSR';
      else if (rr < def.rarityRates.SP + def.rarityRates.SSR + def.rarityRates.SR) {
        rarity = 'SR';
      }
      const setId =
        params.focusSetId && rng() < 0.6
          ? params.focusSetId
          : allSets[Math.floor(rng() * allSets.length) % allSets.length];
      artifacts.push(createArtifactInstance({ setId, rarity, rng }));
    }
  }

  return {
    artifacts,
    essence: def.essenceReward * params.runs,
    copper: def.copperReward * params.runs,
  };
}

export function calcArtifactEnhanceCost(currentLevel: number): {
  copper: number;
  essence: number;
} {
  const L = Math.max(0, Math.floor(currentLevel));
  return {
    copper: Math.round(1200 * Math.pow(1.24, L)),
    essence: Math.round(18 + L * 12),
  };
}

export interface EnhanceMilestoneHit {
  stat: ArtifactStatKey;
  added: number;
  isNew: boolean;
  rolls: number;
}

export function enhanceArtifactInstance(
  artifact: ArtifactInstance,
  rng: () => number = Math.random,
): {
  updated: ArtifactInstance;
  milestoneHit?: EnhanceMilestoneHit;
} {
  if (artifact.level >= MAX_ARTIFACT_LEVEL) {
    return { updated: artifact };
  }

  const nextLevel = artifact.level + 1;
  // 反推基础主属性以保证线性稳定增长
  const prevFactor = 1 + artifact.level * 0.12;
  const baseMain = artifact.mainValue / prevFactor;
  const isFlat =
    artifact.mainStat === 'hp' ||
    artifact.mainStat === 'atk' ||
    artifact.mainStat === 'def' ||
    artifact.mainStat === 'spd';
  const nextMainRaw = baseMain * (1 + nextLevel * 0.12);
  const nextMain = isFlat ? Math.round(nextMainRaw) : Number(nextMainRaw.toFixed(4));

  const nextSubstats = artifact.substats.map((s) => ({ ...s }));
  let milestoneHit: EnhanceMilestoneHit | undefined;

  // 每逢 +3 / +6 / +9 / +12 / +15 触发赌随机副词条
  if (nextLevel % 3 === 0) {
    if (nextSubstats.length < 4) {
      const existing = new Set<ArtifactStatKey>([
        artifact.mainStat,
        ...nextSubstats.map((s) => s.stat),
      ]);
      const pool = SUBSTAT_WEIGHTS.filter((w) => !existing.has(w.stat));
      if (pool.length > 0) {
        const picked = pool[Math.floor(rng() * pool.length) % pool.length];
        const raw = picked.min + rng() * (picked.max - picked.min);
        const value = picked.stat === 'spd' ? Math.round(raw) : Number(raw.toFixed(3));
        nextSubstats.push({ stat: picked.stat, value, rolls: 1 });
        milestoneHit = { stat: picked.stat, added: value, isNew: true, rolls: 1 };
      }
    } else {
      const idx = Math.floor(rng() * nextSubstats.length) % nextSubstats.length;
      const target = nextSubstats[idx];
      const def = SUBSTAT_WEIGHTS.find((w) => w.stat === target.stat);
      if (def) {
        const raw = def.min + rng() * (def.max - def.min);
        const added = def.stat === 'spd' ? Math.round(raw) : Number(raw.toFixed(3));
        target.value =
          def.stat === 'spd'
            ? target.value + added
            : Number((target.value + added).toFixed(3));
        target.rolls += 1;
        milestoneHit = {
          stat: target.stat,
          added,
          isNew: false,
          rolls: target.rolls,
        };
      }
    }
  }

  return {
    updated: {
      ...artifact,
      level: nextLevel,
      mainValue: nextMain,
      substats: nextSubstats,
    },
    milestoneHit,
  };
}

export function calcArtifactSalvageYield(artifact: ArtifactInstance): {
  essence: number;
  copper: number;
} {
  const baseEssence: Record<Rarity, number> = {
    R: 15,
    SR: 32,
    SSR: 68,
    SP: 120,
  };
  const investRefund = artifact.level * 12;
  return {
    essence: baseEssence[artifact.rarity] + investRefund,
    copper: 800 * (artifact.level + 1) + (artifact.rarity === 'SP' ? 4000 : artifact.rarity === 'SSR' ? 2000 : 800),
  };
}

export function formatArtifactStatValue(
  stat: ArtifactStatKey,
  value: number,
): string {
  const isFlat = stat === 'hp' || stat === 'atk' || stat === 'def' || stat === 'spd';
  if (isFlat) return `+${Math.round(value)}`;
  return `+${(value * 100).toFixed(1)}%`;
}
