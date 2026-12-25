import type { ChapterDef, EnemyTemplate, Faction, StageDef, StarTier } from '@/types/game';
import { SPIRITS } from './spirits';

export const CHAPTERS: ChapterDef[] = [
  { index: 1, name: '青丘古泽', subtitle: '东山雾起，狐火初燃', factionBias: 'cangqing', ambientColor: '#255E4A', description: '迷雾笼罩的古老泽国，九尾狐的清铃声回荡山谷。' },
  { index: 2, name: '东山灵麓', subtitle: '建木生风，百兽朝春', factionBias: 'cangqing', ambientColor: '#1E5448', description: '句芒巡游的青翠岭脉，灵气充沛而妖邪暗伏。' },
  { index: 3, name: '丹穴炎谷', subtitle: '赤羽掠空，五德鸣霄', factionBias: 'chiyao', ambientColor: '#69281D', description: '终年流淌金色岩浆的峡谷，凤凰曾于此地浴火重生。' },
  { index: 4, name: '南荒离火', subtitle: '烈阳焚天，古神执矩', factionBias: 'chiyao', ambientColor: '#7A2D18', description: '祝融南明离火覆盖的焦土，唯有强者方能渡越。' },
  { index: 5, name: '敖岸寒渊', subtitle: '四角白鹿，朔雪连天', factionBias: 'shuangjin', ambientColor: '#3A4A5E', description: '夫诸踏水成冰之渊，骤降寒潮令行军寸步难行。' },
  { index: 6, name: '昆仑天阶', subtitle: '帝之下都，虎尾镇关', factionBias: 'shuangjin', ambientColor: '#5B4925', description: '通往天庭的九重石阶，陆吾与白泽守望万里关山。' },
  { index: 7, name: '常羊古战', subtitle: '断首不屈，干戚鸣风', factionBias: 'shuangjin', ambientColor: '#563928', description: '上古神战遗址，战意凝聚成风暴经久不散。' },
  { index: 8, name: '北冥沧溟', subtitle: '鲲游万仞，鹏击九天', factionBias: 'xuanming', ambientColor: '#1E3A66', description: '深不可测的北极幽海，风暴之下潜藏远古巨灵。' },
  { index: 9, name: '钟山永夜', subtitle: '瞑晦视明，极光裂穹', factionBias: 'xuanming', ambientColor: '#242556', description: '烛龙一呼吸便是四季轮转，昼夜在此失去了边界。' },
  { index: 10, name: '归墟不周', subtitle: '八荒终点，太古终焉', factionBias: 'xuanming', ambientColor: '#351D3F', description: '万水归流之所，天柱残骸耸立，静候执符之人破局。' },
];

const STAGE_SUFFIXES = ['外围', '迷津', '古碑', '断崖', '关隘', '幽潭', '残台', '云脊', '祭坛', '天渊'];

const spiritsByFaction: Record<Faction, string[]> = {
  chiyao: SPIRITS.filter((s) => s.faction === 'chiyao').map((s) => s.id),
  cangqing: SPIRITS.filter((s) => s.faction === 'cangqing').map((s) => s.id),
  xuanming: SPIRITS.filter((s) => s.faction === 'xuanming').map((s) => s.id),
  shuangjin: SPIRITS.filter((s) => s.faction === 'shuangjin').map((s) => s.id),
};

const allSpiritIds = SPIRITS.map((s) => s.id);
const NON_SP_SPIRITS = SPIRITS.filter((s) => s.rarity !== 'SP').map((s) => s.id);
const EARLY_SPIRITS = SPIRITS.filter((s) => s.rarity === 'R' || s.rarity === 'SR').map((s) => s.id);

function pickEnemyPool(faction: Faction, globalStage: number, isBoss: boolean): string[] {
  if (globalStage <= 4 && !isBoss) {
    const factionEarly = SPIRITS.filter(
      (s) => s.faction === faction && (s.rarity === 'R' || s.rarity === 'SR') && s.id !== 'dangkang',
    ).map((s) => s.id);
    const pool = [...factionEarly];
    const earlyNoHeal = EARLY_SPIRITS.filter((id) => id !== 'dangkang');
    let idx = globalStage;
    while (pool.length < 5 && pool.length < earlyNoHeal.length) {
      const candidate = earlyNoHeal[idx % earlyNoHeal.length];
      if (!pool.includes(candidate)) pool.push(candidate);
      idx += 1;
    }
    return pool;
  }

  if (globalStage <= 20 && !isBoss) {
    const pool = SPIRITS.filter((s) => s.faction === faction && s.rarity !== 'SP').map((s) => s.id);
    const fallback = NON_SP_SPIRITS[(globalStage * 7) % NON_SP_SPIRITS.length];
    if (!pool.includes(fallback)) pool.push(fallback);
    return pool;
  }

  const pool = [...spiritsByFaction[faction]];
  const fallback = allSpiritIds[(globalStage * 7) % allSpiritIds.length];
  if (!pool.includes(fallback)) pool.push(fallback);
  return pool;
}

export const STAGES: StageDef[] = (() => {
  const list: StageDef[] = [];
  for (let ch = 1; ch <= 10; ch++) {
    const chapter = CHAPTERS[ch - 1];
    for (let st = 1; st <= 10; st++) {
      const globalStage = (ch - 1) * 10 + st;
      const isBoss = st === 10;
      const isElite = st === 5;
      const baseLevel = Math.min(240, Math.round(1 + (globalStage - 1) * 2.15));
      const breakTier = Math.floor(baseLevel / 20);
      const starTier = Math.min(5, Math.floor((globalStage - 1) / 18)) as StarTier;
      const pool = pickEnemyPool(chapter.factionBias, globalStage, isBoss);

      const enemies: EnemyTemplate[] = Array.from({ length: 5 }, (_, slot) => {
        const spiritId = pool[(globalStage + slot * 3) % pool.length];
        const bossSlot = isBoss && slot === 0;
        const eliteSlot = isElite && slot === 0;
        const normalScale =
          globalStage <= 10
            ? Number((0.72 + (globalStage - 1) * 0.018).toFixed(3))
            : Number((0.88 + (globalStage / 100) * 0.2).toFixed(3));
        return {
          spiritId,
          level: bossSlot ? baseLevel + 6 : eliteSlot ? baseLevel + 3 : baseLevel,
          breakTier,
          starTier: bossSlot ? (Math.min(5, starTier + 1) as StarTier) : starTier,
          slot,
          isBoss: bossSlot || eliteSlot,
          powerScale: bossSlot
            ? globalStage <= 10
              ? 1.35
              : 1.45
            : eliteSlot
              ? globalStage <= 10
                ? 1.15
                : 1.2
              : normalScale,
        };
      });

      const recommendedPower = Math.round(
        4800 * Math.pow(1.072, globalStage - 1) * (isBoss ? 1.28 : isElite ? 1.12 : 1),
      );

      list.push({
        globalStage,
        chapterIndex: ch,
        stageIndex: st,
        name: `${chapter.name}·${STAGE_SUFFIXES[st - 1]}`,
        isElite,
        isBoss,
        recommendedPower,
        firstClearJade: isBoss ? 300 : isElite ? 120 : 50,
        firstClearTickets: isBoss ? 3 : isElite ? 1 : 0,
        firstClearCopper: Math.round(2500 * Math.pow(1.06, globalStage - 1)),
        enemies,
      });
    }
  }
  return list;
})();

export function getStageDef(globalStage: number): StageDef {
  const clamped = Math.max(1, Math.min(STAGES.length, Math.floor(globalStage)));
  return STAGES[clamped - 1];
}

export function getTowerFloorConfig(floor: number): {
  floor: number;
  recommendedPower: number;
  rewardJade: number;
  rewardBreakStone: number;
  enemies: EnemyTemplate[];
} {
  const safeFloor = Math.max(1, Math.floor(floor));
  const isBoss = safeFloor % 5 === 0;
  const level = Math.min(300, Math.round(5 + safeFloor * 2.5));
  const breakTier = Math.floor(level / 20);
  const starTier = Math.min(5, Math.floor(safeFloor / 15)) as StarTier;
  const pool =
    safeFloor <= 4
      ? EARLY_SPIRITS.filter((id) => id !== 'dangkang')
      : safeFloor <= 9
        ? NON_SP_SPIRITS
        : allSpiritIds;
  const normalScale = Number((0.68 + Math.min(0.42, (safeFloor - 1) * 0.025)).toFixed(3));
  const bossScale = Number((1.05 + Math.min(0.45, safeFloor * 0.02)).toFixed(3));
  const enemies: EnemyTemplate[] = Array.from({ length: 5 }, (_, slot) => ({
    spiritId: pool[(safeFloor * 5 + slot * 3) % pool.length],
    level: isBoss && slot === 0 ? level + 5 : level,
    breakTier,
    starTier,
    slot,
    isBoss: isBoss && slot === 0,
    powerScale: isBoss && slot === 0 ? bossScale : normalScale,
  }));

  return {
    floor: safeFloor,
    recommendedPower: Math.round(6200 * Math.pow(1.09, safeFloor - 1)),
    rewardJade: isBoss ? 180 : 60,
    rewardBreakStone: isBoss ? 40 : 12,
    enemies,
  };
}
