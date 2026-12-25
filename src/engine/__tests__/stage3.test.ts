import { beforeEach, describe, expect, it } from 'vitest';
import { RARITY_META, STAR_META } from '@/data/factions';
import { createArtifactInstance } from '@/engine/artifactFactory';
import { rollSummon } from '@/engine/gacha';
import { createInitialSave, useGameStore } from '@/store/useGameStore';

describe('阶段 3：抽卡引擎与保底', () => {
  it('第 50 抽必出 SSR/SP 且出金后保底归零', () => {
    const out = rollSummon({
      poolId: 'standard',
      count: 1,
      currentPity: 49,
      wishlistSpiritId: 'jiuweihu',
      gmMode: false,
      gmRatePreset: 'normal',
      ownedSpiritIds: [],
      rng: () => 0.99,
    });
    expect(out.results).toHaveLength(1);
    expect(['SSR', 'SP']).toContain(out.results[0].rarity);
    expect(out.nextPity).toBe(0);
  });

  it('十连全 R 时第 10 抽保底升级为 SR+', () => {
    const out = rollSummon({
      poolId: 'standard',
      count: 10,
      currentPity: 0,
      wishlistSpiritId: null,
      gmMode: false,
      gmRatePreset: 'normal',
      ownedSpiritIds: [],
      rng: () => 0.95,
    });
    expect(out.results).toHaveLength(10);
    expect(out.results.some((r) => r.rarity !== 'R')).toBe(true);
    expect(out.results[9].rarity).toBe('SR');
  });

  it('重复神兽自动转化为对应星魂碎片', () => {
    const out = rollSummon({
      poolId: 'limited_up',
      count: 1,
      currentPity: 49,
      wishlistSpiritId: 'jiuweihu',
      gmMode: false,
      gmRatePreset: 'normal',
      ownedSpiritIds: ['jiuweihu'],
      rng: () => 0.3, // 高概率命中 SP 或心愿 SSR
    });
    const first = out.results[0];
    if (!first.isNew) {
      expect(first.shardsGained).toBe(RARITY_META[first.rarity].dupShards);
    }
  });

  it('GM 天命欧帝预设必出 SR 以上且高概率 SSR/SP', () => {
    const out = rollSummon({
      poolId: 'standard',
      count: 10,
      currentPity: 0,
      wishlistSpiritId: null,
      gmMode: true,
      gmRatePreset: 'emperor',
      ownedSpiritIds: [],
      rng: () => 0.1, // < 0.25 SP
    });
    expect(out.results.every((r) => r.rarity === 'SP')).toBe(true);
  });
});

describe('阶段 3：器魂工厂与商城/养成 Store 闭环', () => {
  beforeEach(() => {
    useGameStore.setState({ save: createInitialSave(1700000000000) });
  });

  it('createArtifactInstance 生成合法轩辕剑魄传说器魂', () => {
    const art = createArtifactInstance({
      setId: 'xuanyuan',
      slot: 'blade',
      rarity: 'SSR',
      rng: () => 0.4,
    });
    expect(art.setId).toBe('xuanyuan');
    expect(art.slot).toBe('blade');
    expect(art.substats).toHaveLength(4);
    const uniqueStats = new Set(art.substats.map((s) => s.stat));
    expect(uniqueStats.size).toBe(4);
  });

  it('¥6 首充礼发九尾狐+传说器魂+VIP1；¥648 首充双倍且有节奏模式限购', () => {
    const store = useGameStore.getState();
    const res1 = store.purchaseMallProduct('first_charge_6');
    expect(res1.ok).toBe(true);
    if (res1.ok) {
      expect(res1.receipt.spiritGranted?.spiritId).toBe('jiuweihu');
      expect(res1.receipt.artifactGranted?.setId).toBe('xuanyuan');
      expect(res1.receipt.newVipLevel).toBe(1);
    }
    expect(useGameStore.getState().save.spirits['jiuweihu']).toBeDefined();
    expect(useGameStore.getState().purchaseMallProduct('first_charge_6').ok).toBe(false);

    // ¥648 首充双倍
    const jadeBefore = useGameStore.getState().save.currencies.jade;
    const res648 = useGameStore.getState().purchaseMallProduct('jade_648');
    expect(res648.ok).toBe(true);
    if (res648.ok) {
      expect(res648.receipt.isFirstDouble).toBe(true);
      expect(res648.receipt.jadeGranted).toBe(129600);
      expect(res648.receipt.newVipLevel).toBe(6);
    }
    expect(useGameStore.getState().save.currencies.jade).toBe(jadeBefore + 129600);

    // 第二次买 648 无双倍；每日限购 3 次
    const res648b = useGameStore.getState().purchaseMallProduct('jade_648');
    expect(res648b.ok).toBe(true);
    if (res648b.ok) expect(res648b.receipt.isFirstDouble).toBe(false);
    expect(useGameStore.getState().purchaseMallProduct('jade_648').ok).toBe(true);
    expect(useGameStore.getState().purchaseMallProduct('jade_648').ok).toBe(false);
  });

  it('升级、突破、100% 无损重置资源完全守恒', () => {
    // 给足测试资源
    useGameStore.setState((state) => ({
      save: {
        ...state.save,
        currencies: {
          ...state.save.currencies,
          copper: 500000,
          spiritExp: 500000,
          breakStone: 500,
        },
        spirits: {
          ...state.save.spirits,
          dangkang: {
            ...state.save.spirits.dangkang,
            level: 1,
            breakTier: 0,
            shards: STAR_META[0].shardCost,
          },
        },
      },
    }));

    const baseCurrencies = { ...useGameStore.getState().save.currencies };

    // 升到 20 级并突破
    expect(useGameStore.getState().levelUpSpirit('dangkang', 5).ok).toBe(true);
    expect(useGameStore.getState().levelUpSpirit('dangkang', 5).ok).toBe(true);
    expect(useGameStore.getState().levelUpSpirit('dangkang', 5).ok).toBe(true);
    expect(useGameStore.getState().levelUpSpirit('dangkang', 5).ok).toBe(true);
    expect(useGameStore.getState().save.spirits.dangkang.level).toBe(20);
    expect(useGameStore.getState().breakthroughSpirit('dangkang').ok).toBe(true);
    expect(useGameStore.getState().save.spirits.dangkang.breakTier).toBe(1);

    // 升星
    expect(useGameStore.getState().ascendSpiritStar('dangkang').ok).toBe(true);
    expect(useGameStore.getState().save.spirits.dangkang.starTier).toBe(1);

    // 无损重置应 100% 返还铜钱/灵气/突破石且保留星级
    expect(useGameStore.getState().resetSpirit('dangkang').ok).toBe(true);
    const after = useGameStore.getState().save;
    expect(after.spirits.dangkang.level).toBe(1);
    expect(after.spirits.dangkang.breakTier).toBe(0);
    expect(after.spirits.dangkang.starTier).toBe(1);
    expect(after.currencies.copper).toBe(baseCurrencies.copper);
    expect(after.currencies.spiritExp).toBe(baseCurrencies.spiritExp);
    expect(after.currencies.breakStone).toBe(baseCurrencies.breakStone);
  });

  it('图鉴领奖防重复领取', () => {
    const first = useGameStore.getState().claimCodexReward('dangkang');
    expect(first.ok).toBe(true);
    expect(useGameStore.getState().claimCodexReward('dangkang').ok).toBe(false);
    const all = useGameStore.getState().claimAllCodexRewards();
    expect(all.ok).toBe(true);
    if (all.ok) expect(all.count).toBe(3); // 剩余 xuangui, lushu, jingwei
    expect(useGameStore.getState().claimAllCodexRewards().ok).toBe(false);
  });
});
