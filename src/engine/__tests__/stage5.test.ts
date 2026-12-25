import { beforeEach, describe, expect, it } from 'vitest';
import { getStageDef, getTowerFloorConfig } from '@/data/chapters';
import { SPIRIT_MAP } from '@/data/spirits';
import {
  buildAllyBattleUnits,
  buildEnemyBattleUnits,
  createBattleState,
  fastForwardBattle,
} from '@/engine/battleEngine';
import { calcVipTier } from '@/engine/formulas';
import { exportSaveCode, importSaveCode } from '@/storage/saveCode';
import { createInitialSave, useGameStore } from '@/store/useGameStore';

describe('阶段 5：前期关卡与不周山试炼塔数值校准', () => {
  it('1-1 关卡敌方无 SP/SSR 压制，初始 4 兽阵容多 seed 均在 60s 内大捷', () => {
    const save = createInitialSave(1700000000000);
    const stage1 = getStageDef(1);
    for (const enemy of stage1.enemies) {
      expect(['R', 'SR']).toContain(SPIRIT_MAP[enemy.spiritId].rarity);
      expect(enemy.spiritId).not.toBe('dangkang');
    }

    for (const seed of [42, 101, 777]) {
      const ally = buildAllyBattleUnits(save);
      const enemy = buildEnemyBattleUnits(stage1.enemies);
      const state = createBattleState({
        allies: ally.units,
        enemies: enemy.units,
        mode: 'campaign',
        title: stage1.name,
        allyResonance: ally.resonance,
        enemyResonance: enemy.resonance,
        seed,
      });

      fastForwardBattle(state);
      expect(state.status).toBe('victory');
      expect(state.elapsed).toBeLessThan(60);
    }
  });

  it('不周山第 1 层仅包含 R/SR 敌方，初始阵容稳定通关', () => {
    const save = createInitialSave(1700000000000);
    const floor1 = getTowerFloorConfig(1);
    for (const enemy of floor1.enemies) {
      expect(['R', 'SR']).toContain(SPIRIT_MAP[enemy.spiritId].rarity);
    }

    for (const seed of [42, 101]) {
      const ally = buildAllyBattleUnits(save);
      const enemy = buildEnemyBattleUnits(floor1.enemies);
      const state = createBattleState({
        allies: ally.units,
        enemies: enemy.units,
        mode: 'tower',
        title: '不周山 第1层',
        allyResonance: ally.resonance,
        enemyResonance: enemy.resonance,
        seed,
      });

      fastForwardBattle(state);
      expect(state.status).toBe('victory');
      expect(state.elapsed).toBeLessThan(60);
    }
  });
});

describe('阶段 5：全量综合进度 SHYL1 存档码无损往返', () => {
  beforeEach(() => {
    useGameStore.setState({ save: createInitialSave(1700000000000) });
  });

  it('覆盖召唤/保底、模拟氪金 ¥648/VIP、推图、爬塔与 +3 已穿戴锁定器魂的无损导出导入', () => {
    const store = useGameStore.getState();

    // 1. 模拟氪金 ¥648 + 首充礼
    const buyFirst = store.purchaseMallProduct('first_charge_6');
    expect(buyFirst.ok).toBe(true);
    const buy648 = useGameStore.getState().purchaseMallProduct('jade_648');
    expect(buy648.ok).toBe(true);

    // 2. 灵坛召唤十连 + 设置心愿单
    useGameStore.getState().setWishlist('jiuweihu');
    const pullRes = useGameStore.getState().performSummon('limited_up', 10, () => 0.42);
    expect(pullRes.ok).toBe(true);

    // 3. 神兽升级
    const lvRes = useGameStore.getState().levelUpSpirit('dangkang', 5);
    expect(lvRes.ok).toBe(true);

    // 4. 推图至 1-2、爬塔至 2 层
    useGameStore.getState().completeCampaignVictory(1);
    useGameStore.getState().completeCampaignVictory(2);
    useGameStore.getState().completeTowerVictory(1);
    useGameStore.getState().completeTowerVictory(2);

    // 5. 秘境掉器魂、强化到 +3、锁定并穿戴在当康身上
    const realmRes = useGameStore.getState().completeRealmVictory(1, 'xuanyuan', 1);
    const targetArt = realmRes.artifacts[0];
    for (let i = 0; i < 3; i++) {
      const enh = useGameStore.getState().enhanceArtifact(targetArt.id, () => 0.35);
      expect(enh.ok).toBe(true);
    }
    useGameStore.getState().toggleLockArtifact(targetArt.id);
    useGameStore.getState().equipArtifact('dangkang', targetArt.id);

    const beforeSave = useGameStore.getState().save;
    const code = exportSaveCode(beforeSave);
    expect(code.startsWith('SHYL1:')).toBe(true);

    // 模拟清档重置后再粘贴恢复
    useGameStore.setState({ save: createInitialSave(1700000000000) });
    const parsed = importSaveCode(code);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const restored = parsed.data;
    expect(restored.currencies).toEqual(beforeSave.currencies);
    expect(restored.mall.totalSimulatedRmb).toBe(654);
    expect(calcVipTier(restored.mall.totalSimulatedRmb).level).toBe(
      calcVipTier(beforeSave.mall.totalSimulatedRmb).level,
    );
    expect(restored.mall.firstChargeClaimed).toBe(true);
    expect(restored.mall.firstDoubleUsedIds).toContain('jade_648');

    expect(restored.gacha.totalPulls).toBe(10);
    expect(restored.gacha.records).toHaveLength(10);
    expect(restored.gacha.wishlistSpiritId).toBe('jiuweihu');

    expect(restored.campaign.maxClearedStage).toBe(2);
    expect(restored.campaign.currentStage).toBe(3);
    expect(restored.tower.highestFloor).toBe(2);

    const restoredArt = restored.artifacts[targetArt.id];
    expect(restoredArt).toBeDefined();
    expect(restoredArt.level).toBe(3);
    expect(restoredArt.locked).toBe(true);
    expect(restoredArt.equippedBy).toBe('dangkang');
    expect(restoredArt.substats).toEqual(beforeSave.artifacts[targetArt.id].substats);
    expect(restored.spirits.dangkang.level).toBe(beforeSave.spirits.dangkang.level);
    expect(restored.spirits.dangkang.equippedArtifacts[restoredArt.slot]).toBe(targetArt.id);
  });
});
