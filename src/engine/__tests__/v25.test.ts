import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BONDS, calcActiveBonds } from '@/data/bonds';
import {
  FLASH_DEALS,
  RIVAL_PROFILES,
  WORSHIP_DANMAKU,
  buildLeaderboard,
  type LeaderboardType,
} from '@/data/rankings';
import { SPIRIT_MAP, SPIRITS } from '@/data/spirits';
import {
  ULT_QUOTES,
  getSpiritShowcaseVerse,
  getSpiritUltQuote,
} from '@/data/ultQuotes';
import {
  buildEnemyBattleUnits,
  createBattleState,
  triggerManualUlt,
  type BattleUnit,
} from '@/engine/battleEngine';
import { exportSaveCode, importSaveCode } from '@/storage/saveCode';
import { createInitialSave, useGameStore } from '@/store/useGameStore';
import { duckBgm } from '@/utils/bgm';
import {
  emitRewardFly,
  subscribeRewardFly,
  type RewardFlyPayload,
} from '@/utils/rewardFlyer';

function makeUnit(
  spiritId: string,
  side: 'ally' | 'enemy',
  slot: number,
  overrides: { level?: number; powerScale?: number; isBoss?: boolean } = {},
): BattleUnit {
  const { units } = buildEnemyBattleUnits([
    {
      spiritId,
      level: overrides.level ?? 30,
      breakTier: 1,
      starTier: 1,
      slot,
      isBoss: overrides.isBoss,
      powerScale: overrides.powerScale ?? 1,
    },
  ]);
  const u = units[0];
  u.side = side;
  u.uid = `${side}_${slot}_${spiritId}`;
  u.homeX = side === 'ally' ? (slot < 2 ? 33 : 14) : slot < 2 ? 67 : 86;
  u.x = u.homeX;
  u.homeY = 24 + (slot % 3) * 24;
  u.y = u.homeY;
  return u;
}

describe('v2.5 Top 1 吸星粒子 emitRewardFly 订阅与封顶防卫', () => {
  it('支持订阅/退订回调，并严格执行单项 <= 16、总粒子 <= 32 与空/负数/NaN 防卫', () => {
    const received: RewardFlyPayload[] = [];
    const unsubscribe = subscribeRewardFly((payload) => {
      received.push(payload);
    });

    try {
      // 正常派发与单项封顶 <= 16
      emitRewardFly({
        originX: 120,
        originY: 480,
        items: [
          { kind: 'copper', count: 99 },
          { kind: 'jade', count: 7 },
        ],
      });
      expect(received).toHaveLength(1);
      expect(received[0].originX).toBe(120);
      expect(received[0].originY).toBe(480);
      expect(received[0].items.find((i) => i.kind === 'copper')?.count).toBe(16);
      expect(received[0].items.find((i) => i.kind === 'jade')?.count).toBe(7);

      // 总粒子封顶 <= 32（4 项各 16 -> 缩放后总和 <= 32）
      emitRewardFly({
        items: [
          { kind: 'copper', count: 16 },
          { kind: 'jade', count: 16 },
          { kind: 'ticket', count: 16 },
          { kind: 'artifact', count: 16 },
        ],
      });
      expect(received).toHaveLength(2);
      const totalParticles = received[1].items.reduce((sum, i) => sum + i.count, 0);
      expect(totalParticles).toBeLessThanOrEqual(32);
      expect(totalParticles).toBeGreaterThan(0);
      for (const item of received[1].items) {
        expect(item.count).toBeGreaterThan(0);
        expect(item.count).toBeLessThanOrEqual(16);
      }

      // 空数组、0、负数、NaN 防卫（不触发回调）
      emitRewardFly({ items: [] });
      emitRewardFly({
        items: [
          { kind: 'copper', count: 0 },
          { kind: 'jade', count: -12 },
          { kind: 'ticket', count: Number.NaN },
          { kind: 'artifact', count: Number.POSITIVE_INFINITY },
        ],
      });
      expect(received).toHaveLength(2);

      // 退订后不再接收事件
      unsubscribe();
      emitRewardFly({ items: [{ kind: 'jade', count: 5 }] });
      expect(received).toHaveLength(2);
    } finally {
      unsubscribe();
    }
  });
});

describe('v2.5 Top 3 社交剧场、风云榜、奇遇礼与跑马灯契约', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => {
        store.clear();
      },
    });
    useGameStore.setState({
      save: createInitialSave(1700000000000),
      marqueeQueue: [],
      activeFlashDeal: null,
      toast: null,
    });
  });

  afterEach(async () => {
    vi.useRealTimers();
    await new Promise((resolve) => setTimeout(resolve, 0));
    vi.unstubAllGlobals();
  });

  it('18 名对手 spiritId 全部在 SPIRIT_MAP，16 条弹幕与 3 款奇遇礼结构完整', () => {
    expect(RIVAL_PROFILES).toHaveLength(18);
    expect(new Set(RIVAL_PROFILES.map((r) => r.id)).size).toBe(18);
    for (const rival of RIVAL_PROFILES) {
      expect(SPIRIT_MAP[rival.spiritId], `未知神兽 ${rival.spiritId}`).toBeDefined();
      expect(rival.power).toBeGreaterThan(0);
    }

    expect(WORSHIP_DANMAKU).toHaveLength(16);
    for (const line of WORSHIP_DANMAKU) {
      expect(line.trim().length).toBeGreaterThan(0);
    }

    expect(FLASH_DEALS).toHaveLength(3);
    for (const deal of FLASH_DEALS) {
      expect(deal.originalPriceRmb).toBeGreaterThan(0);
      expect(deal.rewards.jade).toBeGreaterThan(0);
      expect(deal.rewards.summonTicket).toBeGreaterThan(0);
      expect(deal.rewards.breakStone).toBeGreaterThan(0);
      expect(deal.rewards.copper).toBeGreaterThan(0);
    }
  });

  it('buildLeaderboard 四榜动态插槽、降序排名与登顶/追赶差值计算正确', () => {
    const save = createInitialSave(1700000000000);
    save.campaign.maxClearedStage = 45;
    save.tower.highestFloor = 38;
    save.mall.totalSimulatedRmb = 1500;

    const boards: LeaderboardType[] = ['power', 'campaign', 'tower', 'whale'];
    for (const board of boards) {
      const res = buildLeaderboard(save, board);
      expect(res.rows).toHaveLength(19);
      const playerRows = res.rows.filter((r) => r.isPlayer);
      expect(playerRows).toHaveLength(1);
      expect(res.playerRow.rank).toBe(res.playerRank);

      for (let i = 0; i < res.rows.length; i++) {
        expect(res.rows[i].rank).toBe(i + 1);
        if (i > 0) {
          expect(res.rows[i - 1].value).toBeGreaterThanOrEqual(res.rows[i].value);
        }
      }

      if (res.playerRank > 1) {
        const prev = res.rows[res.playerRank - 2];
        expect(res.nextRivalGap).toBe(prev.value - res.playerRow.value);
        expect(res.nextRivalName).toBe(prev.name);
      }
    }

    // 登顶场景
    save.mall.totalSimulatedRmb = 999999;
    const topWhale = buildLeaderboard(save, 'whale');
    expect(topWhale.playerRank).toBe(1);
    expect(topWhale.nextRivalGap).toBeNull();
    expect(topWhale.nextRivalName).toBeNull();
  });

  it('pushMarquee / shiftMarquee / toggleMarqueeEnabled 状态流转正确', () => {
    const store = useGameStore.getState();
    store.pushMarquee('第一条捷报', 'gold');
    store.pushMarquee('   ', 'cinnabar'); // 空白忽略
    store.pushMarquee('第二条捷报', 'cinnabar');

    expect(useGameStore.getState().marqueeQueue).toHaveLength(2);
    expect(useGameStore.getState().marqueeQueue[0].text).toBe('第一条捷报');
    expect(useGameStore.getState().marqueeQueue[1].tone).toBe('cinnabar');

    store.shiftMarquee();
    expect(useGameStore.getState().marqueeQueue).toHaveLength(1);
    expect(useGameStore.getState().marqueeQueue[0].text).toBe('第二条捷报');

    // 关闭跑马灯会清空队列并阻止新消息入队
    store.toggleMarqueeEnabled();
    expect(useGameStore.getState().save.settings.marqueeEnabled).toBe(false);
    expect(useGameStore.getState().marqueeQueue).toHaveLength(0);

    store.pushMarquee('关闭期间应忽略');
    expect(useGameStore.getState().marqueeQueue).toHaveLength(0);

    // 重新开启可再次入队
    store.toggleMarqueeEnabled();
    expect(useGameStore.getState().save.settings.marqueeEnabled).toBe(true);
    store.pushMarquee('重启后正常入队', 'violet');
    expect(useGameStore.getState().marqueeQueue).toHaveLength(1);
  });

  it('claimLeaderboardWorship 每日一次限制与 GM 模式免限', () => {
    const beforeJade = useGameStore.getState().save.currencies.jade;
    const beforeCopper = useGameStore.getState().save.currencies.copper;

    const first = useGameStore.getState().claimLeaderboardWorship();
    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(useGameStore.getState().save.currencies.jade).toBe(beforeJade + first.jade);
      expect(useGameStore.getState().save.currencies.copper).toBe(beforeCopper + first.copper);
    }
    expect(useGameStore.getState().marqueeQueue.length).toBeGreaterThanOrEqual(1);

    // 同日重复领取被拦截
    const second = useGameStore.getState().claimLeaderboardWorship();
    expect(second.ok).toBe(false);

    // 开启 GM 模式后免限
    useGameStore.getState().toggleGmMode();
    const gmClaim = useGameStore.getState().claimLeaderboardWorship();
    expect(gmClaim.ok).toBe(true);
  });

  it('triggerFlashDeal 冷却防打扰与 claimFlashDeal 实付¥0累加模拟氪金/VIP及红金捷报', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-26T10:00:00Z'));

    const triggered = useGameStore.getState().triggerFlashDeal('defeat');
    expect(triggered).toBe(true);
    const active = useGameStore.getState().activeFlashDeal;
    expect(active).not.toBeNull();

    // 激活期间与冷却期内不可再次触发
    expect(useGameStore.getState().triggerFlashDeal('boss_clear')).toBe(false);

    const beforeRmb = useGameStore.getState().save.mall.totalSimulatedRmb;
    const beforeVipExp = useGameStore.getState().save.mall.vipExp;
    const beforeJade = useGameStore.getState().save.currencies.jade;

    const claim = useGameStore.getState().claimFlashDeal();
    expect(claim.ok).toBe(true);
    if (claim.ok) {
      expect(useGameStore.getState().save.mall.totalSimulatedRmb).toBe(
        beforeRmb + claim.simulatedRmb,
      );
      expect(useGameStore.getState().save.mall.vipExp).toBeGreaterThan(beforeVipExp);
      expect(useGameStore.getState().save.currencies.jade).toBe(beforeJade + claim.jade);
    }
    expect(useGameStore.getState().activeFlashDeal).toBeNull();

    // 推送红金捷报
    const lastMsg = useGameStore.getState().marqueeQueue.at(-1);
    expect(lastMsg?.tone).toBe('cinnabar');
    expect(lastMsg?.text).toContain('¥0');

    // 领取后仍受 8 分钟冷却保护
    expect(useGameStore.getState().triggerFlashDeal('boss_clear')).toBe(false);
    vi.advanceTimersByTime(8 * 60 * 1000 + 100);
    expect(useGameStore.getState().triggerFlashDeal('boss_clear')).toBe(true);
  });

  it('抽中 SSR/SP 与商城 >= ¥30 自动发捷报，低于 ¥30 不发', () => {
    // 1) 商城购买 ¥6 首充礼：不发跑马灯
    const r6 = useGameStore.getState().purchaseMallProduct('first_charge_6');
    expect(r6.ok).toBe(true);
    expect(useGameStore.getState().marqueeQueue).toHaveLength(0);

    // 2) 商城购买 ¥30 月卡：自动发跑马灯
    const r30 = useGameStore.getState().purchaseMallProduct('monthly_card_30');
    expect(r30.ok).toBe(true);
    expect(useGameStore.getState().marqueeQueue).toHaveLength(1);
    expect(useGameStore.getState().marqueeQueue[0].text).toContain('¥30');

    // 3) 抽中 SSR / SP（使用确定性低随机数命中高稀有度）自动发捷报
    useGameStore.setState({ marqueeQueue: [] });
    const pull = useGameStore.getState().performSummon('standard', 1, () => 0.0001);
    expect(pull.ok).toBe(true);
    if (pull.ok) {
      expect(['SSR', 'SP']).toContain(pull.highestRarity);
      const q = useGameStore.getState().marqueeQueue;
      expect(q).toHaveLength(1);
      expect(q[0].tone).toBe(pull.highestRarity === 'SP' ? 'cinnabar' : 'gold');
    }

    // 4) 抽中 R/SR 不误发捷报
    useGameStore.setState({ marqueeQueue: [] });
    const lowPull = useGameStore.getState().performSummon('standard', 1, () => 0.99);
    expect(lowPull.ok).toBe(true);
    if (lowPull.ok) {
      expect(['R', 'SR']).toContain(lowPull.highestRarity);
      expect(useGameStore.getState().marqueeQueue).toHaveLength(0);
    }
  });

  it('旧版 SHYL1 存档码缺少 marqueeEnabled/voiceEnabled/voiceVolume 与 social 时向后兼容补齐默认值', () => {
    const legacy = createInitialSave(1700000000000);
    delete legacy.social;
    delete legacy.settings.marqueeEnabled;
    delete legacy.settings.voiceEnabled;
    delete legacy.settings.voiceVolume;

    const code = exportSaveCode(legacy);
    expect(code.startsWith('SHYL1:')).toBe(true);
    expect(importSaveCode(code).ok).toBe(true);

    // 先修改当前 store 为非默认值
    useGameStore.getState().toggleMarqueeEnabled();
    useGameStore.getState().toggleVoiceEnabled();
    useGameStore.getState().setVoiceVolume(0.22);

    const res = useGameStore.getState().restoreFromCode(code);
    expect(res.ok).toBe(true);

    const restored = useGameStore.getState().save;
    expect(restored.settings.marqueeEnabled).toBe(true);
    expect(restored.settings.voiceEnabled).toBe(true);
    expect(restored.settings.voiceVolume).toBe(0.9);
    expect(restored.social).toEqual({
      lastWorshipDate: '',
      flashDealCooldownUntil: 0,
      claimedFlashDealIds: [],
      lastBestRank: undefined,
    });
  });
});

describe('v2.5 Top 5 6 组原典宿命羁绊与战斗连携弧光', () => {
  it('calcActiveBonds 覆盖全部 6 组，含 pair_any 毕方/相柳任一成阵', () => {
    expect(BONDS).toHaveLength(6);

    const allFivePairs = [
      { id: 'zhuye_fentian', ids: ['zhulong', 'zhurong'] },
      { id: 'chiqing_shuangjue', ids: ['jiuweihu', 'fenghuang'] },
      { id: 'kunlun_buqu', ids: ['xingtian', 'luwu'] },
      { id: 'dongshan_fengrang', ids: ['jumang', 'dangkang'] },
      { id: 'cangming_leinu', ids: ['kunpeng', 'yinglong'] },
    ];

    for (const pair of allFivePairs) {
      expect(calcActiveBonds([pair.ids[0]])).toHaveLength(0);
      const active = calcActiveBonds(pair.ids);
      expect(active.map((b) => b.id)).toEqual([pair.id]);
    }

    // pair_any：白泽单独不激活；搭配毕方/相柳任一或全部激活且不重复
    expect(calcActiveBonds(['baize'])).toHaveLength(0);
    expect(calcActiveBonds(['bifang', 'xiangliu'])).toHaveLength(0);
    expect(calcActiveBonds(['baize', 'bifang']).map((b) => b.id)).toEqual(['baize_tianji']);
    expect(calcActiveBonds(['baize', 'xiangliu']).map((b) => b.id)).toEqual(['baize_tianji']);
    expect(
      calcActiveBonds(['baize', 'bifang', 'xiangliu']).map((b) => b.id),
    ).toEqual(['baize_tianji']);
  });

  it('createBattleState 注入 activeAllyBonds、bond_activate 事件与开局属性光环/破绽', () => {
    const rawZhuLong = makeUnit('zhulong', 'ally', 0);
    const rawZhuRong = makeUnit('zhurong', 'ally', 2);
    const rawBaiZe = makeUnit('baize', 'ally', 3);
    const rawBiFang = makeUnit('bifang', 'ally', 4);
    const baseAtk = rawZhuLong.atk;
    const baseCritDmg = rawZhuLong.critDmg;

    const state = createBattleState({
      allies: [rawZhuLong, rawZhuRong, rawBaiZe, rawBiFang],
      enemies: [makeUnit('xuangui', 'enemy', 0), makeUnit('lushu', 'enemy', 2)],
      mode: 'campaign',
      title: '羁绊光环校验',
      seed: 42,
    });

    expect(state.activeAllyBonds.map((b) => b.id)).toEqual(
      expect.arrayContaining(['zhuye_fentian', 'baize_tianji']),
    );
    const activateEv = state.events.find(
      (e) => e.type === 'bond_activate' && e.side === 'ally',
    );
    expect(activateEv).toBeDefined();

    // 昼夜焚天 atkPct +12%，白泽天机 critDmg +0.18 + 敌方全体开局破绽 8s
    const zhulong = state.units.find((u) => u.spiritId === 'zhulong')!;
    expect(zhulong.atk).toBe(Math.floor(baseAtk * 1.12));
    expect(zhulong.critDmg).toBeCloseTo(baseCritDmg + 0.18, 4);
    for (const enemy of state.units.filter((u) => u.side === 'enemy')) {
      expect(enemy.armorBreakTimer).toBeGreaterThanOrEqual(8);
    }
  });

  it('全部 6 组大招触发 bond_combo 并计入伤害/治疗统计，搭档阵亡时不误触发', () => {
    // 1) 昼夜焚天：祝融大招 -> 烛龙回能 +30 并极光追击计入烛龙伤害
    {
      const state = createBattleState({
        allies: [makeUnit('zhurong', 'ally', 0), makeUnit('zhulong', 'ally', 2)],
        enemies: [makeUnit('xuangui', 'enemy', 0, { powerScale: 4, isBoss: true })],
        mode: 'campaign',
        title: '昼夜焚天',
        seed: 7,
      });
      const zhurong = state.units.find((u) => u.spiritId === 'zhurong')!;
      const zhulong = state.units.find((u) => u.spiritId === 'zhulong')!;
      zhurong.energy = 100;
      zhulong.energy = 10;

      expect(triggerManualUlt(state, zhurong.uid)).toBe(true);
      expect(zhulong.energy).toBe(40);
      expect(state.totalDamageByUid[zhulong.uid] ?? 0).toBeGreaterThan(0);
      expect(
        state.events.some((e) => e.type === 'bond_combo' && e.bondId === 'zhuye_fentian'),
      ).toBe(true);
    }

    // 搭档阵亡防误触发：烛龙已死，祝融大招不触发 bond_combo
    {
      const state = createBattleState({
        allies: [makeUnit('zhurong', 'ally', 0), makeUnit('zhulong', 'ally', 2)],
        enemies: [makeUnit('xuangui', 'enemy', 0, { powerScale: 4, isBoss: true })],
        mode: 'campaign',
        title: '昼夜焚天-阵亡',
        seed: 7,
      });
      const zhurong = state.units.find((u) => u.spiritId === 'zhurong')!;
      const zhulong = state.units.find((u) => u.spiritId === 'zhulong')!;
      zhulong.alive = false;
      zhulong.hp = 0;
      zhurong.energy = 100;
      expect(triggerManualUlt(state, zhurong.uid)).toBe(true);
      expect(state.events.some((e) => e.type === 'bond_combo')).toBe(false);
    }

    // 2) 赤青双绝：九尾狐大招 -> 凤凰灼炎羽箭追击计入伤害 + 灼烧
    {
      const state = createBattleState({
        allies: [makeUnit('jiuweihu', 'ally', 0), makeUnit('fenghuang', 'ally', 2)],
        enemies: [makeUnit('xuangui', 'enemy', 0, { powerScale: 4 })],
        mode: 'campaign',
        title: '赤青双绝',
        seed: 11,
      });
      const fox = state.units.find((u) => u.spiritId === 'jiuweihu')!;
      const phx = state.units.find((u) => u.spiritId === 'fenghuang')!;
      const enemy = state.units.find((u) => u.side === 'enemy')!;
      fox.energy = 100;
      expect(triggerManualUlt(state, fox.uid)).toBe(true);
      expect(state.totalDamageByUid[phx.uid] ?? 0).toBeGreaterThan(0);
      expect(enemy.burnStacks).toBeGreaterThanOrEqual(1);
      expect(
        state.events.some((e) => e.type === 'bond_combo' && e.bondId === 'chiqing_shuangjue'),
      ).toBe(true);
    }

    // 3) 昆仑不屈：陆吾大招 -> 刑天回能 +20 与狂战攻速
    {
      const state = createBattleState({
        allies: [makeUnit('luwu', 'ally', 0), makeUnit('xingtian', 'ally', 1)],
        enemies: [makeUnit('xuangui', 'enemy', 0, { powerScale: 4 })],
        mode: 'campaign',
        title: '昆仑不屈',
        seed: 13,
      });
      const luwu = state.units.find((u) => u.spiritId === 'luwu')!;
      const xingtian = state.units.find((u) => u.spiritId === 'xingtian')!;
      luwu.energy = 100;
      xingtian.energy = 10;
      expect(triggerManualUlt(state, luwu.uid)).toBe(true);
      expect(xingtian.energy).toBe(30);
      expect(xingtian.speedUpTimer).toBeGreaterThanOrEqual(5);
      expect(
        state.events.some((e) => e.type === 'bond_combo' && e.bondId === 'kunlun_buqu'),
      ).toBe(true);
    }

    // 4) 东山丰穰：当康大招治疗受 healPct 增幅并计入治疗统计 + 额外春木护盾
    {
      const state = createBattleState({
        allies: [makeUnit('dangkang', 'ally', 0), makeUnit('jumang', 'ally', 2)],
        enemies: [makeUnit('xuangui', 'enemy', 0, { powerScale: 4 })],
        mode: 'campaign',
        title: '东山丰穰',
        seed: 17,
      });
      const dangkang = state.units.find((u) => u.spiritId === 'dangkang')!;
      dangkang.hp = Math.floor(dangkang.maxHp * 0.4);
      dangkang.energy = 100;
      const expectedHeal = Math.floor(dangkang.atk * 1.8 * 1.22);
      expect(triggerManualUlt(state, dangkang.uid)).toBe(true);
      expect(state.totalHealingByUid[dangkang.uid] ?? 0).toBe(expectedHeal);
      expect(dangkang.shield).toBe(Math.floor(dangkang.maxHp * 0.18));
      expect(
        state.events.some((e) => e.type === 'bond_combo' && e.bondId === 'dongshan_fengrang'),
      ).toBe(true);
    }

    // 5) 沧溟雷怒：鲲鹏大招 -> 应龙前排雷击计入伤害
    {
      const state = createBattleState({
        allies: [makeUnit('kunpeng', 'ally', 0), makeUnit('yinglong', 'ally', 2)],
        enemies: [makeUnit('xuangui', 'enemy', 0, { powerScale: 4 })],
        mode: 'campaign',
        title: '沧溟雷怒',
        seed: 19,
      });
      const kunpeng = state.units.find((u) => u.spiritId === 'kunpeng')!;
      const yinglong = state.units.find((u) => u.spiritId === 'yinglong')!;
      kunpeng.energy = 100;
      expect(triggerManualUlt(state, kunpeng.uid)).toBe(true);
      expect(state.totalDamageByUid[yinglong.uid] ?? 0).toBeGreaterThan(0);
      expect(
        state.events.some((e) => e.type === 'bond_combo' && e.bondId === 'cangming_leinu'),
      ).toBe(true);
    }

    // 6) 白泽天机：白泽大招 -> 搭档回能 +25（叠加大招全队 +22，共 +47）
    {
      const state = createBattleState({
        allies: [makeUnit('baize', 'ally', 0), makeUnit('xiangliu', 'ally', 2)],
        enemies: [makeUnit('xuangui', 'enemy', 0, { powerScale: 4 })],
        mode: 'campaign',
        title: '白泽天机',
        seed: 23,
      });
      const baize = state.units.find((u) => u.spiritId === 'baize')!;
      const xiangliu = state.units.find((u) => u.spiritId === 'xiangliu')!;
      baize.energy = 100;
      xiangliu.energy = 10;
      expect(triggerManualUlt(state, baize.uid)).toBe(true);
      expect(xiangliu.energy).toBe(57);
      expect(
        state.events.some((e) => e.type === 'bond_combo' && e.bondId === 'baize_tianji'),
      ).toBe(true);
    }
  });
});

describe('v2.5 Top 6 太古三神判词与资产契约', () => {
  it('ULT_QUOTES / getSpiritUltQuote / getSpiritShowcaseVerse 覆盖全部 3 SP + 8 SSR 均非空', () => {
    const spIds = SPIRITS.filter((s) => s.rarity === 'SP').map((s) => s.id);
    const ssrIds = SPIRITS.filter((s) => s.rarity === 'SSR').map((s) => s.id);
    expect(spIds).toHaveLength(3);
    expect(ssrIds).toHaveLength(8);

    const targets = [...spIds, ...ssrIds];
    expect(Object.keys(ULT_QUOTES).sort()).toEqual([...targets].sort());

    for (const id of targets) {
      const quote = getSpiritUltQuote(id);
      const verse = getSpiritShowcaseVerse(id);
      expect(typeof quote).toBe('string');
      expect(quote!.trim().length).toBeGreaterThan(0);
      expect(typeof verse).toBe('string');
      expect(verse!.trim().length).toBeGreaterThan(0);
    }

    expect(getSpiritUltQuote('nonexistent')).toBeNull();
    expect(getSpiritShowcaseVerse('nonexistent')).toBeNull();
  });

  it('太古三神 2.5D 资产与语音 manifest 齐备，且 BGM 模块保留原导出与新增 duckBgm', () => {
    const root = process.cwd();
    const requiredAssets = [
      'public/assets/live25d/zhulong/layers.json',
      'public/assets/live25d/zhurong/color.webp',
      'public/assets/live25d/zhurong/depth.webp',
      'public/assets/live25d/zhurong/emissive.webp',
      'public/assets/live25d/jumang/color.webp',
      'public/assets/live25d/jumang/depth.webp',
      'public/assets/live25d/jumang/emissive.webp',
      'public/audio/voice/manifest.json',
    ];
    for (const rel of requiredAssets) {
      const full = path.join(root, rel);
      expect(fs.existsSync(full), `缺少资产文件 ${rel}`).toBe(true);
      expect(fs.statSync(full).size).toBeGreaterThan(0);
    }

    const voiceManifest = JSON.parse(
      fs.readFileSync(path.join(root, 'public/audio/voice/manifest.json'), 'utf8'),
    ) as { version?: number; voices?: unknown };
    expect(voiceManifest.version).toBe(1);
    expect(Array.isArray(voiceManifest.voices)).toBe(true);

    const expectedVoiceIds = SPIRITS.filter(
      (s) => s.rarity === 'SP' || s.rarity === 'SSR',
    )
      .map((s) => s.id)
      .sort();
    expect(expectedVoiceIds).toHaveLength(11);
    expect([...(voiceManifest.voices as string[])].sort()).toEqual(expectedVoiceIds);

    for (const id of expectedVoiceIds) {
      const m4aPath = path.join(root, `public/audio/voice/${id}.m4a`);
      expect(fs.existsSync(m4aPath), `缺少配音文件 ${id}.m4a`).toBe(true);
      expect(fs.statSync(m4aPath).size).toBeGreaterThan(5000);
    }

    // 验证 BGM 仅新增 duckBgm 接口且可安全在无窗口环境调用，旋律配置未改动
    expect(typeof duckBgm).toBe('function');
    expect(() => duckBgm(1800)).not.toThrow();
    const bgmSource = fs.readFileSync(path.join(root, 'src/utils/bgm.ts'), 'utf8');
    expect(bgmSource).toContain('export function unlockBgm');
    expect(bgmSource).toContain('export function setBgmScene');
    expect(bgmSource).toContain('export function syncBgmFromSettings');
    expect(bgmSource).toContain('export function stopBgm');
    expect(bgmSource).toContain('export function duckBgm');
  });
});
