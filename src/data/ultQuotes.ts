export interface UltQuoteDef {
  spiritId: string;
  quote: string;
  showcaseVerse: string;
}

export const ULT_QUOTES: Record<string, UltQuoteDef> = {
  // ===================== SP 太古三神 =====================
  zhulong: {
    spiritId: 'zhulong',
    quote: '瞑为永夜，视为极光裂苍穹！',
    showcaseVerse: '视为昼，瞑为夜，吹为冬，呼为夏。',
  },
  zhurong: {
    spiritId: 'zhurong',
    quote: '南明离火，焚尽八荒妖氛！',
    showcaseVerse: '南方祝融，兽身人面，乘两龙。',
  },
  jumang: {
    spiritId: 'jumang',
    quote: '乘龙踏春，建木枯荣万灵生！',
    showcaseVerse: '东方勾芒，鸟身人面，乘两龙。',
  },

  // ===================== SSR 八方神兽 =====================
  jiuweihu: {
    spiritId: 'jiuweihu',
    quote: '九尾曳烟，惑心一念引业火！',
    showcaseVerse: '青丘之山，九尾灵狐，食者不蛊。',
  },
  bifang: {
    spiritId: 'bifang',
    quote: '独足白喙，赤纹讹火燎原野！',
    showcaseVerse: '章莪有鸟，其名毕方，见则讹火。',
  },
  fenghuang: {
    spiritId: 'fenghuang',
    quote: '丹穴五彩，浴火涅槃破九天！',
    showcaseVerse: '丹穴之山，五采凤皇，见则安宁。',
  },
  luwu: {
    spiritId: 'luwu',
    quote: '昆仑九部，虎爪镇岳护帝都！',
    showcaseVerse: '昆仑之丘，帝之下都，陆吾司之。',
  },
  xingtian: {
    spiritId: 'xingtian',
    quote: '断首犹战，干戚常在破九霄！',
    showcaseVerse: '舞干戚，猛志固常在，不跪九天。',
  },
  baize: {
    spiritId: 'baize',
    quote: '灵卷展开，万妖破绽尽无遁！',
    showcaseVerse: '东海白泽，达万物情，遍知万妖。',
  },
  kunpeng: {
    spiritId: 'kunpeng',
    quote: '北冥怒起，垂天巨翼震八溟！',
    showcaseVerse: '北冥有鱼，化而为鹏，怒飞九万里。',
  },
  xiangliu: {
    spiritId: 'xiangliu',
    quote: '九首吞岳，幽冥毒泽蚀山河！',
    showcaseVerse: '相柳九首，食于九山，所抵为泽。',
  },
};

export function getSpiritUltQuote(spiritId: string): string | null {
  return ULT_QUOTES[spiritId]?.quote ?? null;
}

export function getSpiritShowcaseVerse(spiritId: string): string | null {
  return ULT_QUOTES[spiritId]?.showcaseVerse ?? null;
}
