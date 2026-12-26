import { SPIRIT_MAP } from '@/data/spirits';
import {
  calcFactionResonance,
  calcSpiritStats,
  calcVipTier,
  formatNumber,
} from '@/engine/formulas';
import type { SaveData } from '@/types/game';

export type LeaderboardType = 'power' | 'campaign' | 'tower' | 'whale';

export interface RivalProfile {
  id: string;
  name: string;
  title: string;
  spiritId: string;
  vipLevel: number;
  power: number;
  maxClearedStage: number; // 1..100
  highestFloor: number;    // 3..95
  simulatedRmb: number;    // 6..64800
}

export interface LeaderboardRow {
  id: string;
  rank: number;
  name: string;
  title: string;
  spiritId: string;
  vipLevel: number;
  isPlayer: boolean;
  value: number;
  displayValue: string;
  sublabel: string;
}

export interface LeaderboardResult {
  board: LeaderboardType;
  rows: LeaderboardRow[];
  playerRank: number;
  playerRow: LeaderboardRow;
  nextRivalGap: number | null;
  nextRivalGapText: string;
  nextRivalName: string | null;
}

export interface FlashDealDef {
  id: string;
  name: string;
  subtitle: string;
  originalPriceRmb: number;
  discountLabel: string;
  vipExp: number;
  accentColor: string;
  reasonHint: 'defeat' | 'boss_clear' | 'any';
  rewards: {
    jade: number;
    summonTicket: number;
    breakStone: number;
    copper: number;
  };
}

export const RIVAL_PROFILES: RivalProfile[] = [
  {
    id: 'rival_01',
    name: '氪穿青丘',
    title: '鸿蒙至臻神豪',
    spiritId: 'zhulong',
    vipLevel: 15,
    power: 680000,
    maxClearedStage: 100,
    highestFloor: 95,
    simulatedRmb: 64800,
  },
  {
    id: 'rival_02',
    name: '榜一是俺小号',
    title: '诸天金主',
    spiritId: 'zhurong',
    vipLevel: 14,
    power: 540000,
    maxClearedStage: 96,
    highestFloor: 88,
    simulatedRmb: 38800,
  },
  {
    id: 'rival_03',
    name: '空气银行行长',
    title: '天道财神',
    spiritId: 'jumang',
    vipLevel: 13,
    power: 435000,
    maxClearedStage: 90,
    highestFloor: 81,
    simulatedRmb: 28800,
  },
  {
    id: 'rival_04',
    name: '微氪三万',
    title: '山海圣主',
    spiritId: 'fenghuang',
    vipLevel: 12,
    power: 342000,
    maxClearedStage: 84,
    highestFloor: 74,
    simulatedRmb: 19800,
  },
  {
    id: 'rival_05',
    name: '烛龙本命',
    title: '虚空首富',
    spiritId: 'kunpeng',
    vipLevel: 11,
    power: 268000,
    maxClearedStage: 77,
    highestFloor: 68,
    simulatedRmb: 12800,
  },
  {
    id: 'rival_06',
    name: '十连双金王',
    title: '万兽之主',
    spiritId: 'jiuweihu',
    vipLevel: 10,
    power: 212000,
    maxClearedStage: 70,
    highestFloor: 61,
    simulatedRmb: 8800,
  },
  {
    id: 'rival_07',
    name: '不周山钉子户',
    title: '太古尊者',
    spiritId: 'xingtian',
    vipLevel: 9,
    power: 168000,
    maxClearedStage: 63,
    highestFloor: 55,
    simulatedRmb: 5200,
  },
  {
    id: 'rival_08',
    name: '欧气吸尘器',
    title: '云端神豪',
    spiritId: 'baize',
    vipLevel: 8,
    power: 132000,
    maxClearedStage: 56,
    highestFloor: 48,
    simulatedRmb: 3280,
  },
  {
    id: 'rival_09',
    name: '桃源富婆',
    title: '北冥行尊',
    spiritId: 'xiangliu',
    vipLevel: 7,
    power: 102000,
    maxClearedStage: 49,
    highestFloor: 42,
    simulatedRmb: 1980,
  },
  {
    id: 'rival_10',
    name: '算命说今出SP',
    title: '空气黑卡初阶',
    spiritId: 'bifang',
    vipLevel: 6,
    power: 78000,
    maxClearedStage: 42,
    highestFloor: 36,
    simulatedRmb: 1280,
  },
  {
    id: 'rival_11',
    name: '昆仑散修',
    title: '昆仑客卿',
    spiritId: 'luwu',
    vipLevel: 5,
    power: 60000,
    maxClearedStage: 35,
    highestFloor: 30,
    simulatedRmb: 648,
  },
  {
    id: 'rival_12',
    name: '保底专业户',
    title: '南荒火使',
    spiritId: 'yinglong',
    vipLevel: 4,
    power: 46000,
    maxClearedStage: 29,
    highestFloor: 25,
    simulatedRmb: 328,
  },
  {
    id: 'rival_13',
    name: '存玉仓鼠',
    title: '青丘贵宾',
    spiritId: 'chongming',
    vipLevel: 3,
    power: 35000,
    maxClearedStage: 24,
    highestFloor: 20,
    simulatedRmb: 198,
  },
  {
    id: 'rival_14',
    name: '白嫖之神',
    title: '山海游士',
    spiritId: 'dangkang',
    vipLevel: 2,
    power: 26500,
    maxClearedStage: 19,
    highestFloor: 16,
    simulatedRmb: 98,
  },
  {
    id: 'rival_15',
    name: '月卡战神',
    title: '山海游士',
    spiritId: 'zouwu',
    vipLevel: 2,
    power: 20000,
    maxClearedStage: 15,
    highestFloor: 12,
    simulatedRmb: 30,
  },
  {
    id: 'rival_16',
    name: '摸鱼御灵师',
    title: '灵符学徒',
    spiritId: 'xingxing',
    vipLevel: 1,
    power: 15000,
    maxClearedStage: 11,
    highestFloor: 9,
    simulatedRmb: 18,
  },
  {
    id: 'rival_17',
    name: '非酋护体',
    title: '灵符学徒',
    spiritId: 'fuzhu',
    vipLevel: 1,
    power: 11200,
    maxClearedStage: 8,
    highestFloor: 6,
    simulatedRmb: 6,
  },
  {
    id: 'rival_18',
    name: '刚学会抽卡',
    title: '布衣行者',
    spiritId: 'lushu',
    vipLevel: 0,
    power: 8000,
    maxClearedStage: 5,
    highestFloor: 3,
    simulatedRmb: 6,
  },
];

export const WORSHIP_DANMAKU: string[] = [
  '大佬求抱大腿！',
  '刚充完 648 就看大佬又出双 SP 了',
  '榜一大哥这是把空气银行搬空了吧',
  '这战力不周山都要被踩塌了',
  '听说膜拜一下明天十连必出红',
  '微氪三万大哥表示甘拜下风',
  '求问这阵容前排玄龟喝了几缸灵泉',
  '实付 ¥0 却打出了百万充值的气势',
  '九尾狐看了连夜发朋友圈炫耀',
  '这才是真正的八荒白嫖天帝',
  '守关妖王已提交辞呈，勿念',
  '请问空气黑卡哪里办？在线等挺急的',
  '全服连夜凑份子给大佬端茶倒水',
  '前排蹭欧气，吸一口少走十年弯路',
  '这推图速度坐的是鲲鹏头等舱吧',
  '建议把榜单改名叫大佬和他的十七个背景板',
];

export const FLASH_DEALS: FlashDealDef[] = [
  {
    id: 'flash_comeback_30',
    name: '¥30 破阵逆袭奇遇礼',
    subtitle: '1280% 超值 · 实付 ¥0，专为逆风翻盘而设',
    originalPriceRmb: 30,
    discountLabel: '1280% 超值',
    vipExp: 300,
    accentColor: '#C62F24',
    reasonHint: 'defeat',
    rewards: {
      jade: 3280,
      summonTicket: 12,
      breakStone: 60,
      copper: 180000,
    },
  },
  {
    id: 'flash_breakthrough_68',
    name: '¥68 尊享突破天降礼',
    subtitle: '1500% 超值 · 实付 ¥0，首领破关特批补贴',
    originalPriceRmb: 68,
    discountLabel: '1500% 超值',
    vipExp: 680,
    accentColor: '#8A5C0C',
    reasonHint: 'boss_clear',
    rewards: {
      jade: 6880,
      summonTicket: 24,
      breakStone: 150,
      copper: 420000,
    },
  },
  {
    id: 'flash_emperor_98',
    name: '¥98 太古豪侠特惠礼',
    subtitle: '1880% 超值 · 实付 ¥0，黑卡经理含泪放行',
    originalPriceRmb: 98,
    discountLabel: '1880% 超值',
    vipExp: 980,
    accentColor: '#5B337A',
    reasonHint: 'any',
    rewards: {
      jade: 10800,
      summonTicket: 36,
      breakStone: 260,
      copper: 880000,
    },
  },
];

export const FLASH_DEAL_MAP: Record<string, FlashDealDef> = Object.fromEntries(
  FLASH_DEALS.map((d) => [d.id, d]),
);

export function getFlashDealById(dealId: string): FlashDealDef | undefined {
  return FLASH_DEAL_MAP[dealId];
}

export function formatStageCode(globalStage: number): string {
  const safe = Math.max(0, Math.min(100, Math.floor(globalStage)));
  if (safe <= 0) return '未破关';
  const ch = Math.ceil(safe / 10);
  const st = ((safe - 1) % 10) + 1;
  return `${ch}-${st}`;
}

function calcPlayerPower(save: SaveData): number {
  const activeIds = save.formation.slots.filter(
    (id): id is string => Boolean(id && save.spirits[id] && SPIRIT_MAP[id]),
  );
  const factions = activeIds.map((id) => SPIRIT_MAP[id].faction);
  const resonance = calcFactionResonance(factions);
  let totalPower = 0;

  for (const id of activeIds) {
    const def = SPIRIT_MAP[id];
    const inst = save.spirits[id];
    const arts = Object.values(inst.equippedArtifacts)
      .filter((aid): aid is string => Boolean(aid && save.artifacts[aid]))
      .map((aid) => save.artifacts[aid]);
    totalPower += calcSpiritStats(def, inst, arts, resonance).power;
  }
  return totalPower;
}

function resolvePlayerAvatar(save: SaveData): string {
  const deployed = save.formation.slots.find(
    (id): id is string => Boolean(id && save.spirits[id] && SPIRIT_MAP[id]),
  );
  if (deployed) return deployed;
  const firstOwned = Object.keys(save.spirits).find((id) => Boolean(SPIRIT_MAP[id]));
  return firstOwned ?? 'jiuweihu';
}

function extractMetric(
  entry: Pick<RivalProfile, 'power' | 'maxClearedStage' | 'highestFloor' | 'simulatedRmb'>,
  board: LeaderboardType,
): { value: number; displayValue: string; sublabel: string } {
  switch (board) {
    case 'power':
      return {
        value: entry.power,
        displayValue: formatNumber(entry.power),
        sublabel: '综合战力',
      };
    case 'campaign':
      return {
        value: entry.maxClearedStage,
        displayValue: formatStageCode(entry.maxClearedStage),
        sublabel:
          entry.maxClearedStage > 0
            ? `第 ${entry.maxClearedStage} 关`
            : '尚未破关',
      };
    case 'tower':
      return {
        value: entry.highestFloor,
        displayValue: `${entry.highestFloor} 层`,
        sublabel: '不周山极境',
      };
    case 'whale':
      return {
        value: entry.simulatedRmb,
        displayValue: `¥${formatNumber(entry.simulatedRmb)}`,
        sublabel: '实付 ¥0 记账',
      };
  }
}

export function buildLeaderboard(
  save: SaveData,
  board: LeaderboardType,
): LeaderboardResult {
  const vip = calcVipTier(save.mall.totalSimulatedRmb);
  const playerStats = {
    power: calcPlayerPower(save),
    maxClearedStage: save.campaign.maxClearedStage,
    highestFloor: save.tower.highestFloor,
    simulatedRmb: save.mall.totalSimulatedRmb,
  };

  type RawEntry = {
    id: string;
    name: string;
    title: string;
    spiritId: string;
    vipLevel: number;
    isPlayer: boolean;
    value: number;
    displayValue: string;
    sublabel: string;
  };

  const combined: RawEntry[] = RIVAL_PROFILES.map((rival) => {
    const metric = extractMetric(rival, board);
    return {
      id: rival.id,
      name: rival.name,
      title: rival.title,
      spiritId: rival.spiritId,
      vipLevel: rival.vipLevel,
      isPlayer: false,
      ...metric,
    };
  });

  const playerMetric = extractMetric(playerStats, board);
  combined.push({
    id: '__player__',
    name: save.player.name || '山海行者',
    title: vip.titleFrame,
    spiritId: resolvePlayerAvatar(save),
    vipLevel: vip.level,
    isPlayer: true,
    ...playerMetric,
  });

  combined.sort((a, b) => {
    if (b.value !== a.value) return b.value - a.value;
    if (a.isPlayer !== b.isPlayer) return a.isPlayer ? -1 : 1;
    return a.name.localeCompare(b.name, 'zh-CN');
  });

  const rows: LeaderboardRow[] = combined.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
  }));

  const playerIdx = rows.findIndex((r) => r.isPlayer);
  const playerRow = rows[playerIdx];
  const playerRank = playerRow.rank;

  if (playerIdx <= 0) {
    return {
      board,
      rows,
      playerRank: 1,
      playerRow,
      nextRivalGap: null,
      nextRivalGapText: '已登顶八荒榜首，全服修士俯首膜拜！',
      nextRivalName: null,
    };
  }

  const prevRow = rows[playerIdx - 1];
  const gap = Math.max(0, prevRow.value - playerRow.value);
  let nextRivalGapText = '';
  if (board === 'power') {
    nextRivalGapText = `距上一名仅差 ${formatNumber(gap)} 战力`;
  } else if (board === 'campaign') {
    nextRivalGapText = `距上一名仅差 ${gap} 关`;
  } else if (board === 'tower') {
    nextRivalGapText = `距上一名仅差 ${gap} 层`;
  } else {
    nextRivalGapText = `距上一名仅差 ¥${formatNumber(gap)}`;
  }

  return {
    board,
    rows,
    playerRank,
    playerRow,
    nextRivalGap: gap,
    nextRivalGapText,
    nextRivalName: prevRow.name,
  };
}
