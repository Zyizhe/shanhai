import { create } from 'zustand';
import { ARTIFACT_SETS } from '@/data/artifacts';
import { getStageDef, getTowerFloorConfig } from '@/data/chapters';
import { GACHA_POOLS } from '@/data/gacha';
import { STAR_META } from '@/data/factions';
import { MALL_PRODUCTS } from '@/data/mall';
import {
  FLASH_DEALS,
  FLASH_DEAL_MAP,
  formatStageCode,
} from '@/data/rankings';
import { SPIRIT_MAP } from '@/data/spirits';
import { createArtifactInstance } from '@/engine/artifactFactory';
import {
  calcArtifactEnhanceCost,
  calcArtifactSalvageYield,
  enhanceArtifactInstance,
  MAX_ARTIFACT_LEVEL,
  pickArtifactRarityForStage,
  rollRealmDrops,
  type EnhanceMilestoneHit,
} from '@/engine/artifactForge';
import {
  calcAfkRewards,
  calcBreakthroughCost,
  calcFactionResonance,
  calcLevelUpCost,
  calcResetRefund,
  calcSpiritStats,
  calcVipTier,
} from '@/engine/formulas';
import { getCodexRewardJade, rollSummon, type SummonPullOutcome } from '@/engine/gacha';
import { loadSave, persistSave, requestPersistentStorage } from '@/storage/idb';
import { importSaveCode } from '@/storage/saveCode';
import type {
  ArtifactInstance,
  ArtifactSetId,
  ArtifactSlot,
  GachaPoolId,
  GachaRecord,
  MallProductDef,
  Rarity,
  SaveData,
  StarTier,
  TabKey,
} from '@/types/game';

const MAX_LEVEL = 240;
const JADE_648_DAILY_LIMIT = 3;
const MONTHLY_CARD_DAYS = 30;
const DAY_MS = 24 * 3600 * 1000;
const WORSHIP_REWARD_JADE = 388;
const WORSHIP_REWARD_COPPER = 20000;
const FLASH_DEAL_COOLDOWN_MS = 8 * 60 * 1000;
const FLASH_DEAL_DURATION_MS = 15 * 60 * 1000;
const MAX_MARQUEE_QUEUE = 12;

let marqueeSeq = 1;

function clampUnitVolume(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(1, value))
    : fallback;
}

function normalizeSaveData(loaded: SaveData): SaveData {
  return {
    ...loaded,
    mall: {
      ...loaded.mall,
      monthlyCardLastClaimDate: loaded.mall.monthlyCardLastClaimDate ?? '',
      claimedSpecialIds: loaded.mall.claimedSpecialIds ?? [],
    },
    social: {
      lastWorshipDate: loaded.social?.lastWorshipDate ?? '',
      flashDealCooldownUntil: loaded.social?.flashDealCooldownUntil ?? 0,
      claimedFlashDealIds: loaded.social?.claimedFlashDealIds ?? [],
      lastBestRank: loaded.social?.lastBestRank,
    },
    settings: {
      ...loaded.settings,
      bgmMuted: loaded.settings.bgmMuted ?? false,
      bgmVolume: clampUnitVolume(loaded.settings.bgmVolume, 0.45),
      sfxVolume: clampUnitVolume(loaded.settings.sfxVolume, 0.85),
      marqueeEnabled: loaded.settings.marqueeEnabled ?? true,
      voiceEnabled: loaded.settings.voiceEnabled ?? true,
      voiceVolume: clampUnitVolume(loaded.settings.voiceVolume, 0.9),
      ultCutinMode: loaded.settings.ultCutinMode ?? 'all',
    },
  };
}

export function getTodayKey(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function createInitialSave(now = Date.now()): SaveData {
  const initialLastClaim = now - 10 * 60 * 1000;

  return {
    schemaVersion: 1,
    player: {
      name: '山海行者',
      level: 1,
      exp: 0,
      createdAt: now,
      lastSavedAt: now,
    },
    currencies: {
      copper: 50000,
      spiritExp: 30000,
      jade: 2880,
      summonTicket: 10,
      breakStone: 80,
      enhanceEssence: 120,
    },
    spirits: {
      xuangui: {
        spiritId: 'xuangui',
        level: 12,
        breakTier: 0,
        starTier: 0,
        shards: 0,
        equippedArtifacts: {},
        obtainedAt: now,
      },
      dangkang: {
        spiritId: 'dangkang',
        level: 12,
        breakTier: 0,
        starTier: 0,
        shards: 0,
        equippedArtifacts: {},
        obtainedAt: now,
      },
      lushu: {
        spiritId: 'lushu',
        level: 10,
        breakTier: 0,
        starTier: 0,
        shards: 0,
        equippedArtifacts: {},
        obtainedAt: now,
      },
      jingwei: {
        spiritId: 'jingwei',
        level: 10,
        breakTier: 0,
        starTier: 0,
        shards: 0,
        equippedArtifacts: {},
        obtainedAt: now,
      },
    },
    formation: {
      slots: ['xuangui', 'dangkang', 'lushu', 'jingwei', null],
    },
    artifacts: {},
    campaign: {
      maxClearedStage: 0,
      currentStage: 1,
      firstClearedIds: [],
    },
    tower: {
      highestFloor: 0,
    },
    afk: {
      lastClaimAt: initialLastClaim,
    },
    gacha: {
      standardPity: 0,
      limitedPity: 0,
      totalPulls: 0,
      wishlistSpiritId: 'jiuweihu',
      records: [],
    },
    mall: {
      totalSimulatedRmb: 0,
      vipExp: 0,
      firstChargeClaimed: false,
      firstDoubleUsedIds: [],
      monthlyCardExpireAt: 0,
      growthFundBought: false,
      battlePassBought: false,
      dailyBoughtDate: getTodayKey(now),
      dailyBoughtCounts: {},
      monthlyCardLastClaimDate: '',
      claimedSpecialIds: [],
    },
    codex: {
      unlockedIds: ['xuangui', 'dangkang', 'lushu', 'jingwei'],
      claimedRewardIds: [],
    },
    social: {
      lastWorshipDate: '',
      flashDealCooldownUntil: 0,
      claimedFlashDealIds: [],
    },
    settings: {
      muted: false,
      bgmMuted: false,
      bgmVolume: 0.45,
      sfxVolume: 0.85,
      marqueeEnabled: true,
      voiceEnabled: true,
      voiceVolume: 0.9,
      ultCutinMode: 'all',
      autoUlt: true,
      battleSpeed: 1,
      gmMode: false,
      gmRatePreset: 'normal',
    },
  };
}

let persistTimer: number | null = null;

function schedulePersist(save: SaveData): void {
  if (typeof window === 'undefined') return;
  if (persistTimer !== null) {
    window.clearTimeout(persistTimer);
  }
  persistTimer = window.setTimeout(() => {
    persistTimer = null;
    void persistSave(save);
  }, 400);
}

export function getMallPurchaseState(
  save: SaveData,
  product: MallProductDef,
  now = Date.now(),
): {
  canBuy: boolean;
  reason?: string;
  soldOut?: boolean;
  locked?: boolean;
  isFirstDouble: boolean;
  dailyRemaining?: number;
} {
  const today = getTodayKey(now);
  const effectiveCounts =
    save.mall.dailyBoughtDate === today ? save.mall.dailyBoughtCounts : {};
  const isFirstDouble = Boolean(
    product.firstDouble && !save.mall.firstDoubleUsedIds.includes(product.id),
  );

  if (save.settings.gmMode) {
    return { canBuy: true, isFirstDouble };
  }

  // 通关解锁
  if (
    product.unlockStage &&
    save.campaign.maxClearedStage < product.unlockStage
  ) {
    return {
      canBuy: false,
      locked: true,
      reason: `通关第 ${product.unlockStage} 关解锁`,
      isFirstDouble,
    };
  }

  // 一次性礼包
  if (product.oneTime) {
    const claimedSpecials = save.mall.claimedSpecialIds ?? [];
    const bought =
      (product.id === 'first_charge_6' && save.mall.firstChargeClaimed) ||
      (product.id === 'growth_fund_98' && save.mall.growthFundBought) ||
      (product.id === 'battle_pass_128' && save.mall.battlePassBought) ||
      claimedSpecials.includes(product.id);
    if (bought) {
      return {
        canBuy: false,
        soldOut: true,
        reason: '已入库',
        isFirstDouble,
      };
    }
  }

  // 每日限购（有节奏模式对 ¥648 额外保护每日 3 次）
  const limit =
    product.dailyLimit ??
    (product.id === 'jade_648' ? JADE_648_DAILY_LIMIT : undefined);
  if (limit !== undefined) {
    const used = effectiveCounts[product.id] ?? 0;
    const remain = Math.max(0, limit - used);
    if (remain <= 0) {
      return {
        canBuy: false,
        soldOut: true,
        reason: '今日已售罄',
        isFirstDouble,
        dailyRemaining: 0,
      };
    }
    return { canBuy: true, isFirstDouble, dailyRemaining: remain };
  }

  return { canBuy: true, isFirstDouble };
}

export interface PurchaseReceipt {
  product: MallProductDef;
  isFirstDouble: boolean;
  jadeGranted: number;
  summonTicketGranted: number;
  copperGranted: number;
  spiritExpGranted: number;
  breakStoneGranted: number;
  spiritGranted?: { spiritId: string; isNew: boolean; shardsGained: number };
  artifactGranted?: ArtifactInstance;
  prevVipLevel: number;
  newVipLevel: number;
  totalSimulatedRmbAfter: number;
  monthlyCardExtended: boolean;
  timestamp: number;
}

export interface SummonActionSuccess {
  ok: true;
  poolId: GachaPoolId;
  count: 1 | 10;
  results: SummonPullOutcome[];
  highestRarity: Rarity;
  paidWith: 'ticket' | 'jade';
  paidAmount: number;
}

export interface AfkClaimReceipt {
  clampedSeconds: number;
  copper: number;
  spiritExp: number;
  breakStone: number;
  artifacts: ArtifactInstance[];
  dangkangBonusActive: boolean;
  vipBonusPct: number;
}

export interface CampaignRewardReceipt {
  globalStage: number;
  isFirstClear: boolean;
  jade: number;
  summonTicket: number;
  copper: number;
  spiritExp: number;
  artifact?: ArtifactInstance;
}

export interface TowerRewardReceipt {
  floor: number;
  isNewRecord: boolean;
  jade: number;
  breakStone: number;
  copper: number;
  artifact?: ArtifactInstance;
}

export interface RealmRewardReceipt {
  tier: number;
  runs: 1 | 5;
  artifacts: ArtifactInstance[];
  essence: number;
  copper: number;
}

export type MarqueeTone = 'gold' | 'violet' | 'cinnabar';

export interface MarqueeMessage {
  id: number;
  text: string;
  tone: MarqueeTone;
}

export interface ActiveFlashDeal {
  dealId: string;
  expireAt: number;
  triggerReason: 'defeat' | 'boss_clear';
}

export interface GameStoreState {
  hydrated: boolean;
  storagePersistStatus: 'pending' | 'granted' | 'denied' | 'unsupported';
  saveBackend: 'idb' | 'localStorage' | 'memory';
  activeTab: TabKey;
  settingsOpen: boolean;
  toast: { id: number; text: string } | null;
  marqueeQueue: MarqueeMessage[];
  activeFlashDeal: ActiveFlashDeal | null;
  save: SaveData;

  hydrate: () => Promise<void>;
  flushNow: () => Promise<void>;
  setTab: (tab: TabKey) => void;
  setSettingsOpen: (open: boolean) => void;
  showToast: (text: string) => void;
  clearToast: () => void;

  // v2.5 拟真社交剧场 / 跑马灯 / 奇遇礼包 / 语音设置
  pushMarquee: (text: string, tone?: MarqueeTone) => void;
  shiftMarquee: () => void;
  toggleMarqueeEnabled: () => void;
  toggleVoiceEnabled: () => void;
  setVoiceVolume: (vol: number) => void;
  claimLeaderboardWorship: () =>
    | { ok: true; jade: number; copper: number }
    | { ok: false; error: string };
  triggerFlashDeal: (reason: 'defeat' | 'boss_clear') => boolean;
  dismissFlashDeal: () => void;
  claimFlashDeal: () =>
    | {
        ok: true;
        dealName: string;
        jade: number;
        tickets: number;
        breakStone: number;
        simulatedRmb: number;
      }
    | { ok: false; error: string };

  claimAfkPreview: () => AfkClaimReceipt | null;
  toggleMuted: () => void;
  toggleBgmMuted: () => void;
  setBgmVolume: (volume: number) => void;
  setSfxVolume: (volume: number) => void;
  setUltCutinMode: (mode: 'all' | 'once' | 'off') => void;
  toggleGmMode: () => void;
  setGmRatePreset: (preset: SaveData['settings']['gmRatePreset']) => void;
  restoreFromCode: (code: string) => { ok: true } | { ok: false; error: string };
  resetAllData: () => Promise<void>;

  // 阶段 3：召唤
  performSummon: (
    poolId: GachaPoolId,
    count: 1 | 10,
    rng?: () => number,
  ) => SummonActionSuccess | { ok: false; error: string };
  setWishlist: (spiritId: string | null) => void;

  // 阶段 3：空气银行模拟氪金商城
  purchaseMallProduct: (
    productId: string,
  ) => { ok: true; receipt: PurchaseReceipt } | { ok: false; error: string };
  claimMonthlyCardDaily: () => { ok: true } | { ok: false; error: string };
  gmGrantPack: () => void;

  // 阶段 3：神兽养成 / 编队 / 图鉴
  levelUpSpirit: (
    spiritId: string,
    steps: 1 | 5,
  ) => { ok: true; gained: number; level: number } | { ok: false; error: string };
  breakthroughSpirit: (
    spiritId: string,
  ) => { ok: true; breakTier: number } | { ok: false; error: string };
  ascendSpiritStar: (
    spiritId: string,
  ) => { ok: true; starTier: StarTier } | { ok: false; error: string };
  resetSpirit: (
    spiritId: string,
  ) =>
    | { ok: true; refund: { copper: number; spiritExp: number; breakStone: number } }
    | { ok: false; error: string };
  setFormationSlot: (slotIndex: number, spiritId: string | null) => void;
  toggleDeploySpirit: (
    spiritId: string,
  ) => { ok: true; deployed: boolean; slotIndex?: number } | { ok: false; error: string };
  claimCodexReward: (
    spiritId: string,
  ) => { ok: true; jade: number } | { ok: false; error: string };
  claimAllCodexRewards: () => { ok: true; count: number; totalJade: number } | { ok: false; error: string };

  // 阶段 4：推图 / 无尽塔 / 器魂秘境 / 强化穿戴
  selectCampaignStage: (globalStage: number) => void;
  completeCampaignVictory: (globalStage: number) => CampaignRewardReceipt;
  completeTowerVictory: (floor: number) => TowerRewardReceipt;
  completeRealmVictory: (
    tier: number,
    focusSetId: ArtifactSetId | null,
    runs?: 1 | 5,
  ) => RealmRewardReceipt;
  enhanceArtifact: (
    artifactId: string,
    rng?: () => number,
  ) =>
    | { ok: true; artifact: ArtifactInstance; milestoneHit?: EnhanceMilestoneHit }
    | { ok: false; error: string };
  equipArtifact: (spiritId: string, artifactId: string) => void;
  unequipArtifact: (spiritId: string, slot: ArtifactSlot) => void;
  autoEquipBestArtifacts: (spiritId: string) => number;
  toggleLockArtifact: (artifactId: string) => void;
  salvageArtifacts: (
    artifactIds: string[],
  ) => { count: number; essence: number; copper: number };
  setBattleSpeed: (speed: 1 | 2 | 4) => void;
  toggleAutoUlt: () => void;
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  hydrated: false,
  storagePersistStatus: 'pending',
  saveBackend: 'memory',
  activeTab: 'campaign',
  settingsOpen: false,
  toast: null,
  marqueeQueue: [],
  activeFlashDeal: null,
  save: createInitialSave(),

  hydrate: async () => {
    const [loaded, persistStatus] = await Promise.all([
      loadSave(),
      requestPersistentStorage(),
    ]);

    if (loaded) {
      // 兼容补齐旧存档新增的可选字段
      const normalized = normalizeSaveData(loaded);
      set({
        save: normalized,
        hydrated: true,
        storagePersistStatus: persistStatus,
        saveBackend: 'idb',
      });
    } else {
      const fresh = createInitialSave();
      const backend = await persistSave(fresh);
      set({
        save: fresh,
        hydrated: true,
        storagePersistStatus: persistStatus,
        saveBackend: backend,
      });
    }
  },

  flushNow: async () => {
    if (persistTimer !== null) {
      window.clearTimeout(persistTimer);
      persistTimer = null;
    }
    const backend = await persistSave(get().save);
    set({ saveBackend: backend });
  },

  setTab: (tab) => set({ activeTab: tab }),

  setSettingsOpen: (open) => set({ settingsOpen: open }),

  showToast: (text) => {
    const id = Date.now() + Math.floor(Math.random() * 100);
    set({ toast: { id, text } });
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        if (get().toast?.id === id) set({ toast: null });
      }, 2400);
    }
  },

  clearToast: () => set({ toast: null }),

  pushMarquee: (text, tone = 'gold') => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (get().save.settings.marqueeEnabled === false) return;
    const msg: MarqueeMessage = {
      id: marqueeSeq++,
      text: trimmed,
      tone,
    };
    set((state) => ({
      marqueeQueue: [...state.marqueeQueue, msg].slice(-MAX_MARQUEE_QUEUE),
    }));
  },

  shiftMarquee: () => {
    set((state) => ({
      marqueeQueue: state.marqueeQueue.length > 0 ? state.marqueeQueue.slice(1) : [],
    }));
  },

  toggleMarqueeEnabled: () => {
    const current = get().save.settings.marqueeEnabled ?? true;
    const nextFlag = !current;
    const next: SaveData = {
      ...get().save,
      settings: {
        ...get().save.settings,
        marqueeEnabled: nextFlag,
      },
    };
    set({
      save: next,
      ...(nextFlag ? {} : { marqueeQueue: [] }),
    });
    schedulePersist(next);
  },

  toggleVoiceEnabled: () => {
    const current = get().save.settings.voiceEnabled ?? true;
    const next: SaveData = {
      ...get().save,
      settings: {
        ...get().save.settings,
        voiceEnabled: !current,
      },
    };
    set({ save: next });
    schedulePersist(next);
  },

  setVoiceVolume: (vol) => {
    const clamped = clampUnitVolume(vol, 0.9);
    const next: SaveData = {
      ...get().save,
      settings: {
        ...get().save.settings,
        voiceVolume: clamped,
      },
    };
    set({ save: next });
    schedulePersist(next);
  },

  claimLeaderboardWorship: () => {
    const { save, showToast, pushMarquee } = get();
    const today = getTodayKey();
    if (!save.settings.gmMode && save.social?.lastWorshipDate === today) {
      return { ok: false, error: '今日全服膜拜回礼已领取，明日再来笑纳' };
    }
    const next: SaveData = {
      ...save,
      currencies: {
        ...save.currencies,
        jade: save.currencies.jade + WORSHIP_REWARD_JADE,
        copper: save.currencies.copper + WORSHIP_REWARD_COPPER,
      },
      social: {
        ...save.social,
        lastWorshipDate: today,
      },
    };
    set({ save: next });
    schedulePersist(next);
    showToast(
      `已领全服膜拜回礼：仙玉+${WORSHIP_REWARD_JADE} 铜钱+${WORSHIP_REWARD_COPPER.toLocaleString('zh-CN')}`,
    );
    pushMarquee(
      `【八荒膜拜】「${save.player.name}」勉为其难收下全服膜拜回礼，仙玉+${WORSHIP_REWARD_JADE}！`,
      'gold',
    );
    return { ok: true, jade: WORSHIP_REWARD_JADE, copper: WORSHIP_REWARD_COPPER };
  },

  triggerFlashDeal: (reason) => {
    const { save, activeFlashDeal } = get();
    const now = Date.now();
    const gmMode = save.settings.gmMode;

    if (!gmMode) {
      if (activeFlashDeal && activeFlashDeal.expireAt > now) {
        return false;
      }
      if ((save.social?.flashDealCooldownUntil ?? 0) > now) {
        return false;
      }
    }

    const claimedIds = new Set(save.social?.claimedFlashDealIds ?? []);
    const reasonMatches = FLASH_DEALS.filter(
      (d) => (d.reasonHint === reason || d.reasonHint === 'any') && !claimedIds.has(d.id),
    );
    const unclaimedPool = FLASH_DEALS.filter((d) => !claimedIds.has(d.id));
    const pool =
      reasonMatches.length > 0
        ? reasonMatches
        : unclaimedPool.length > 0
          ? unclaimedPool
          : FLASH_DEALS;

    const chosen = pool[Math.floor(Math.random() * pool.length) % pool.length];
    const next: SaveData = {
      ...save,
      social: {
        ...save.social,
        flashDealCooldownUntil: gmMode ? 0 : now + FLASH_DEAL_COOLDOWN_MS,
      },
    };
    set({
      save: next,
      activeFlashDeal: {
        dealId: chosen.id,
        expireAt: now + FLASH_DEAL_DURATION_MS,
        triggerReason: reason,
      },
    });
    schedulePersist(next);
    return true;
  },

  dismissFlashDeal: () => {
    if (get().activeFlashDeal !== null) {
      set({ activeFlashDeal: null });
    }
  },

  claimFlashDeal: () => {
    const { save, activeFlashDeal, showToast, pushMarquee } = get();
    if (!activeFlashDeal) {
      return { ok: false, error: '当前暂无可领的奇遇礼包' };
    }
    if (activeFlashDeal.expireAt <= Date.now()) {
      set({ activeFlashDeal: null });
      return { ok: false, error: '奇遇礼包已过时辰，静候下次天降鸿福' };
    }
    const deal = FLASH_DEAL_MAP[activeFlashDeal.dealId];
    if (!deal) {
      set({ activeFlashDeal: null });
      return { ok: false, error: '未找到对应奇遇礼包' };
    }

    const claimedIds = Array.from(
      new Set([...(save.social?.claimedFlashDealIds ?? []), deal.id]),
    );
    const nextTotalRmb = save.mall.totalSimulatedRmb + deal.originalPriceRmb;
    const nextVipLevel = calcVipTier(nextTotalRmb).level;

    const next: SaveData = {
      ...save,
      currencies: {
        ...save.currencies,
        jade: save.currencies.jade + deal.rewards.jade,
        summonTicket: save.currencies.summonTicket + deal.rewards.summonTicket,
        breakStone: save.currencies.breakStone + deal.rewards.breakStone,
        copper: save.currencies.copper + deal.rewards.copper,
      },
      mall: {
        ...save.mall,
        totalSimulatedRmb: nextTotalRmb,
        vipExp: save.mall.vipExp + deal.vipExp,
      },
      social: {
        ...save.social,
        claimedFlashDealIds: claimedIds,
      },
    };
    set({ save: next, activeFlashDeal: null });
    schedulePersist(next);
    showToast(
      `空气黑卡 ¥0 秒付成功：仙玉+${deal.rewards.jade.toLocaleString('zh-CN')} 召灵符+${deal.rewards.summonTicket}`,
    );
    pushMarquee(
      `【空气银行】「${save.player.name}」刷黑卡 ¥0 秒提「${deal.name}」（原价 ¥${deal.originalPriceRmb}），VIP${nextVipLevel} 光芒闪瞎八荒！`,
      'cinnabar',
    );
    return {
      ok: true,
      dealName: deal.name,
      jade: deal.rewards.jade,
      tickets: deal.rewards.summonTicket,
      breakStone: deal.rewards.breakStone,
      simulatedRmb: deal.originalPriceRmb,
    };
  },

  claimAfkPreview: () => {
    const { save, showToast } = get();
    const now = Date.now();
    const elapsedSeconds = Math.floor((now - save.afk.lastClaimAt) / 1000);
    if (elapsedSeconds < 10) {
      showToast('挂机时间尚短，稍后再来开启灵箱');
      return null;
    }
    const vip = calcVipTier(save.mall.totalSimulatedRmb);
    const maxStage = Math.max(1, save.campaign.maxClearedStage);
    const reward = calcAfkRewards({
      maxClearedStage: maxStage,
      elapsedSeconds,
      ownedSpiritIds: Object.keys(save.spirits),
      vipLevel: vip.level,
    });

    const nextArtifacts = { ...save.artifacts };
    const droppedArtifacts: ArtifactInstance[] = [];
    const allSets = ARTIFACT_SETS.map((s) => s.id);
    for (let i = 0; i < reward.artifactDrops; i++) {
      const setId = allSets[Math.floor(Math.random() * allSets.length) % allSets.length];
      const art = createArtifactInstance({
        setId,
        rarity: pickArtifactRarityForStage(maxStage),
      });
      nextArtifacts[art.id] = art;
      droppedArtifacts.push(art);
    }

    const next: SaveData = {
      ...save,
      currencies: {
        ...save.currencies,
        copper: save.currencies.copper + reward.copper,
        spiritExp: save.currencies.spiritExp + reward.spiritExp,
        breakStone: save.currencies.breakStone + reward.breakStone,
      },
      artifacts: nextArtifacts,
      afk: {
        lastClaimAt: now,
      },
    };
    set({ save: next });
    schedulePersist(next);
    showToast(
      `已领灵箱：铜钱+${reward.copper.toLocaleString('zh-CN')} 灵气+${reward.spiritExp.toLocaleString('zh-CN')}${reward.breakStone > 0 ? ` 突破石+${reward.breakStone}` : ''}${droppedArtifacts.length > 0 ? ` 器魂+${droppedArtifacts.length}` : ''}`,
    );
    return {
      clampedSeconds: reward.clampedSeconds,
      copper: reward.copper,
      spiritExp: reward.spiritExp,
      breakStone: reward.breakStone,
      artifacts: droppedArtifacts,
      dangkangBonusActive: reward.dangkangBonusActive,
      vipBonusPct: reward.vipBonusPct,
    };
  },

  toggleMuted: () => {
    const next: SaveData = {
      ...get().save,
      settings: {
        ...get().save.settings,
        muted: !get().save.settings.muted,
      },
    };
    set({ save: next });
    schedulePersist(next);
  },

  toggleBgmMuted: () => {
    const currentMuted = get().save.settings.bgmMuted ?? false;
    const next: SaveData = {
      ...get().save,
      settings: {
        ...get().save.settings,
        bgmMuted: !currentMuted,
      },
    };
    set({ save: next });
    schedulePersist(next);
  },

  setBgmVolume: (volume) => {
    const clamped = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 0.45;
    const next: SaveData = {
      ...get().save,
      settings: {
        ...get().save.settings,
        bgmVolume: clamped,
      },
    };
    set({ save: next });
    schedulePersist(next);
  },

  setSfxVolume: (volume) => {
    const clamped = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 0.85;
    const next: SaveData = {
      ...get().save,
      settings: {
        ...get().save.settings,
        sfxVolume: clamped,
      },
    };
    set({ save: next });
    schedulePersist(next);
  },

  setUltCutinMode: (mode) => {
    const next: SaveData = {
      ...get().save,
      settings: {
        ...get().save.settings,
        ultCutinMode: mode,
      },
    };
    set({ save: next });
    schedulePersist(next);
  },

  toggleGmMode: () => {
    const nextFlag = !get().save.settings.gmMode;
    const next: SaveData = {
      ...get().save,
      settings: {
        ...get().save.settings,
        gmMode: nextFlag,
      },
    };
    set({ save: next });
    schedulePersist(next);
    get().showToast(
      nextFlag
        ? '已启天道神豪：解除限购并可自定爆率'
        : '已切回有节奏爽玩模式',
    );
  },

  setGmRatePreset: (preset) => {
    const next: SaveData = {
      ...get().save,
      settings: {
        ...get().save.settings,
        gmRatePreset: preset,
      },
    };
    set({ save: next });
    schedulePersist(next);
  },

  restoreFromCode: (code) => {
    const res = importSaveCode(code);
    if (!res.ok) return res;
    const normalized = normalizeSaveData(res.data);
    set({ save: normalized });
    void persistSave(normalized);
    get().showToast('存档恢复成功，山海灵脉已同步');
    return { ok: true };
  },

  resetAllData: async () => {
    const fresh = createInitialSave();
    set({ save: fresh, marqueeQueue: [], activeFlashDeal: null });
    const backend = await persistSave(fresh);
    set({ saveBackend: backend });
    get().showToast('已重置为新存档');
  },

  // ==================== 阶段 3：召唤抽卡 ====================
  performSummon: (poolId, count, rng) => {
    const { save } = get();
    const pool = GACHA_POOLS[poolId];
    const ticketNeed = count;
    const jadeNeed = count === 1 ? pool.singleCostJade : pool.tenCostJade;

    let paidWith: 'ticket' | 'jade' = 'ticket';
    let paidAmount: number = ticketNeed;
    const nextCurrencies = { ...save.currencies };

    if (nextCurrencies.summonTicket >= ticketNeed) {
      nextCurrencies.summonTicket -= ticketNeed;
      paidWith = 'ticket';
      paidAmount = ticketNeed;
    } else if (nextCurrencies.jade >= jadeNeed) {
      nextCurrencies.jade -= jadeNeed;
      paidWith = 'jade';
      paidAmount = jadeNeed;
    } else {
      return {
        ok: false,
        error: `灵资不足：需 ${ticketNeed} 张召灵符或 ${jadeNeed.toLocaleString('zh-CN')} 仙玉`,
      };
    }

    const currentPity =
      poolId === 'limited_up' ? save.gacha.limitedPity : save.gacha.standardPity;
    const rolled = rollSummon({
      poolId,
      count,
      currentPity,
      wishlistSpiritId: save.gacha.wishlistSpiritId,
      gmMode: save.settings.gmMode,
      gmRatePreset: save.settings.gmRatePreset,
      ownedSpiritIds: Object.keys(save.spirits),
      rng,
    });

    const now = Date.now();
    const nextSpirits = { ...save.spirits };
    const unlockedSet = new Set(save.codex.unlockedIds);
    const newRecords: GachaRecord[] = [];

    for (const item of rolled.results) {
      const existing = nextSpirits[item.spiritId];
      if (!existing) {
        nextSpirits[item.spiritId] = {
          spiritId: item.spiritId,
          level: 1,
          breakTier: 0,
          starTier: 0,
          shards: item.shardsGained,
          equippedArtifacts: {},
          obtainedAt: now,
        };
      } else {
        nextSpirits[item.spiritId] = {
          ...existing,
          shards: existing.shards + item.shardsGained,
        };
      }
      unlockedSet.add(item.spiritId);

      newRecords.push({
        id: `rec_${now.toString(36)}_${item.pullIndex}_${Math.random().toString(36).slice(2, 6)}`,
        poolId,
        spiritId: item.spiritId,
        rarity: item.rarity,
        isNew: item.isNew,
        timestamp: now,
      });
    }

    const next: SaveData = {
      ...save,
      currencies: nextCurrencies,
      spirits: nextSpirits,
      gacha: {
        ...save.gacha,
        standardPity:
          poolId === 'standard' ? rolled.nextPity : save.gacha.standardPity,
        limitedPity:
          poolId === 'limited_up' ? rolled.nextPity : save.gacha.limitedPity,
        totalPulls: save.gacha.totalPulls + count,
        records: [...newRecords.reverse(), ...save.gacha.records].slice(0, 100),
      },
      codex: {
        ...save.codex,
        unlockedIds: Array.from(unlockedSet),
      },
    };

    set({ save: next });
    schedulePersist(next);

    const highHits = rolled.results.filter(
      (item) => item.rarity === 'SP' || item.rarity === 'SSR',
    );
    if (highHits.length > 0 && next.settings.marqueeEnabled !== false) {
      const hasSp = highHits.some((item) => item.rarity === 'SP');
      const featured =
        highHits.find((item) => item.rarity === 'SP') ?? highHits[0];
      const spiritName = SPIRIT_MAP[featured.spiritId]?.name ?? featured.spiritId;
      if (hasSp) {
        get().pushMarquee(
          highHits.length >= 2
            ? `【鸿蒙异象】「${next.player.name}」十连欧气爆棚连出 ${highHits.length} 金，迎请太古 SP「${spiritName}」，全服酸成柠檬精！`
            : `【鸿蒙神谕】「${next.player.name}」一发入魂请出太古 SP「${spiritName}」，八荒修士纷纷跪求沾欧气！`,
          'cinnabar',
        );
      } else {
        get().pushMarquee(
          highHits.length >= 2
            ? `【金光冲霄】「${next.player.name}」欧皇附体连出 ${highHits.length} 尊 SSR（领衔「${spiritName}」），非酋连夜退群！`
            : `【祥云入阵】「${next.player.name}」在灵坛喜提 SSR「${spiritName}」，山海群仙贺电已发！`,
          'gold',
        );
      }
    }

    return {
      ok: true,
      poolId,
      count,
      results: rolled.results,
      highestRarity: rolled.highestRarity,
      paidWith,
      paidAmount,
    };
  },

  setWishlist: (spiritId) => {
    const next: SaveData = {
      ...get().save,
      gacha: {
        ...get().save.gacha,
        wishlistSpiritId: spiritId,
      },
    };
    set({ save: next });
    schedulePersist(next);
    if (spiritId && SPIRIT_MAP[spiritId]) {
      get().showToast(`心愿单已设为「${SPIRIT_MAP[spiritId].name}」`);
    }
  },

  // ==================== 阶段 3：模拟氪金商城 ====================
  purchaseMallProduct: (productId) => {
    const product = MALL_PRODUCTS.find((p) => p.id === productId);
    if (!product) return { ok: false, error: '未找到该商品' };

    const { save } = get();
    const now = Date.now();
    const today = getTodayKey(now);
    const state = getMallPurchaseState(save, product, now);
    if (!state.canBuy) {
      return { ok: false, error: state.reason ?? '暂不可购买' };
    }

    const prevVipLevel = calcVipTier(save.mall.totalSimulatedRmb).level;
    const isFirstDouble = state.isFirstDouble;
    const jadeGranted =
      (product.rewards.jade ?? 0) * (isFirstDouble ? 2 : 1);
    const summonTicketGranted = product.rewards.summonTicket ?? 0;
    const copperGranted = product.rewards.copper ?? 0;
    const spiritExpGranted = product.rewards.spiritExp ?? 0;
    const breakStoneGranted = product.rewards.breakStone ?? 0;

    const nextCurrencies = {
      ...save.currencies,
      jade: save.currencies.jade + jadeGranted,
      summonTicket: save.currencies.summonTicket + summonTicketGranted,
      copper: save.currencies.copper + copperGranted,
      spiritExp: save.currencies.spiritExp + spiritExpGranted,
      breakStone: save.currencies.breakStone + breakStoneGranted,
    };

    const nextSpirits = { ...save.spirits };
    const unlockedSet = new Set(save.codex.unlockedIds);
    let spiritGranted: PurchaseReceipt['spiritGranted'];

    if (product.rewards.spiritId && SPIRIT_MAP[product.rewards.spiritId]) {
      const sId = product.rewards.spiritId;
      const existing = nextSpirits[sId];
      if (!existing) {
        nextSpirits[sId] = {
          spiritId: sId,
          level: 1,
          breakTier: 0,
          starTier: 0,
          shards: 0,
          equippedArtifacts: {},
          obtainedAt: now,
        };
        unlockedSet.add(sId);
        spiritGranted = { spiritId: sId, isNew: true, shardsGained: 0 };
      } else {
        const shards = 35;
        nextSpirits[sId] = { ...existing, shards: existing.shards + shards };
        spiritGranted = { spiritId: sId, isNew: false, shardsGained: shards };
      }
    }

    const nextArtifacts = { ...save.artifacts };
    let artifactGranted: ArtifactInstance | undefined;
    if (product.rewards.artifactSetId && product.rewards.artifactRarity) {
      artifactGranted = createArtifactInstance({
        setId: product.rewards.artifactSetId,
        slot: 'blade',
        rarity: product.rewards.artifactRarity,
      });
      nextArtifacts[artifactGranted.id] = artifactGranted;
    }

    const prevCounts =
      save.mall.dailyBoughtDate === today ? save.mall.dailyBoughtCounts : {};
    const nextDailyCounts = {
      ...prevCounts,
      [product.id]: (prevCounts[product.id] ?? 0) + 1,
    };
    const nextDoubleIds = isFirstDouble
      ? Array.from(new Set([...save.mall.firstDoubleUsedIds, product.id]))
      : save.mall.firstDoubleUsedIds;
    const nextClaimedSpecials = product.oneTime
      ? Array.from(new Set([...(save.mall.claimedSpecialIds ?? []), product.id]))
      : save.mall.claimedSpecialIds ?? [];

    let nextMonthlyExpire = save.mall.monthlyCardExpireAt;
    let monthlyCardExtended = false;
    if (product.id === 'monthly_card_30') {
      const base = Math.max(now, save.mall.monthlyCardExpireAt);
      nextMonthlyExpire = base + MONTHLY_CARD_DAYS * DAY_MS;
      monthlyCardExtended = true;
    }

    const totalSimulatedRmbAfter = save.mall.totalSimulatedRmb + product.priceRmb;
    const newVipLevel = calcVipTier(totalSimulatedRmbAfter).level;

    const next: SaveData = {
      ...save,
      currencies: nextCurrencies,
      spirits: nextSpirits,
      artifacts: nextArtifacts,
      mall: {
        ...save.mall,
        totalSimulatedRmb: totalSimulatedRmbAfter,
        vipExp: save.mall.vipExp + product.vipExp,
        firstChargeClaimed:
          save.mall.firstChargeClaimed || product.id === 'first_charge_6',
        growthFundBought:
          save.mall.growthFundBought || product.id === 'growth_fund_98',
        battlePassBought:
          save.mall.battlePassBought || product.id === 'battle_pass_128',
        firstDoubleUsedIds: nextDoubleIds,
        monthlyCardExpireAt: nextMonthlyExpire,
        dailyBoughtDate: today,
        dailyBoughtCounts: nextDailyCounts,
        claimedSpecialIds: nextClaimedSpecials,
      },
      codex: {
        ...save.codex,
        unlockedIds: Array.from(unlockedSet),
      },
    };

    set({ save: next });
    schedulePersist(next);

    if (product.priceRmb >= 30 && next.settings.marqueeEnabled !== false) {
      get().pushMarquee(
        `【空气银行】「${next.player.name}」轻挥黑卡 ¥0 秒提「${product.name}」（原价 ¥${product.priceRmb}），尊贵 VIP${newVipLevel} 威震八荒！`,
        product.priceRmb >= 198 ? 'cinnabar' : 'gold',
      );
    }

    return {
      ok: true,
      receipt: {
        product,
        isFirstDouble,
        jadeGranted,
        summonTicketGranted,
        copperGranted,
        spiritExpGranted,
        breakStoneGranted,
        spiritGranted,
        artifactGranted,
        prevVipLevel,
        newVipLevel,
        totalSimulatedRmbAfter,
        monthlyCardExtended,
        timestamp: now,
      },
    };
  },

  claimMonthlyCardDaily: () => {
    const { save, showToast } = get();
    const now = Date.now();
    const today = getTodayKey(now);
    if (save.mall.monthlyCardExpireAt <= now) {
      return { ok: false, error: '尚未开通山海至尊月卡' };
    }
    if (!save.settings.gmMode && save.mall.monthlyCardLastClaimDate === today) {
      return { ok: false, error: '今日月卡俸禄已领取' };
    }

    const next: SaveData = {
      ...save,
      currencies: {
        ...save.currencies,
        jade: save.currencies.jade + 300,
        summonTicket: save.currencies.summonTicket + 2,
      },
      mall: {
        ...save.mall,
        monthlyCardLastClaimDate: today,
      },
    };
    set({ save: next });
    schedulePersist(next);
    showToast('已领月卡俸禄：仙玉+300 召灵符+2');
    return { ok: true };
  },

  gmGrantPack: () => {
    const { save, showToast } = get();
    if (!save.settings.gmMode) return;
    const next: SaveData = {
      ...save,
      currencies: {
        ...save.currencies,
        jade: save.currencies.jade + 64800,
        summonTicket: save.currencies.summonTicket + 100,
        copper: save.currencies.copper + 5_000_000,
        spiritExp: save.currencies.spiritExp + 3_000_000,
        breakStone: save.currencies.breakStone + 500,
      },
    };
    set({ save: next });
    schedulePersist(next);
    showToast('神豪补给已到账：仙玉+6.5万 召灵符+100');
  },

  // ==================== 阶段 3：神兽养成 / 编队 / 图鉴 ====================
  levelUpSpirit: (spiritId, steps) => {
    const { save } = get();
    const inst = save.spirits[spiritId];
    if (!inst) return { ok: false, error: '尚未收录该神兽' };

    const cap = Math.min(MAX_LEVEL, (inst.breakTier + 1) * 20);
    if (inst.level >= cap) {
      return {
        ok: false,
        error: inst.level >= MAX_LEVEL ? '已达满级 240' : `已达当前阶上限 ${cap} 级，请先突破`,
      };
    }

    let level = inst.level;
    let copper = save.currencies.copper;
    let spiritExp = save.currencies.spiritExp;
    let gained = 0;

    for (let i = 0; i < steps; i++) {
      if (level >= cap) break;
      const cost = calcLevelUpCost(level);
      if (copper < cost.copper || spiritExp < cost.spiritExp) {
        if (gained === 0) {
          return { ok: false, error: '铜钱或灵气不足' };
        }
        break;
      }
      copper -= cost.copper;
      spiritExp -= cost.spiritExp;
      level += 1;
      gained += 1;
    }

    const next: SaveData = {
      ...save,
      currencies: { ...save.currencies, copper, spiritExp },
      spirits: {
        ...save.spirits,
        [spiritId]: { ...inst, level },
      },
    };
    set({ save: next });
    schedulePersist(next);
    return { ok: true, gained, level };
  },

  breakthroughSpirit: (spiritId) => {
    const { save } = get();
    const inst = save.spirits[spiritId];
    if (!inst) return { ok: false, error: '尚未收录该神兽' };

    const cap = Math.min(MAX_LEVEL, (inst.breakTier + 1) * 20);
    if (inst.level < cap) {
      return { ok: false, error: `需先升至 ${cap} 级方可突破` };
    }
    if (cap >= MAX_LEVEL) {
      return { ok: false, error: '已达最高突破境界' };
    }

    const nextTier = inst.breakTier + 1;
    const cost = calcBreakthroughCost(nextTier);
    if (
      save.currencies.copper < cost.copper ||
      save.currencies.breakStone < cost.breakStone
    ) {
      return { ok: false, error: '突破石或铜钱不足' };
    }

    const next: SaveData = {
      ...save,
      currencies: {
        ...save.currencies,
        copper: save.currencies.copper - cost.copper,
        breakStone: save.currencies.breakStone - cost.breakStone,
      },
      spirits: {
        ...save.spirits,
        [spiritId]: { ...inst, breakTier: nextTier },
      },
    };
    set({ save: next });
    schedulePersist(next);
    return { ok: true, breakTier: nextTier };
  },

  ascendSpiritStar: (spiritId) => {
    const { save } = get();
    const inst = save.spirits[spiritId];
    if (!inst) return { ok: false, error: '尚未收录该神兽' };
    if (inst.starTier >= 5) return { ok: false, error: '已臻至彩星圆满' };

    const cost = STAR_META[inst.starTier].shardCost;
    if (inst.shards < cost) {
      return { ok: false, error: `星魂碎片不足（需 ${cost}，当前 ${inst.shards}）` };
    }

    const nextStar = (inst.starTier + 1) as StarTier;
    const next: SaveData = {
      ...save,
      spirits: {
        ...save.spirits,
        [spiritId]: {
          ...inst,
          starTier: nextStar,
          shards: inst.shards - cost,
        },
      },
    };
    set({ save: next });
    schedulePersist(next);
    return { ok: true, starTier: nextStar };
  },

  resetSpirit: (spiritId) => {
    const { save, showToast } = get();
    const inst = save.spirits[spiritId];
    if (!inst) return { ok: false, error: '尚未收录该神兽' };
    if (inst.level <= 1 && inst.breakTier <= 0) {
      return { ok: false, error: '当前已是 1 级初态，无需重置' };
    }

    const refund = calcResetRefund(inst.level, inst.breakTier);
    const next: SaveData = {
      ...save,
      currencies: {
        ...save.currencies,
        copper: save.currencies.copper + refund.copper,
        spiritExp: save.currencies.spiritExp + refund.spiritExp,
        breakStone: save.currencies.breakStone + refund.breakStone,
      },
      spirits: {
        ...save.spirits,
        [spiritId]: {
          ...inst,
          level: 1,
          breakTier: 0,
        },
      },
    };
    set({ save: next });
    schedulePersist(next);
    showToast(
      `已无损重置：返还铜钱+${refund.copper.toLocaleString('zh-CN')} 灵气+${refund.spiritExp.toLocaleString('zh-CN')}${refund.breakStone > 0 ? ` 突破石+${refund.breakStone}` : ''}`,
    );
    return { ok: true, refund };
  },

  setFormationSlot: (slotIndex, spiritId) => {
    if (slotIndex < 0 || slotIndex > 4) return;
    const { save } = get();
    if (spiritId && !save.spirits[spiritId]) return;

    const slots = [...save.formation.slots];
    if (spiritId) {
      const prevIdx = slots.indexOf(spiritId);
      if (prevIdx !== -1 && prevIdx !== slotIndex) {
        // 换位：互换原槽位神兽
        slots[prevIdx] = slots[slotIndex];
      }
    }
    slots[slotIndex] = spiritId;

    const next: SaveData = {
      ...save,
      formation: { slots },
    };
    set({ save: next });
    schedulePersist(next);
  },

  toggleDeploySpirit: (spiritId) => {
    const { save, showToast } = get();
    if (!save.spirits[spiritId]) return { ok: false, error: '尚未收录该神兽' };

    const slots = [...save.formation.slots];
    const currentIdx = slots.indexOf(spiritId);
    if (currentIdx !== -1) {
      const activeCount = slots.filter(Boolean).length;
      if (activeCount <= 1) {
        return { ok: false, error: '阵中至少需保留 1 位神兽' };
      }
      slots[currentIdx] = null;
      const next: SaveData = { ...save, formation: { slots } };
      set({ save: next });
      schedulePersist(next);
      showToast(`已将「${SPIRIT_MAP[spiritId].name}」请下战阵`);
      return { ok: true, deployed: false };
    }

    const emptyIdx = slots.findIndex((s) => !s);
    if (emptyIdx === -1) {
      return { ok: false, error: '战阵已满 5 人，请在下方选择要替换的阵位' };
    }
    slots[emptyIdx] = spiritId;
    const next: SaveData = { ...save, formation: { slots } };
    set({ save: next });
    schedulePersist(next);
    showToast(`「${SPIRIT_MAP[spiritId].name}」已上阵${emptyIdx < 2 ? '前排' : '后排'}`);
    return { ok: true, deployed: true, slotIndex: emptyIdx };
  },

  claimCodexReward: (spiritId) => {
    const { save, showToast } = get();
    const def = SPIRIT_MAP[spiritId];
    if (!def) return { ok: false, error: '未知神兽' };
    if (!save.codex.unlockedIds.includes(spiritId)) {
      return { ok: false, error: '尚未收录该神兽' };
    }
    if (save.codex.claimedRewardIds.includes(spiritId)) {
      return { ok: false, error: '图鉴奖励已领取' };
    }

    const jade = getCodexRewardJade(def.rarity);
    const next: SaveData = {
      ...save,
      currencies: {
        ...save.currencies,
        jade: save.currencies.jade + jade,
      },
      codex: {
        ...save.codex,
        claimedRewardIds: [...save.codex.claimedRewardIds, spiritId],
      },
    };
    set({ save: next });
    schedulePersist(next);
    showToast(`已领「${def.name}」图鉴奖励：仙玉+${jade}`);
    return { ok: true, jade };
  },

  claimAllCodexRewards: () => {
    const { save, showToast } = get();
    const unclaimed = save.codex.unlockedIds.filter(
      (id) => !save.codex.claimedRewardIds.includes(id) && SPIRIT_MAP[id],
    );
    if (unclaimed.length === 0) {
      return { ok: false, error: '暂无可领图鉴奖励' };
    }

    const totalJade = unclaimed.reduce(
      (sum, id) => sum + getCodexRewardJade(SPIRIT_MAP[id].rarity),
      0,
    );
    const next: SaveData = {
      ...save,
      currencies: {
        ...save.currencies,
        jade: save.currencies.jade + totalJade,
      },
      codex: {
        ...save.codex,
        claimedRewardIds: [...save.codex.claimedRewardIds, ...unclaimed],
      },
    };
    set({ save: next });
    schedulePersist(next);
    showToast(`一键领齐 ${unclaimed.length} 尊图鉴：仙玉+${totalJade}`);
    return { ok: true, count: unclaimed.length, totalJade };
  },

  // ==================== 阶段 4：推图 / 无尽塔 / 器魂秘境 / 强化穿戴 ====================
  selectCampaignStage: (globalStage) => {
    const { save } = get();
    const maxSelectable = Math.min(100, save.campaign.maxClearedStage + 1);
    const clamped = Math.max(1, Math.min(maxSelectable, Math.floor(globalStage)));
    const next: SaveData = {
      ...save,
      campaign: { ...save.campaign, currentStage: clamped },
    };
    set({ save: next });
    schedulePersist(next);
  },

  completeCampaignVictory: (globalStage) => {
    const { save } = get();
    const stageDef = getStageDef(globalStage);
    const isFirstClear = !save.campaign.firstClearedIds.includes(stageDef.globalStage);
    const jade = isFirstClear ? stageDef.firstClearJade : 0;
    const summonTicket = isFirstClear ? stageDef.firstClearTickets : 0;
    const copper = isFirstClear
      ? stageDef.firstClearCopper
      : Math.round(stageDef.firstClearCopper * 0.25);
    const spiritExp = Math.round(320 + stageDef.globalStage * 45);

    const nextArtifacts = { ...save.artifacts };
    let artifact: ArtifactInstance | undefined;
    if (isFirstClear && (stageDef.isElite || stageDef.isBoss)) {
      const allSets = ARTIFACT_SETS.map((s) => s.id);
      const setId = allSets[Math.floor(Math.random() * allSets.length) % allSets.length];
      artifact = createArtifactInstance({
        setId,
        rarity: stageDef.isBoss ? 'SSR' : pickArtifactRarityForStage(stageDef.globalStage),
      });
      nextArtifacts[artifact.id] = artifact;
    }

    const nextMaxCleared = Math.max(save.campaign.maxClearedStage, stageDef.globalStage);
    const nextStage = Math.min(100, Math.max(save.campaign.currentStage, stageDef.globalStage + 1));

    const next: SaveData = {
      ...save,
      currencies: {
        ...save.currencies,
        jade: save.currencies.jade + jade,
        summonTicket: save.currencies.summonTicket + summonTicket,
        copper: save.currencies.copper + copper,
        spiritExp: save.currencies.spiritExp + spiritExp,
      },
      artifacts: nextArtifacts,
      campaign: {
        maxClearedStage: nextMaxCleared,
        currentStage: isFirstClear ? nextStage : save.campaign.currentStage,
        firstClearedIds: isFirstClear
          ? [...save.campaign.firstClearedIds, stageDef.globalStage]
          : save.campaign.firstClearedIds,
      },
    };
    set({ save: next });
    schedulePersist(next);

    if (
      isFirstClear &&
      (stageDef.stageIndex === 5 || stageDef.stageIndex === 10 || stageDef.isBoss) &&
      next.settings.marqueeEnabled !== false
    ) {
      get().pushMarquee(
        `【八荒捷报】「${next.player.name}」单骑首破第 ${formatStageCode(stageDef.globalStage)} 关「${stageDef.name}」，守关大妖含泪写检讨！`,
        'cinnabar',
      );
    }

    return {
      globalStage: stageDef.globalStage,
      isFirstClear,
      jade,
      summonTicket,
      copper,
      spiritExp,
      artifact,
    };
  },

  completeTowerVictory: (floor) => {
    const { save } = get();
    const cfg = getTowerFloorConfig(floor);
    const isNewRecord = cfg.floor > save.tower.highestFloor;
    const jade = isNewRecord ? cfg.rewardJade : 0;
    const breakStone = isNewRecord ? cfg.rewardBreakStone : Math.ceil(cfg.rewardBreakStone * 0.25);
    const copper = 3500 + cfg.floor * 650;

    const nextArtifacts = { ...save.artifacts };
    let artifact: ArtifactInstance | undefined;
    if (isNewRecord && cfg.floor % 5 === 0) {
      const allSets = ARTIFACT_SETS.map((s) => s.id);
      const setId = allSets[Math.floor(Math.random() * allSets.length) % allSets.length];
      artifact = createArtifactInstance({ setId, rarity: 'SSR' });
      nextArtifacts[artifact.id] = artifact;
    }

    const next: SaveData = {
      ...save,
      currencies: {
        ...save.currencies,
        jade: save.currencies.jade + jade,
        breakStone: save.currencies.breakStone + breakStone,
        copper: save.currencies.copper + copper,
      },
      artifacts: nextArtifacts,
      tower: {
        highestFloor: Math.max(save.tower.highestFloor, cfg.floor),
      },
    };
    set({ save: next });
    schedulePersist(next);

    if (isNewRecord && cfg.floor % 5 === 0 && next.settings.marqueeEnabled !== false) {
      get().pushMarquee(
        `【不周登顶】「${next.player.name}」首破不周山第 ${cfg.floor} 层，把守关妖王打得连夜辞职！`,
        'violet',
      );
    }

    return {
      floor: cfg.floor,
      isNewRecord,
      jade,
      breakStone,
      copper,
      artifact,
    };
  },

  completeRealmVictory: (tier, focusSetId, runs = 1) => {
    const { save } = get();
    const drops = rollRealmDrops({ tier, focusSetId, runs });
    const nextArtifacts = { ...save.artifacts };
    for (const art of drops.artifacts) {
      nextArtifacts[art.id] = art;
    }

    const next: SaveData = {
      ...save,
      currencies: {
        ...save.currencies,
        copper: save.currencies.copper + drops.copper,
        enhanceEssence: save.currencies.enhanceEssence + drops.essence,
      },
      artifacts: nextArtifacts,
    };
    set({ save: next });
    schedulePersist(next);

    return {
      tier,
      runs,
      artifacts: drops.artifacts,
      essence: drops.essence,
      copper: drops.copper,
    };
  },

  enhanceArtifact: (artifactId, rng) => {
    const { save } = get();
    const art = save.artifacts[artifactId];
    if (!art) return { ok: false, error: '未找到该器魂' };
    if (art.level >= MAX_ARTIFACT_LEVEL) {
      return { ok: false, error: `已淬炼至满级 +${MAX_ARTIFACT_LEVEL}` };
    }

    const cost = calcArtifactEnhanceCost(art.level);
    if (
      save.currencies.copper < cost.copper ||
      save.currencies.enhanceEssence < cost.essence
    ) {
      return { ok: false, error: '铜钱或淬器晶砂不足' };
    }

    const { updated, milestoneHit } = enhanceArtifactInstance(art, rng);
    const next: SaveData = {
      ...save,
      currencies: {
        ...save.currencies,
        copper: save.currencies.copper - cost.copper,
        enhanceEssence: save.currencies.enhanceEssence - cost.essence,
      },
      artifacts: {
        ...save.artifacts,
        [artifactId]: updated,
      },
    };
    set({ save: next });
    schedulePersist(next);
    return { ok: true, artifact: updated, milestoneHit };
  },

  equipArtifact: (spiritId, artifactId) => {
    const { save } = get();
    const spirit = save.spirits[spiritId];
    const art = save.artifacts[artifactId];
    if (!spirit || !art) return;

    const nextSpirits = { ...save.spirits };
    const nextArtifacts = { ...save.artifacts };

    // 若该器魂已穿在别人身上，先卸下
    if (art.equippedBy && art.equippedBy !== spiritId && nextSpirits[art.equippedBy]) {
      const oldOwner = nextSpirits[art.equippedBy];
      const cleaned = { ...oldOwner.equippedArtifacts };
      if (cleaned[art.slot] === artifactId) delete cleaned[art.slot];
      nextSpirits[art.equippedBy] = { ...oldOwner, equippedArtifacts: cleaned };
    }

    // 若目标槽位已有其他器魂，先卸下旧件
    const prevArtId = spirit.equippedArtifacts[art.slot];
    if (prevArtId && prevArtId !== artifactId && nextArtifacts[prevArtId]) {
      nextArtifacts[prevArtId] = { ...nextArtifacts[prevArtId], equippedBy: null };
    }

    nextArtifacts[artifactId] = { ...art, equippedBy: spiritId };
    nextSpirits[spiritId] = {
      ...spirit,
      equippedArtifacts: {
        ...spirit.equippedArtifacts,
        [art.slot]: artifactId,
      },
    };

    const next: SaveData = { ...save, spirits: nextSpirits, artifacts: nextArtifacts };
    set({ save: next });
    schedulePersist(next);
  },

  unequipArtifact: (spiritId, slot) => {
    const { save } = get();
    const spirit = save.spirits[spiritId];
    if (!spirit) return;
    const artId = spirit.equippedArtifacts[slot];
    if (!artId) return;

    const nextArtifacts = { ...save.artifacts };
    if (nextArtifacts[artId]) {
      nextArtifacts[artId] = { ...nextArtifacts[artId], equippedBy: null };
    }
    const nextEquipped = { ...spirit.equippedArtifacts };
    delete nextEquipped[slot];

    const next: SaveData = {
      ...save,
      spirits: {
        ...save.spirits,
        [spiritId]: { ...spirit, equippedArtifacts: nextEquipped },
      },
      artifacts: nextArtifacts,
    };
    set({ save: next });
    schedulePersist(next);
  },

  autoEquipBestArtifacts: (spiritId) => {
    const { save, equipArtifact } = get();
    if (!save.spirits[spiritId]) return 0;
    const rarityScore: Record<Rarity, number> = { R: 1, SR: 2, SSR: 3, SP: 4 };
    const slots: ArtifactSlot[] = ['seal', 'blade', 'armor', 'jade'];
    let equippedCount = 0;

    for (const slot of slots) {
      const latest = get().save;
      const currentId = latest.spirits[spiritId]?.equippedArtifacts[slot];
      const currentArt = currentId ? latest.artifacts[currentId] : undefined;
      const currentScore = currentArt
        ? rarityScore[currentArt.rarity] * 100 + currentArt.level
        : -1;

      const best = Object.values(latest.artifacts)
        .filter((a) => a.slot === slot && (!a.equippedBy || a.equippedBy === spiritId))
        .sort(
          (a, b) =>
            rarityScore[b.rarity] * 100 + b.level - (rarityScore[a.rarity] * 100 + a.level),
        )[0];

      if (best && best.id !== currentId && rarityScore[best.rarity] * 100 + best.level > currentScore) {
        equipArtifact(spiritId, best.id);
        equippedCount += 1;
      }
    }

    if (equippedCount > 0) {
      get().showToast(`已一键配装 ${equippedCount} 件高阶器魂`);
    } else {
      get().showToast('当前已是背囊内最优配装');
    }
    return equippedCount;
  },

  toggleLockArtifact: (artifactId) => {
    const { save } = get();
    const art = save.artifacts[artifactId];
    if (!art) return;
    const next: SaveData = {
      ...save,
      artifacts: {
        ...save.artifacts,
        [artifactId]: { ...art, locked: !art.locked },
      },
    };
    set({ save: next });
    schedulePersist(next);
  },

  salvageArtifacts: (artifactIds) => {
    const { save } = get();
    const nextArtifacts = { ...save.artifacts };
    let count = 0;
    let essence = 0;
    let copper = 0;

    for (const id of artifactIds) {
      const art = nextArtifacts[id];
      if (!art || art.locked || art.equippedBy) continue;
      const yieldRes = calcArtifactSalvageYield(art);
      essence += yieldRes.essence;
      copper += yieldRes.copper;
      delete nextArtifacts[id];
      count += 1;
    }

    if (count === 0) return { count: 0, essence: 0, copper: 0 };

    const next: SaveData = {
      ...save,
      currencies: {
        ...save.currencies,
        copper: save.currencies.copper + copper,
        enhanceEssence: save.currencies.enhanceEssence + essence,
      },
      artifacts: nextArtifacts,
    };
    set({ save: next });
    schedulePersist(next);
    get().showToast(`分解 ${count} 件器魂：晶砂+${essence} 铜钱+${copper.toLocaleString('zh-CN')}`);
    return { count, essence, copper };
  },

  setBattleSpeed: (speed) => {
    const next: SaveData = {
      ...get().save,
      settings: { ...get().save.settings, battleSpeed: speed },
    };
    set({ save: next });
    schedulePersist(next);
  },

  toggleAutoUlt: () => {
    const next: SaveData = {
      ...get().save,
      settings: { ...get().save.settings, autoUlt: !get().save.settings.autoUlt },
    };
    set({ save: next });
    schedulePersist(next);
  },
}));

export function selectFormationPower(save: SaveData): {
  totalPower: number;
  resonanceLabel: string | null;
} {
  const activeIds = save.formation.slots.filter(
    (id): id is string => Boolean(id && save.spirits[id]),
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

  return {
    totalPower,
    resonanceLabel: resonance?.label ?? null,
  };
}

export function selectUnclaimedCodexIds(save: SaveData): string[] {
  return save.codex.unlockedIds.filter(
    (id) => !save.codex.claimedRewardIds.includes(id) && Boolean(SPIRIT_MAP[id]),
  );
}
