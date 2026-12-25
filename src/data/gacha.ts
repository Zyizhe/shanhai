import type { GachaPoolDef } from '@/types/game';

export const GACHA_POOLS: Record<'standard' | 'limited_up', GachaPoolDef> = {
  standard: {
    id: 'standard',
    name: '山海常驻灵坛',
    subtitle: '万灵共聚 · 自选心愿单',
    singleCostJade: 280,
    tenCostJade: 2680,
    ticketItemName: '召灵符',
    rates: {
      SP: 0.008,
      SSR: 0.032,
      SR: 0.2,
      R: 0.76,
    },
    softPityStart: 38,
    softPityStep: 0.06,
    hardPity: 50,
    wishlistSupported: true,
  },
  limited_up: {
    id: 'limited_up',
    name: '太古限定 · 祝融临世',
    subtitle: 'SP 祝融 / 烛龙 / 句芒 概率UP',
    featuredSpiritId: 'zhurong',
    singleCostJade: 280,
    tenCostJade: 2680,
    ticketItemName: '召灵符',
    rates: {
      SP: 0.012,
      SSR: 0.036,
      SR: 0.2,
      R: 0.752,
    },
    softPityStart: 38,
    softPityStep: 0.06,
    hardPity: 50,
    wishlistSupported: true,
  },
};

export const GM_RATE_PRESETS = {
  normal: { label: '常规天道（SP 0.8% / SSR 3.2%）', sp: 0.008, ssr: 0.032, sr: 0.2 },
  lucky: { label: '欧皇赐福（SP 6% / SSR 18%）', sp: 0.06, ssr: 0.18, sr: 0.35 },
  emperor: { label: '天命欧帝（SP 25% / SSR 55%）', sp: 0.25, ssr: 0.55, sr: 0.2 },
} as const;
