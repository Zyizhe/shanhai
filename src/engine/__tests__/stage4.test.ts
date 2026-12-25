import { beforeEach, describe, expect, it } from 'vitest';
import { getStageDef, getTowerFloorConfig } from '@/data/chapters';
import {
  buildAllyBattleUnits,
  buildEnemyBattleUnits,
  createBattleState,
  fastForwardBattle,
  triggerManualUlt,
} from '@/engine/battleEngine';
import { createArtifactInstance } from '@/engine/artifactFactory';
import { enhanceArtifactInstance, rollRealmDrops } from '@/engine/artifactForge';
import { createInitialSave, selectFormationPower, useGameStore } from '@/store/useGameStore';

describe('阶段 4：5v5 实时战斗引擎', () => {
  it('确定性快进能分出胜负并记录伤害与事件', () => {
    const save = createInitialSave(1700000000000);
    const stage = getStageDef(1);
    const ally = buildAllyBattleUnits(save);
    const enemy = buildEnemyBattleUnits(stage.enemies);
    const state = createBattleState({
      allies: ally.units,
      enemies: enemy.units,
      mode: 'campaign',
      title: stage.name,
      allyResonance: ally.resonance,
      enemyResonance: enemy.resonance,
      seed: 42,
    });

    fastForwardBattle(state);
    expect(['victory', 'defeat']).toContain(state.status);
    expect(state.elapsed).toBeGreaterThan(0);
    expect(Object.keys(state.totalDamageByUid).length).toBeGreaterThan(0);
  });

  it('手动大招消耗能量并派发大招特写横幅', () => {
    const save = createInitialSave(1700000000000);
    const ally = buildAllyBattleUnits(save);
    const enemy = buildEnemyBattleUnits(getStageDef(1).enemies);
    ally.units[0].energy = 100;

    const state = createBattleState({
      allies: ally.units,
      enemies: enemy.units,
      mode: 'campaign',
      title: '1-1',
      seed: 7,
    });

    const cast = triggerManualUlt(state, ally.units[0].uid);
    expect(cast).toBe(true);
    expect(ally.units[0].energy).toBe(0);
    expect(state.events.some((e) => e.type === 'ult_banner' && e.unitUid === ally.units[0].uid)).toBe(true);
  });

  it('东皇 4 件套开局 +25 能量，女娲 4 件套开局自带护盾', () => {
    const save = createInitialSave(1700000000000);
    const slots = ['seal', 'blade', 'armor', 'jade'] as const;
    for (const slot of slots) {
      const a1 = createArtifactInstance({ setId: 'donghuang', slot, rarity: 'SSR', rng: () => 0.2 });
      const a2 = createArtifactInstance({ setId: 'nvwa', slot, rarity: 'SSR', rng: () => 0.2 });
      save.artifacts[a1.id] = a1;
      save.artifacts[a2.id] = a2;
      save.spirits.lushu.equippedArtifacts[slot] = a1.id;
      save.spirits.dangkang.equippedArtifacts[slot] = a2.id;
    }

    const ally = buildAllyBattleUnits(save);
    const lushu = ally.units.find((u) => u.spiritId === 'lushu');
    const dangkang = ally.units.find((u) => u.spiritId === 'dangkang');
    expect(lushu?.energy).toBe(25);
    expect(dangkang?.shield).toBeGreaterThan(0);
  });
});

describe('阶段 4：器魂强化赌词条、秘境、推图爬塔与挂机掉落', () => {
  beforeEach(() => {
    useGameStore.setState({ save: createInitialSave(1700000000000) });
  });

  it('秘境掉落与定向祈愿正确入库，强化 +3 触发副词条里程碑', () => {
    const drop = rollRealmDrops({ tier: 3, focusSetId: 'xuanyuan', runs: 1, rng: () => 0.1 });
    expect(drop.artifacts.length).toBeGreaterThanOrEqual(2);
    expect(drop.essence).toBeGreaterThan(0);

    const art = createArtifactInstance({ setId: 'xuanyuan', slot: 'blade', rarity: 'SSR', rng: () => 0.2 });
    let cur = art;
    let hitMilestone = false;
    for (let i = 0; i < 3; i++) {
      const res = enhanceArtifactInstance(cur, () => 0.3);
      cur = res.updated;
      if (res.milestoneHit) hitMilestone = true;
    }
    expect(cur.level).toBe(3);
    expect(cur.mainValue).toBeGreaterThan(art.mainValue);
    expect(hitMilestone).toBe(true);
    expect(cur.substats.reduce((s, x) => s + x.rolls, 0)).toBe(5);
  });

  it('穿戴器魂提升战力，分解跳过锁定和已穿戴器魂', () => {
    const store = useGameStore.getState();
    const powerBefore = selectFormationPower(store.save).totalPower;
    const realmRes = store.completeRealmVictory(1, 'xuanyuan', 1);
    const firstArt = realmRes.artifacts[0];
    const secondArt = realmRes.artifacts[1];

    store.equipArtifact('dangkang', firstArt.id);
    const powerAfter = selectFormationPower(useGameStore.getState().save).totalPower;
    expect(powerAfter).toBeGreaterThan(powerBefore);

    useGameStore.getState().toggleLockArtifact(secondArt.id);
    const salvageAttempt = useGameStore.getState().salvageArtifacts([firstArt.id, secondArt.id]);
    expect(salvageAttempt.count).toBe(0);

    useGameStore.getState().toggleLockArtifact(secondArt.id);
    const salvageOk = useGameStore.getState().salvageArtifacts([secondArt.id]);
    expect(salvageOk.count).toBe(1);
    expect(useGameStore.getState().save.artifacts[firstArt.id]).toBeDefined();
  });

  it('推图首通防重领并自动推进关卡，爬塔更新层数与逢 5 层掉落器魂', () => {
    const rec1 = useGameStore.getState().completeCampaignVictory(1);
    expect(rec1.isFirstClear).toBe(true);
    expect(useGameStore.getState().save.campaign.maxClearedStage).toBe(1);
    expect(useGameStore.getState().save.campaign.currentStage).toBe(2);

    const rec1Again = useGameStore.getState().completeCampaignVictory(1);
    expect(rec1Again.isFirstClear).toBe(false);
    expect(rec1Again.jade).toBe(0);

    const towerCfg = getTowerFloorConfig(5);
    expect(towerCfg.rewardJade).toBeGreaterThan(0);
    const towerRec = useGameStore.getState().completeTowerVictory(5);
    expect(towerRec.isNewRecord).toBe(true);
    expect(towerRec.artifact).toBeDefined();
    expect(useGameStore.getState().save.tower.highestFloor).toBe(5);
  });

  it('离线挂机满 4 小时领取真实生成器魂入库', () => {
    useGameStore.setState((s) => ({
      save: {
        ...s.save,
        afk: { lastClaimAt: Date.now() - 4 * 3600 * 1000 },
      },
    }));
    const receipt = useGameStore.getState().claimAfkPreview();
    expect(receipt).not.toBeNull();
    expect(receipt?.artifacts.length).toBe(2);
    expect(Object.keys(useGameStore.getState().save.artifacts).length).toBe(2);
  });
});
