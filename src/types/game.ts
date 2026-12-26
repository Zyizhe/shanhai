export type TabKey = 'campaign' | 'spirits' | 'summon' | 'realm' | 'mall';

export type Faction = 'chiyao' | 'cangqing' | 'xuanming' | 'shuangjin';

export type Rarity = 'R' | 'SR' | 'SSR' | 'SP';

export type SpiritRole = 'tank' | 'warrior' | 'mage' | 'assassin' | 'support';

export type StarTier = 0 | 1 | 2 | 3 | 4 | 5; // 白/蓝/紫/金/红/彩

export type ArtifactSlot = 'seal' | 'blade' | 'armor' | 'jade';

export type ArtifactSetId =
  | 'xuanyuan'
  | 'nvwa'
  | 'donghuang'
  | 'shennong'
  | 'hundun'
  | 'pangu';

export type ArtifactStatKey =
  | 'hp'
  | 'hpPct'
  | 'atk'
  | 'atkPct'
  | 'def'
  | 'defPct'
  | 'spd'
  | 'critRate'
  | 'critDmg'
  | 'lifesteal';

export interface BaseStats {
  hp: number;
  atk: number;
  def: number;
  spd: number;
  critRate: number; // 0..1
  critDmg: number;  // e.g. 1.5
  lifesteal: number; // 0..1
}

export type SkillTargetType =
  | 'single_enemy'
  | 'all_enemies'
  | 'lowest_hp_enemy'
  | 'backline_enemy'
  | 'single_ally'
  | 'lowest_hp_ally'
  | 'all_allies'
  | 'self';

export interface SkillEffectTag {
  kind:
    | 'burn'
    | 'poison'
    | 'freeze'
    | 'stun'
    | 'slow'
    | 'charm'
    | 'taunt'
    | 'shield'
    | 'heal'
    | 'revive'
    | 'dispel'
    | 'armor_break'
    | 'speed_up'
    | 'energy'
    | 'crit_up'
    | 'reflect'
    | 'undying'
    | 'dodge'
    | 'atk_speed_stack'
    | 'knockup';
  value?: number;
  duration?: number;
  chance?: number;
}

export interface SkillDef {
  id: string;
  slot: 'basic' | 'ult' | 'passive';
  name: string;
  description: string;
  targetType: SkillTargetType;
  multiplier?: number; // 倍率，如 1.8 = 180% 攻击
  energyGain?: number; // 普攻回能
  energyCost?: number; // 大招耗能（默认 100）
  effects?: SkillEffectTag[];
}

export interface GlobalPassiveDef {
  kind: 'afk_copper_pct';
  value: number; // 如 0.15 表示 +15%
  label: string;
}

export interface SpiritDef {
  id: string;
  name: string;
  title: string;
  glyph: string; // 阶段 1 占位篆风单字/主字
  faction: Faction;
  rarity: Rarity;
  role: SpiritRole;
  archetypeTag: string;
  classicSource: string;
  classicQuote: string;
  lore: string;
  portraitPath: string;
  baseStats: BaseStats;
  skills: [SkillDef, SkillDef, SkillDef];
  globalPassive?: GlobalPassiveDef;
}

export interface SpiritInstance {
  spiritId: string;
  level: number;
  breakTier: number;
  starTier: StarTier;
  shards: number;
  equippedArtifacts: Partial<Record<ArtifactSlot, string>>;
  obtainedAt: number;
}

export interface ArtifactSubstat {
  stat: ArtifactStatKey;
  value: number;
  rolls: number;
}

export interface ArtifactSetDef {
  id: ArtifactSetId;
  name: string;
  shortName: string;
  rarityHint: string;
  accentColor: string;
  glyph: string;
  twoPieceLabel: string;
  fourPieceLabel: string;
  twoPieceBonus: Partial<Record<ArtifactStatKey, number>>;
  fourPieceTag: string;
}

export interface ArtifactInstance {
  id: string;
  setId: ArtifactSetId;
  slot: ArtifactSlot;
  rarity: Rarity;
  level: number; // 0..16
  mainStat: ArtifactStatKey;
  mainValue: number;
  substats: ArtifactSubstat[];
  locked?: boolean;
  equippedBy?: string | null;
}

export interface FactionDef {
  id: Faction;
  name: string;
  shortName: string;
  realmTitle: string;
  motto: string;
  color: string;
  dimBg: string;
  counters: Faction;
  counteredBy: Faction;
  glyph: string;
}

export interface ResonanceTier {
  id: '3' | '3+2' | '4' | '5';
  label: string;
  hpPct: number;
  atkPct: number;
  spdFlat: number;
  critRate: number;
}

export interface EnemyTemplate {
  spiritId: string;
  level: number;
  breakTier: number;
  starTier: StarTier;
  slot: number; // 0..4
  isBoss?: boolean;
  powerScale?: number;
}

export interface StageDef {
  globalStage: number; // 1..100
  chapterIndex: number; // 1..10
  stageIndex: number; // 1..10
  name: string;
  isElite: boolean;
  isBoss: boolean;
  recommendedPower: number;
  firstClearJade: number;
  firstClearTickets: number;
  firstClearCopper: number;
  enemies: EnemyTemplate[];
}

export interface ChapterDef {
  index: number;
  name: string;
  subtitle: string;
  factionBias: Faction;
  ambientColor: string;
  description: string;
}

export type GachaPoolId = 'standard' | 'limited_up';

export interface GachaPoolDef {
  id: GachaPoolId;
  name: string;
  subtitle: string;
  featuredSpiritId?: string;
  singleCostJade: number;
  tenCostJade: number;
  ticketItemName: string;
  rates: Record<Rarity, number>;
  softPityStart: number;
  softPityStep: number;
  hardPity: number;
  wishlistSupported: boolean;
}

export interface GachaRecord {
  id: string;
  poolId: GachaPoolId;
  spiritId: string;
  rarity: Rarity;
  isNew: boolean;
  timestamp: number;
}

export type MallCategory = 'special' | 'pass' | 'jade';

export interface MallRewardBundle {
  jade?: number;
  summonTicket?: number;
  copper?: number;
  spiritExp?: number;
  breakStone?: number;
  spiritId?: string;
  artifactSetId?: ArtifactSetId;
  artifactRarity?: Rarity;
}

export interface MallProductDef {
  id: string;
  category: MallCategory;
  name: string;
  subtitle: string;
  priceRmb: number;
  vipExp: number;
  badge?: string;
  firstDouble?: boolean;
  dailyLimit?: number;
  oneTime?: boolean;
  unlockStage?: number;
  rewards: MallRewardBundle;
  accentColor: string;
}

export interface VipTierDef {
  level: number;
  requiredRmb: number;
  titleFrame: string;
  afkBonusPct: number;
  perks: string[];
}

export interface Currencies {
  copper: number;
  spiritExp: number;
  jade: number;
  summonTicket: number;
  breakStone: number;
  enhanceEssence: number;
}

export interface SaveData {
  schemaVersion: 1;
  player: {
    name: string;
    level: number;
    exp: number;
    createdAt: number;
    lastSavedAt: number;
  };
  currencies: Currencies;
  spirits: Record<string, SpiritInstance>;
  formation: {
    // index 0,1 = 前排; index 2,3,4 = 后排
    slots: (string | null)[];
  };
  artifacts: Record<string, ArtifactInstance>;
  campaign: {
    maxClearedStage: number; // 0 = 尚未通关 1-1
    currentStage: number;    // 1..100
    firstClearedIds: number[];
  };
  tower: {
    highestFloor: number;
  };
  afk: {
    lastClaimAt: number;
  };
  gacha: {
    standardPity: number;
    limitedPity: number;
    totalPulls: number;
    wishlistSpiritId: string | null;
    records: GachaRecord[];
  };
  mall: {
    totalSimulatedRmb: number;
    vipExp: number;
    firstChargeClaimed: boolean;
    firstDoubleUsedIds: string[];
    monthlyCardExpireAt: number;
    growthFundBought: boolean;
    battlePassBought: boolean;
    dailyBoughtDate: string;
    dailyBoughtCounts: Record<string, number>;
    monthlyCardLastClaimDate?: string;
    claimedSpecialIds?: string[];
  };
  codex: {
    unlockedIds: string[];
    claimedRewardIds: string[];
  };
  social?: {
    lastWorshipDate?: string;
    flashDealCooldownUntil?: number;
    claimedFlashDealIds?: string[];
    lastBestRank?: number;
  };
  settings: {
    muted: boolean;
    bgmMuted?: boolean;
    bgmVolume?: number;
    sfxVolume?: number;
    marqueeEnabled?: boolean;
    voiceEnabled?: boolean;
    voiceVolume?: number;
    ultCutinMode?: 'all' | 'once' | 'off';
    autoUlt: boolean;
    battleSpeed: 1 | 2 | 4;
    gmMode: boolean;
    gmRatePreset: 'normal' | 'lucky' | 'emperor';
  };
}

export interface ComputedStats {
  hp: number;
  atk: number;
  def: number;
  spd: number;
  critRate: number;
  critDmg: number;
  lifesteal: number;
  power: number;
}
