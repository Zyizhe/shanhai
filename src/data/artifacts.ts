import type { ArtifactSetDef, ArtifactSetId, ArtifactSlot, ArtifactStatKey } from '@/types/game';

export const ARTIFACT_SETS: ArtifactSetDef[] = [
  {
    id: 'xuanyuan',
    name: '轩辕剑魄',
    shortName: '轩辕',
    rarityHint: '输出 · 爆发',
    accentColor: '#F4C85D',
    glyph: '剑',
    twoPieceLabel: '攻击 +18%',
    fourPieceLabel: '暴击时无视目标 25% 防御力，且伤害额外 +15%',
    twoPieceBonus: { atkPct: 0.18 },
    fourPieceTag: 'ignore_def_on_crit',
  },
  {
    id: 'nvwa',
    name: '女娲补天石',
    shortName: '女娲',
    rarityHint: '灵祝 · 续航',
    accentColor: '#48C99A',
    glyph: '石',
    twoPieceLabel: '生命 +20%',
    fourPieceLabel: '治疗效果与护盾量提升 +30%，开局自带 12% 生命护盾',
    twoPieceBonus: { hpPct: 0.2 },
    fourPieceTag: 'heal_shield_boost',
  },
  {
    id: 'donghuang',
    name: '东皇太一钟',
    shortName: '东皇',
    rarityHint: '先手 · 急速',
    accentColor: '#75A6FF',
    glyph: '钟',
    twoPieceLabel: '速度 +16',
    fourPieceLabel: '开局额外获得 25 点能量，大招伤害 +22%',
    twoPieceBonus: { spd: 16 },
    fourPieceTag: 'start_energy_ult',
  },
  {
    id: 'shennong',
    name: '神农百草鼎',
    shortName: '神农',
    rarityHint: '战狂 · 吸血',
    accentColor: '#98D46B',
    glyph: '鼎',
    twoPieceLabel: '吸血 +12%',
    fourPieceLabel: '生命高于 50% 时增伤 +20%；低于 50% 时吸血翻倍',
    twoPieceBonus: { lifesteal: 0.12 },
    fourPieceTag: 'low_hp_lifesteal',
  },
  {
    id: 'hundun',
    name: '混沌噬魂珠',
    shortName: '混沌',
    rarityHint: '刺客 · 暴伤',
    accentColor: '#B87BFF',
    glyph: '珠',
    twoPieceLabel: '暴击率 +14%',
    fourPieceLabel: '暴击伤害 +45%，击败敌人回复 20% 生命与 20 能量',
    twoPieceBonus: { critRate: 0.14 },
    fourPieceTag: 'execute_sustain',
  },
  {
    id: 'pangu',
    name: '盘古玄铁甲',
    shortName: '盘古',
    rarityHint: '盾卫 · 反伤',
    accentColor: '#D9BA73',
    glyph: '甲',
    twoPieceLabel: '防御 +26%',
    fourPieceLabel: '受到伤害降低 18%，受击时反弹 12% 真实伤害',
    twoPieceBonus: { defPct: 0.26 },
    fourPieceTag: 'damage_reduce_reflect',
  },
];

export const ARTIFACT_SET_MAP: Record<ArtifactSetId, ArtifactSetDef> = Object.fromEntries(
  ARTIFACT_SETS.map((s) => [s.id, s]),
) as Record<ArtifactSetId, ArtifactSetDef>;

export const ARTIFACT_SLOT_META: Record<ArtifactSlot, { label: string; mainPool: ArtifactStatKey[] }> = {
  seal: { label: '印玺', mainPool: ['hp'] },
  blade: { label: '灵锋', mainPool: ['atk'] },
  armor: { label: '玄甲', mainPool: ['def', 'hpPct'] },
  jade: { label: '玉佩', mainPool: ['atkPct', 'critRate', 'critDmg', 'spd'] },
};

export const ARTIFACT_STAT_LABELS: Record<ArtifactStatKey, { label: string; isPct: boolean }> = {
  hp: { label: '生命', isPct: false },
  hpPct: { label: '生命%', isPct: true },
  atk: { label: '攻击', isPct: false },
  atkPct: { label: '攻击%', isPct: true },
  def: { label: '防御', isPct: false },
  defPct: { label: '防御%', isPct: true },
  spd: { label: '急速', isPct: false },
  critRate: { label: '暴击率', isPct: true },
  critDmg: { label: '暴伤', isPct: true },
  lifesteal: { label: '吸血', isPct: true },
};

export const SUBSTAT_WEIGHTS: { stat: ArtifactStatKey; weight: number; min: number; max: number }[] = [
  { stat: 'atkPct', weight: 20, min: 0.03, max: 0.07 },
  { stat: 'hpPct', weight: 20, min: 0.03, max: 0.07 },
  { stat: 'critRate', weight: 15, min: 0.025, max: 0.06 },
  { stat: 'critDmg', weight: 15, min: 0.05, max: 0.12 },
  { stat: 'spd', weight: 12, min: 2, max: 6 },
  { stat: 'lifesteal', weight: 10, min: 0.02, max: 0.05 },
  { stat: 'defPct', weight: 8, min: 0.04, max: 0.08 },
];
