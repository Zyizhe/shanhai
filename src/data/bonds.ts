export interface BondStatBonus {
  atkPct?: number;
  hpPct?: number;
  critRate?: number;
  critDmg?: number;
  spdFlat?: number;
  healPct?: number;
  dmgReducePct?: number;
  enemyDefBreakPct?: number;
}

export interface BondDef {
  id: string;
  name: string;
  tagline: string;
  classicNote: string;
  requiredSpiritIds: string[];
  mode: 'all' | 'pair_any';
  optionalSpiritIds?: string[];
  accentColor: string;
  statBonus: BondStatBonus;
  comboDesc: string;
}

export const BONDS: BondDef[] = [
  {
    id: 'zhuye_fentian',
    name: '昼夜焚天',
    tagline: '一瞑一视裁昼夜，南明离火逐极光',
    classicNote:
      '《大荒北经》载烛龙瞑晦视明，《海外南经》载祝融乘两龙司火；极光与离火同耀，昼夜皆为战阵。',
    requiredSpiritIds: ['zhulong', 'zhurong'],
    mode: 'all',
    accentColor: '#C62F24',
    statBonus: { atkPct: 0.12 },
    comboDesc:
      '祝融释放大招后，若烛龙存活，烛龙立即回能 +30 并对最高攻击敌人释放极光连携追击（110% 烛龙攻击）。',
  },
  {
    id: 'chiqing_shuangjue',
    name: '赤青双绝',
    tagline: '青丘妖焰牵五采，狐火涅槃两相映',
    classicNote:
      '《南山经》同卷载青丘九尾狐与丹穴凤皇；一曳青烟惑心火，一扬五采烈羽焰。',
    requiredSpiritIds: ['jiuweihu', 'fenghuang'],
    mode: 'all',
    accentColor: '#C45326',
    statBonus: { critRate: 0.1 },
    comboDesc:
      '青丘九尾狐释放大招时，若凤凰存活，凤凰立即追射灼炎羽箭（115% 凤凰攻击并附加 1 层灼烧）。',
  },
  {
    id: 'kunlun_buqu',
    name: '昆仑不屈',
    tagline: '司神横关镇帝都，常羊战意永不伏',
    classicNote:
      '陆吾司管昆仑帝之下都，刑天操干戚舞于常羊；铁壁镇关与无畏战意共铸不屈之阵。',
    requiredSpiritIds: ['xingtian', 'luwu'],
    mode: 'all',
    accentColor: '#9E6E14',
    statBonus: { hpPct: 0.14 },
    comboDesc:
      '陆吾释放大招开嘲讽护盾时，若刑天存活，刑天立即回能 +20 并获得 5 秒狂战攻速提升。',
  },
  {
    id: 'dongshan_fengrang',
    name: '东山丰穰',
    tagline: '建木春风催灵谷，瑞兽鸣处天下穰',
    classicNote:
      '《海外东经》句芒乘龙掌生发，《东山经》当康自鸣则大穰；春木护生，愈守愈坚。',
    requiredSpiritIds: ['jumang', 'dangkang'],
    mode: 'all',
    accentColor: '#1C634D',
    statBonus: { healPct: 0.22, dmgReducePct: 0.08 },
    comboDesc:
      '当康释放大招治疗时，若句芒存活，额外为血量最低友军附加「春木护盾」（18% 当康最大生命）。',
  },
  {
    id: 'cangming_leinu',
    name: '沧溟雷怒',
    tagline: '北冥垂翼掀沧浪，蓄水应龙引九雷',
    classicNote:
      '鲲鹏起自北冥垂天振翼，应龙蓄水唤雷斩蚩尤；沧溟惊涛挟九霄雷电席卷前阵。',
    requiredSpiritIds: ['kunpeng', 'yinglong'],
    mode: 'all',
    accentColor: '#1B4163',
    statBonus: { spdFlat: 10 },
    comboDesc:
      '鲲鹏大招化鹏击飞时，若应龙存活，应龙引落感电连携雷击（105% 应龙攻击）打击敌方前排。',
  },
  {
    id: 'baize_tianji',
    name: '白泽天机',
    tagline: '通达万妖洞破绽，火篆幽毒乘虚入',
    classicNote:
      '白泽通晓天下鬼神情状，一卷洞穿敌阵破绽；毕方讹火或相柳毒沼皆可借天机先手倾泻。',
    requiredSpiritIds: ['baize'],
    optionalSpiritIds: ['bifang', 'xiangliu'],
    mode: 'pair_any',
    accentColor: '#5B337A',
    statBonus: { critDmg: 0.18, enemyDefBreakPct: 0.15 },
    comboDesc:
      '开局敌方全体护甲破绽加深 8 秒；白泽释放大招看破弱点时，毕方或相柳立即回能 +25。',
  },
];

export const BOND_MAP: Record<string, BondDef> = Object.fromEntries(
  BONDS.map((bond) => [bond.id, bond]),
);

export function calcActiveBonds(spiritIds: string[]): BondDef[] {
  if (spiritIds.length === 0) return [];
  const present = new Set(spiritIds);
  return BONDS.filter((bond) => {
    const hasRequired = bond.requiredSpiritIds.every((id) => present.has(id));
    if (!hasRequired) return false;
    if (bond.mode === 'pair_any') {
      return Boolean(bond.optionalSpiritIds?.some((id) => present.has(id)));
    }
    return true;
  });
}
