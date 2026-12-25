import type { Faction, FactionDef, Rarity, ResonanceTier, SpiritRole, StarTier } from '@/types/game';

export const FACTION_ORDER: Faction[] = ['chiyao', 'cangqing', 'xuanming', 'shuangjin'];

export const FACTIONS: Record<Faction, FactionDef> = {
  chiyao: {
    id: 'chiyao',
    name: '赤曜',
    shortName: '赤',
    realmTitle: '南荒焚天',
    motto: '离火照九野，灼尽世间妄',
    color: '#E2583E',
    dimBg: 'rgba(226, 88, 62, 0.16)',
    counters: 'cangqing',
    counteredBy: 'shuangjin',
    glyph: '火',
  },
  cangqing: {
    id: 'cangqing',
    name: '苍青',
    shortName: '青',
    realmTitle: '东山灵韵',
    motto: '春木生万物，灵泽润长生',
    color: '#3CB885',
    dimBg: 'rgba(60, 184, 133, 0.16)',
    counters: 'xuanming',
    counteredBy: 'chiyao',
    glyph: '木',
  },
  xuanming: {
    id: 'xuanming',
    name: '玄冥',
    shortName: '玄',
    realmTitle: '北冥渊海',
    motto: '冥海藏太古，昼夜系一息',
    color: '#4C82D8',
    dimBg: 'rgba(76, 130, 216, 0.16)',
    counters: 'shuangjin',
    counteredBy: 'cangqing',
    glyph: '水',
  },
  shuangjin: {
    id: 'shuangjin',
    name: '霜金',
    shortName: '金',
    realmTitle: '西极昆仑',
    motto: '金戈镇昆仑，万古不屈魂',
    color: '#D9BA73',
    dimBg: 'rgba(217, 186, 115, 0.16)',
    counters: 'chiyao',
    counteredBy: 'xuanming',
    glyph: '金',
  },
};

export const RESONANCE_TIERS: Record<ResonanceTier['id'], ResonanceTier> = {
  '3': {
    id: '3',
    label: '三灵共鸣',
    hpPct: 0.1,
    atkPct: 0.1,
    spdFlat: 0,
    critRate: 0,
  },
  '3+2': {
    id: '3+2',
    label: '阴阳相生',
    hpPct: 0.15,
    atkPct: 0.15,
    spdFlat: 0,
    critRate: 0,
  },
  '4': {
    id: '4',
    label: '四象归宗',
    hpPct: 0.2,
    atkPct: 0.18,
    spdFlat: 6,
    critRate: 0,
  },
  '5': {
    id: '5',
    label: '太古五灵',
    hpPct: 0.28,
    atkPct: 0.25,
    spdFlat: 12,
    critRate: 0.08,
  },
};

export const RARITY_META: Record<
  Rarity,
  {
    label: string;
    color: string;
    glow: string;
    border: string;
    bg: string;
    baseMult: number;
    dupShards: number;
  }
> = {
  R: {
    label: 'R',
    color: '#7FB2E6',
    glow: 'rgba(93, 143, 191, 0.35)',
    border: 'rgba(93, 143, 191, 0.65)',
    bg: 'rgba(93, 143, 191, 0.14)',
    baseMult: 0.88,
    dupShards: 10,
  },
  SR: {
    label: 'SR',
    color: '#C28EFF',
    glow: 'rgba(166, 106, 232, 0.4)',
    border: 'rgba(166, 106, 232, 0.72)',
    bg: 'rgba(166, 106, 232, 0.16)',
    baseMult: 1.0,
    dupShards: 20,
  },
  SSR: {
    label: 'SSR',
    color: '#F6CF69',
    glow: 'rgba(244, 200, 93, 0.48)',
    border: 'rgba(244, 200, 93, 0.85)',
    bg: 'rgba(244, 200, 93, 0.18)',
    baseMult: 1.18,
    dupShards: 35,
  },
  SP: {
    label: 'SP',
    color: '#FFE6A8',
    glow: 'rgba(255, 162, 196, 0.55)',
    border: 'rgba(255, 224, 154, 0.95)',
    bg: 'linear-gradient(135deg, rgba(247,216,124,0.22), rgba(255,123,156,0.2), rgba(111,227,255,0.2))',
    baseMult: 1.32,
    dupShards: 50,
  },
};

export const ROLE_META: Record<SpiritRole, { label: string; short: string }> = {
  tank: { label: '盾卫', short: '盾' },
  warrior: { label: '战狂', short: '战' },
  mage: { label: '法灵', short: '法' },
  assassin: { label: '影袭', short: '影' },
  support: { label: '灵祝', short: '祝' },
};

export const STAR_META: Record<
  StarTier,
  { name: string; color: string; mult: number; shardCost: number }
> = {
  0: { name: '白星', color: '#E8E3D8', mult: 1.0, shardCost: 20 },
  1: { name: '蓝星', color: '#6FB4F5', mult: 1.15, shardCost: 35 },
  2: { name: '紫星', color: '#BA85FF', mult: 1.35, shardCost: 60 },
  3: { name: '金星', color: '#F4C85D', mult: 1.62, shardCost: 90 },
  4: { name: '红星', color: '#E85345', mult: 1.95, shardCost: 130 },
  5: { name: '彩星', color: '#7AEBFF', mult: 2.38, shardCost: 0 },
};

export const FACTION_COUNTER_BONUS = 1.25;
