import { GM_RATE_PRESETS, GACHA_POOLS } from '@/data/gacha';
import { RARITY_META } from '@/data/factions';
import { SPIRITS_BY_RARITY, SPIRIT_MAP } from '@/data/spirits';
import type { GachaPoolId, Rarity, SaveData } from '@/types/game';

export interface SummonPullOutcome {
  spiritId: string;
  rarity: Rarity;
  isNew: boolean;
  shardsGained: number;
  pullIndex: number; // 1-based index within batch
}

export interface RollSummonInput {
  poolId: GachaPoolId;
  count: 1 | 10;
  currentPity: number;
  wishlistSpiritId: string | null;
  gmMode: boolean;
  gmRatePreset: SaveData['settings']['gmRatePreset'];
  ownedSpiritIds: string[];
  rng?: () => number;
}

export interface RollSummonOutput {
  results: SummonPullOutcome[];
  nextPity: number;
  highestRarity: Rarity;
}

const RARITY_RANK: Record<Rarity, number> = {
  R: 0,
  SR: 1,
  SSR: 2,
  SP: 3,
};

function pickRarity(
  poolId: GachaPoolId,
  pityAfterThisPull: number,
  gmMode: boolean,
  gmRatePreset: SaveData['settings']['gmRatePreset'],
  rng: () => number,
): Rarity {
  const pool = GACHA_POOLS[poolId];
  if (pityAfterThisPull >= pool.hardPity) {
    const spShare = pool.rates.SP / Math.max(0.0001, pool.rates.SP + pool.rates.SSR);
    return rng() < spShare ? 'SP' : 'SSR';
  }

  let spRate = pool.rates.SP;
  let ssrRate = pool.rates.SSR;
  let srRate = pool.rates.SR;

  if (gmMode && gmRatePreset !== 'normal') {
    const preset = GM_RATE_PRESETS[gmRatePreset];
    spRate = preset.sp;
    ssrRate = preset.ssr;
    srRate = preset.sr;
  }

  // 软保底：自第 softPityStart + 1 抽起每抽 SSR+SP 概率递增
  if (pityAfterThisPull > pool.softPityStart) {
    const extraSteps = pityAfterThisPull - pool.softPityStart;
    const boost = extraSteps * pool.softPityStep;
    const spWeight = spRate / Math.max(0.0001, spRate + ssrRate);
    spRate += boost * spWeight;
    ssrRate += boost * (1 - spWeight);
  }

  const r = rng();
  if (r < spRate) return 'SP';
  if (r < spRate + ssrRate) return 'SSR';
  if (r < spRate + ssrRate + srRate) return 'SR';
  return 'R';
}

function pickSpiritForRarity(
  poolId: GachaPoolId,
  rarity: Rarity,
  wishlistSpiritId: string | null,
  rng: () => number,
): string {
  const pool = GACHA_POOLS[poolId];
  const candidates = SPIRITS_BY_RARITY[rarity];
  if (candidates.length === 0) return SPIRITS_BY_RARITY.R[0].id;

  // 限定 UP 池出 SP 时，55% 概率指向当期 UP 神兽
  if (
    poolId === 'limited_up' &&
    rarity === 'SP' &&
    pool.featuredSpiritId &&
    SPIRIT_MAP[pool.featuredSpiritId]?.rarity === 'SP' &&
    rng() < 0.55
  ) {
    return pool.featuredSpiritId;
  }

  // 心愿单在命中对应稀有度时 45% 权重直出
  if (
    wishlistSpiritId &&
    SPIRIT_MAP[wishlistSpiritId]?.rarity === rarity &&
    rng() < 0.45
  ) {
    return wishlistSpiritId;
  }

  return candidates[Math.floor(rng() * candidates.length) % candidates.length].id;
}

export function rollSummon(input: RollSummonInput): RollSummonOutput {
  const rng = input.rng ?? Math.random;
  const seen = new Set(input.ownedSpiritIds);
  let pity = input.currentPity;
  const results: SummonPullOutcome[] = [];
  let highestRarity: Rarity = 'R';

  for (let i = 0; i < input.count; i++) {
    pity += 1;
    let rarity = pickRarity(
      input.poolId,
      pity,
      input.gmMode,
      input.gmRatePreset,
      rng,
    );

    // 十连保底：前 9 抽全是 R 时，第 10 抽保底升级为 SR
    if (
      input.count === 10 &&
      i === 9 &&
      rarity === 'R' &&
      results.every((item) => item.rarity === 'R')
    ) {
      rarity = 'SR';
    }

    if (rarity === 'SSR' || rarity === 'SP') {
      pity = 0;
    }

    const spiritId = pickSpiritForRarity(
      input.poolId,
      rarity,
      input.wishlistSpiritId,
      rng,
    );
    const isNew = !seen.has(spiritId);
    seen.add(spiritId);
    const shardsGained = isNew ? 0 : RARITY_META[rarity].dupShards;

    if (RARITY_RANK[rarity] > RARITY_RANK[highestRarity]) {
      highestRarity = rarity;
    }

    results.push({
      spiritId,
      rarity,
      isNew,
      shardsGained,
      pullIndex: i + 1,
    });
  }

  return {
    results,
    nextPity: pity,
    highestRarity,
  };
}

export function getCodexRewardJade(rarity: Rarity): number {
  switch (rarity) {
    case 'SP':
      return 388;
    case 'SSR':
      return 200;
    case 'SR':
    case 'R':
    default:
      return 100;
  }
}
