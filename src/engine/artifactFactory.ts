import { ARTIFACT_SLOT_META, SUBSTAT_WEIGHTS } from '@/data/artifacts';
import type {
  ArtifactInstance,
  ArtifactSetId,
  ArtifactSlot,
  ArtifactStatKey,
  ArtifactSubstat,
  Rarity,
} from '@/types/game';

const SLOTS: ArtifactSlot[] = ['seal', 'blade', 'armor', 'jade'];

const MAIN_BASE_BY_RARITY: Record<Rarity, Record<ArtifactStatKey, number>> = {
  R: {
    hp: 420,
    hpPct: 0.08,
    atk: 48,
    atkPct: 0.08,
    def: 28,
    defPct: 0.1,
    spd: 6,
    critRate: 0.06,
    critDmg: 0.12,
    lifesteal: 0.05,
  },
  SR: {
    hp: 680,
    hpPct: 0.12,
    atk: 78,
    atkPct: 0.12,
    def: 46,
    defPct: 0.14,
    spd: 8,
    critRate: 0.09,
    critDmg: 0.18,
    lifesteal: 0.07,
  },
  SSR: {
    hp: 1050,
    hpPct: 0.16,
    atk: 120,
    atkPct: 0.16,
    def: 72,
    defPct: 0.18,
    spd: 12,
    critRate: 0.12,
    critDmg: 0.26,
    lifesteal: 0.09,
  },
  SP: {
    hp: 1380,
    hpPct: 0.2,
    atk: 162,
    atkPct: 0.2,
    def: 96,
    defPct: 0.22,
    spd: 15,
    critRate: 0.15,
    critDmg: 0.34,
    lifesteal: 0.12,
  },
};

function pickWeightedSubstat(
  exclude: Set<ArtifactStatKey>,
  rng: () => number,
): (typeof SUBSTAT_WEIGHTS)[number] | null {
  const pool = SUBSTAT_WEIGHTS.filter((item) => !exclude.has(item.stat));
  if (pool.length === 0) return null;
  const total = pool.reduce((sum, item) => sum + item.weight, 0);
  let ticket = rng() * total;
  for (const item of pool) {
    ticket -= item.weight;
    if (ticket <= 0) return item;
  }
  return pool[pool.length - 1];
}

let artifactSeq = 0;

export function createArtifactInstance(params: {
  setId: ArtifactSetId;
  slot?: ArtifactSlot;
  rarity: Rarity;
  rng?: () => number;
}): ArtifactInstance {
  const rng = params.rng ?? Math.random;
  const slot =
    params.slot ?? SLOTS[Math.floor(rng() * SLOTS.length) % SLOTS.length];
  const mainPool = ARTIFACT_SLOT_META[slot].mainPool;
  const mainStat =
    mainPool[Math.floor(rng() * mainPool.length) % mainPool.length];
  const mainValue = MAIN_BASE_BY_RARITY[params.rarity][mainStat];

  const subCount =
    params.rarity === 'SP' || params.rarity === 'SSR' ? 4 : params.rarity === 'SR' ? 3 : 2;
  const exclude = new Set<ArtifactStatKey>([mainStat]);
  const substats: ArtifactSubstat[] = [];

  for (let i = 0; i < subCount; i++) {
    const def = pickWeightedSubstat(exclude, rng);
    if (!def) break;
    exclude.add(def.stat);
    const raw = def.min + rng() * (def.max - def.min);
    const value = def.stat === 'spd' ? Math.round(raw) : Number(raw.toFixed(3));
    substats.push({ stat: def.stat, value, rolls: 1 });
  }

  artifactSeq += 1;
  const rand = Math.floor(rng() * 1_000_000).toString(36);
  return {
    id: `art_${Date.now().toString(36)}_${artifactSeq}_${rand}`,
    setId: params.setId,
    slot,
    rarity: params.rarity,
    level: 0,
    mainStat,
    mainValue,
    substats,
    locked: false,
    equippedBy: null,
  };
}
