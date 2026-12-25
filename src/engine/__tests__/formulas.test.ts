import { describe, expect, it } from 'vitest';
import { CHAPTERS, STAGES } from '@/data/chapters';
import { SPIRITS, SPIRIT_MAP } from '@/data/spirits';
import {
  AFK_MAX_SECONDS,
  calcAfkRewards,
  calcBreakthroughCost,
  calcDamage,
  calcFactionResonance,
  calcLevelUpCost,
  calcResetRefund,
  calcSpiritStats,
  calcVipTier,
  calcWalletSavings,
  getFactionMultiplier,
} from '@/engine/formulas';
import { exportSaveCode, importSaveCode } from '@/storage/saveCode';
import { createInitialSave } from '@/store/useGameStore';

describe('《山海异灵录》静态数据完整性', () => {
  it('包含完整 20 位《山海经》神兽且每阵营 5 位', () => {
    expect(SPIRITS).toHaveLength(20);
    const counts = SPIRITS.reduce<Record<string, number>>((acc, s) => {
      acc[s.faction] = (acc[s.faction] ?? 0) + 1;
      return acc;
    }, {});
    expect(counts).toEqual({
      chiyao: 5,
      cangqing: 5,
      xuanming: 5,
      shuangjin: 5,
    });
    for (const s of SPIRITS) {
      expect(s.classicSource.length).toBeGreaterThan(2);
      expect(s.classicQuote.length).toBeGreaterThan(6);
      expect(s.lore.length).toBeGreaterThan(10);
      expect(s.skills).toHaveLength(3);
    }
  });

  it('包含 10 大章节与 100 个关卡，每章第 5/10 关为精英/Boss', () => {
    expect(CHAPTERS).toHaveLength(10);
    expect(STAGES).toHaveLength(100);
    expect(STAGES[4].isElite).toBe(true);
    expect(STAGES[9].isBoss).toBe(true);
    expect(STAGES[99].isBoss).toBe(true);
  });
});

describe('阵营克制与山海共鸣', () => {
  it('四阵营形成严格环状克制且克制方 +25%', () => {
    expect(getFactionMultiplier('chiyao', 'cangqing')).toBe(1.25);
    expect(getFactionMultiplier('cangqing', 'xuanming')).toBe(1.25);
    expect(getFactionMultiplier('xuanming', 'shuangjin')).toBe(1.25);
    expect(getFactionMultiplier('shuangjin', 'chiyao')).toBe(1.25);
    expect(getFactionMultiplier('cangqing', 'chiyao')).toBe(1);
    expect(getFactionMultiplier('chiyao', 'xuanming')).toBe(1);
  });

  it('正确识别 3 / 3+2 / 4 / 5 阵营共鸣', () => {
    expect(calcFactionResonance(['chiyao', 'chiyao'])).toBeNull();
    expect(calcFactionResonance(['chiyao', 'chiyao', 'chiyao', 'cangqing', 'xuanming'])?.id).toBe('3');
    expect(calcFactionResonance(['chiyao', 'chiyao', 'chiyao', 'cangqing', 'cangqing'])?.id).toBe('3+2');
    expect(calcFactionResonance(['cangqing', 'cangqing', 'cangqing', 'cangqing', 'chiyao'])?.id).toBe('4');
    expect(calcFactionResonance(['xuanming', 'xuanming', 'xuanming', 'xuanming', 'xuanming'])?.id).toBe('5');
  });
});

describe('属性成长、伤害与无损重置', () => {
  it('属性随等级、突破、星级严格单调递增', () => {
    const def = SPIRIT_MAP['jiuweihu'];
    const s1 = calcSpiritStats(def, { level: 1, breakTier: 0, starTier: 0 });
    const s2 = calcSpiritStats(def, { level: 20, breakTier: 0, starTier: 0 });
    const s3 = calcSpiritStats(def, { level: 20, breakTier: 1, starTier: 0 });
    const s4 = calcSpiritStats(def, { level: 20, breakTier: 1, starTier: 3 });

    expect(s2.power).toBeGreaterThan(s1.power);
    expect(s3.power).toBeGreaterThan(s2.power);
    expect(s4.power).toBeGreaterThan(s3.power);
  });

  it('伤害公式克制与暴击倍率正确生效', () => {
    const base = calcDamage({
      atk: 1000,
      skillMultiplier: 1.5,
      defenderDef: 300,
      attackerLevel: 20,
      attackerFaction: 'chiyao',
      defenderFaction: 'shuangjin',
      isCrit: false,
    });
    const countered = calcDamage({
      atk: 1000,
      skillMultiplier: 1.5,
      defenderDef: 300,
      attackerLevel: 20,
      attackerFaction: 'chiyao',
      defenderFaction: 'cangqing',
      isCrit: false,
    });
    expect(countered.isCounter).toBe(true);
    expect(countered.damage).toBeGreaterThan(base.damage);
    expect(countered.damage / base.damage).toBeCloseTo(1.25, 1);
  });

  it('无损重置精确返还全部升级与突破消耗', () => {
    let expectedCopper = 0;
    let expectedExp = 0;
    let expectedStone = 0;
    for (let l = 1; l < 25; l++) {
      const c = calcLevelUpCost(l);
      expectedCopper += c.copper;
      expectedExp += c.spiritExp;
    }
    for (let b = 1; b <= 1; b++) {
      const c = calcBreakthroughCost(b);
      expectedCopper += c.copper;
      expectedStone += c.breakStone;
    }
    const refund = calcResetRefund(25, 1);
    expect(refund).toEqual({
      copper: expectedCopper,
      spiritExp: expectedExp,
      breakStone: expectedStone,
    });
  });
});

describe('离线挂机、VIP 与省钱账单', () => {
  it('离线挂机严格 12 小时封顶，且当康全局被动提升铜钱 +15%', () => {
    const withoutDk = calcAfkRewards({
      maxClearedStage: 10,
      elapsedSeconds: 3600,
      ownedSpiritIds: ['xuangui'],
      vipLevel: 0,
    });
    const withDk = calcAfkRewards({
      maxClearedStage: 10,
      elapsedSeconds: 3600,
      ownedSpiritIds: ['xuangui', 'dangkang'],
      vipLevel: 0,
    });
    expect(withDk.dangkangBonusActive).toBe(true);
    expect(withDk.copper / withoutDk.copper).toBeCloseTo(1.15, 1);

    const capped = calcAfkRewards({
      maxClearedStage: 10,
      elapsedSeconds: AFK_MAX_SECONDS + 99999,
      ownedSpiritIds: ['dangkang'],
      vipLevel: 0,
    });
    expect(capped.clampedSeconds).toBe(AFK_MAX_SECONDS);
    expect(capped.isCapped).toBe(true);
    expect(capped.artifactDrops).toBe(6);
  });

  it('VIP 阶梯与省钱换算精确匹配', () => {
    expect(calcVipTier(0).level).toBe(0);
    expect(calcVipTier(6).level).toBe(1);
    expect(calcVipTier(648).level).toBe(6);
    expect(calcVipTier(50000).level).toBe(15);
    expect(calcVipTier(999999).level).toBe(15);

    const savings = calcWalletSavings(13999);
    expect(savings.actualSpentRmb).toBe(0);
    expect(savings.iphonesSaved).toBe(1);
    expect(savings.milkTeasSaved).toBe(Math.floor(13999 / 22));
  });
});

describe('Base64 压缩存档码编解码与防篡改', () => {
  it('可无损导出与导入并拒绝篡改', () => {
    const sample = createInitialSave(1700000000000);
    const code = exportSaveCode(sample);
    expect(code.startsWith('SHYL1:')).toBe(true);

    const restored = importSaveCode(code);
    expect(restored.ok).toBe(true);
    if (restored.ok) {
      expect(restored.data.currencies.jade).toBe(sample.currencies.jade);
      expect(Object.keys(restored.data.spirits)).toEqual(Object.keys(sample.spirits));
    }

    const parts = code.split(':');
    const tamperedMid = parts[2].slice(0, 12) + (parts[2][12] === 'A' ? 'B' : 'A') + parts[2].slice(13);
    const bad = importSaveCode(`${parts[0]}:${parts[1]}:${tamperedMid}`);
    expect(bad.ok).toBe(false);

    const badChecksum = importSaveCode(`${parts[0]}:00000000:${parts[2]}`);
    expect(badChecksum.ok).toBe(false);
  });
});
