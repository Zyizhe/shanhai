import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STAGES, getStageDef, getTowerFloorConfig } from '@/data/chapters';
import { SPIRIT_MAP } from '@/data/spirits';
import {
  buildAllyBattleUnits,
  buildEnemyBattleUnits,
  createBattleState,
  stepBattle,
  type BattleEvent,
} from '@/engine/battleEngine';
import { exportSaveCode, importSaveCode } from '@/storage/saveCode';
import { createInitialSave, useGameStore } from '@/store/useGameStore';
import type { Faction } from '@/types/game';

const VALID_FACTIONS: ReadonlySet<Faction> = new Set([
  'cangqing',
  'chiyao',
  'shuangjin',
  'xuanming',
]);

describe('v2.0 关卡与不周山阵容严格去重校验', () => {
  it('100 关主线 STAGES 与不周山 1..100 层每场严格 5 只互异神兽、SP <= 1 且遵守前期校准限制', () => {
    expect(STAGES).toHaveLength(100);

    for (const stage of STAGES) {
      expect(stage.enemies).toHaveLength(5);
      const ids = stage.enemies.map((e) => e.spiritId);
      expect(new Set(ids).size, `主线 ${stage.globalStage} 存在重复神兽`).toBe(5);

      const spCount = stage.enemies.filter(
        (e) => SPIRIT_MAP[e.spiritId].rarity === 'SP',
      ).length;
      expect(spCount, `主线 ${stage.globalStage} SP 数量超出上限`).toBeLessThanOrEqual(1);

      if (stage.globalStage <= 4 && !stage.isBoss) {
        for (const enemy of stage.enemies) {
          expect(['R', 'SR']).toContain(SPIRIT_MAP[enemy.spiritId].rarity);
          expect(enemy.spiritId).not.toBe('dangkang');
        }
      }

      if (stage.globalStage <= 20 && !stage.isBoss) {
        expect(spCount).toBe(0);
      }
    }

    for (let floor = 1; floor <= 100; floor++) {
      const cfg = getTowerFloorConfig(floor);
      expect(cfg.enemies).toHaveLength(5);
      const ids = cfg.enemies.map((e) => e.spiritId);
      expect(new Set(ids).size, `不周山 ${floor} 层存在重复神兽`).toBe(5);

      const spCount = cfg.enemies.filter(
        (e) => SPIRIT_MAP[e.spiritId].rarity === 'SP',
      ).length;
      expect(spCount, `不周山 ${floor} 层 SP 数量超出上限`).toBeLessThanOrEqual(1);

      if (floor <= 4) {
        for (const enemy of cfg.enemies) {
          expect(['R', 'SR']).toContain(SPIRIT_MAP[enemy.spiritId].rarity);
          expect(enemy.spiritId).not.toBe('dangkang');
        }
      }

      if (floor <= 9) {
        expect(spCount).toBe(0);
      }
    }
  });
});

describe('v2.0 战斗引擎三维战报、事件扩展与动势计时器', () => {
  it('实战产生合法三维统计、含 spiritId/faction 的 vfx、含 targetUid 的飘字及正确衰减的三类计时器', () => {
    const save = createInitialSave(1700000000000);
    // 适当提升初始队伍等级以覆盖普攻、大招治疗、受击击退与击杀消散全流程
    save.spirits.dangkang.level = 12;
    save.spirits.xuangui.level = 12;
    save.spirits.lushu.level = 12;
    save.spirits.jingwei.level = 12;

    const stage = getStageDef(4);
    const ally = buildAllyBattleUnits(save);
    const enemy = buildEnemyBattleUnits(stage.enemies);
    const state = createBattleState({
      allies: ally.units,
      enemies: enemy.units,
      mode: 'campaign',
      title: stage.name,
      allyResonance: ally.resonance,
      enemyResonance: enemy.resonance,
      seed: 2026,
    });

    const seenEventIds = new Set<number>();
    const allEvents: BattleEvent[] = [];

    let sawLungeTriggered = false;
    let sawLungeDecayed = false;
    let prevLungeByUid = new Map<string, number>();

    let sawKnockbackTriggered = false;
    let sawKnockbackDecayed = false;
    let prevKnockbackByUid = new Map<string, number>();

    let sawDeathTriggered = false;
    let sawDeathDecayed = false;
    let prevDeathByUid = new Map<string, number>();

    let steps = 0;
    while (state.status === 'running' && steps < 2400) {
      stepBattle(state, 0.05, { autoUlt: true });
      steps++;

      for (const ev of state.events) {
        if (!seenEventIds.has(ev.id)) {
          seenEventIds.add(ev.id);
          allEvents.push(ev);
        }
      }

      for (const unit of state.units) {
        const prevLunge = prevLungeByUid.get(unit.uid) ?? 0;
        if (unit.lungeTimer >= 0.2) sawLungeTriggered = true;
        if (prevLunge > 0 && unit.lungeTimer < prevLunge) sawLungeDecayed = true;
        prevLungeByUid.set(unit.uid, unit.lungeTimer);

        const prevKb = prevKnockbackByUid.get(unit.uid) ?? 0;
        if (unit.knockbackTimer >= 0.06) sawKnockbackTriggered = true;
        if (prevKb > 0 && unit.knockbackTimer < prevKb) sawKnockbackDecayed = true;
        prevKnockbackByUid.set(unit.uid, unit.knockbackTimer);

        const prevDeath = prevDeathByUid.get(unit.uid) ?? 0;
        if (!unit.alive && unit.deathTimer > 0 && unit.deathTimer <= 0.55) {
          sawDeathTriggered = true;
        }
        if (prevDeath > 0 && unit.deathTimer < prevDeath) sawDeathDecayed = true;
        prevDeathByUid.set(unit.uid, unit.deathTimer);
      }
    }

    expect(state.status).toBe('victory');

    // 三维战报统计均为合法非负有限数字（无 NaN）
    for (const map of [
      state.totalDamageByUid,
      state.totalHealingByUid,
      state.totalTakenByUid,
    ]) {
      for (const val of Object.values(map)) {
        expect(Number.isFinite(val)).toBe(true);
        expect(Number.isNaN(val)).toBe(false);
        expect(val).toBeGreaterThanOrEqual(0);
      }
    }
    const totalTaken = Object.values(state.totalTakenByUid).reduce((a, b) => a + b, 0);
    expect(totalTaken).toBeGreaterThan(0);

    // 事件字段完整性：vfx 含 spiritId/faction，floating_text 含 targetUid
    const vfxEvents = allEvents.filter((e) => e.type === 'vfx');
    expect(vfxEvents.length).toBeGreaterThan(0);
    for (const ev of vfxEvents) {
      expect(typeof ev.spiritId).toBe('string');
      expect(ev.spiritId!.length).toBeGreaterThan(0);
      expect(SPIRIT_MAP[ev.spiritId!]).toBeDefined();
      expect(VALID_FACTIONS.has(ev.faction!)).toBe(true);
    }

    const floatEvents = allEvents.filter((e) => e.type === 'floating_text');
    expect(floatEvents.length).toBeGreaterThan(0);
    for (const ev of floatEvents) {
      expect(typeof ev.targetUid).toBe('string');
      expect(ev.targetUid!.length).toBeGreaterThan(0);
    }

    // 普攻/受击/阵亡计时器触发并递减
    expect(sawLungeTriggered).toBe(true);
    expect(sawLungeDecayed).toBe(true);
    expect(sawKnockbackTriggered).toBe(true);
    expect(sawKnockbackDecayed).toBe(true);
    expect(sawDeathTriggered).toBe(true);
    expect(sawDeathDecayed).toBe(true);
  });
});

describe('v2.0 SHYL1 存档码向后兼容与音画设置精确往返', () => {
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
    useGameStore.setState({ save: createInitialSave(1700000000000) });
  });

  afterEach(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    vi.unstubAllGlobals();
  });

  it('导入缺少 bgmMuted/bgmVolume/sfxVolume/ultCutinMode 的老版本 SHYL1 存档码可自动补齐默认值', () => {
    const legacySave = createInitialSave(1700000000000);
    delete legacySave.settings.bgmMuted;
    delete legacySave.settings.bgmVolume;
    delete legacySave.settings.sfxVolume;
    delete legacySave.settings.ultCutinMode;
    legacySave.settings.muted = true;

    const legacyCode = exportSaveCode(legacySave);
    expect(legacyCode.startsWith('SHYL1:')).toBe(true);

    const parsed = importSaveCode(legacyCode);
    expect(parsed.ok).toBe(true);

    // 先把当前 store 改写成非默认值，验证恢复时会覆盖补齐默认设置
    useGameStore.getState().toggleBgmMuted();
    useGameStore.getState().setBgmVolume(0.91);
    useGameStore.getState().setSfxVolume(0.12);
    useGameStore.getState().setUltCutinMode('off');

    const restoreRes = useGameStore.getState().restoreFromCode(legacyCode);
    expect(restoreRes.ok).toBe(true);

    const restoredSettings = useGameStore.getState().save.settings;
    expect(restoredSettings.muted).toBe(true);
    expect(restoredSettings.bgmMuted).toBe(false);
    expect(restoredSettings.bgmVolume).toBe(0.45);
    expect(restoredSettings.sfxVolume).toBe(0.85);
    expect(restoredSettings.ultCutinMode).toBe('all');
  });

  it('导入含新版音频设置与 ultCutinMode: "once" 的 SHYL1 存档码能够 100% 精确往返还原', () => {
    const store = useGameStore.getState();
    store.toggleBgmMuted();
    store.setBgmVolume(0.68);
    store.setSfxVolume(0.32);
    store.setUltCutinMode('once');

    const before = useGameStore.getState().save;
    const code = exportSaveCode(before);
    expect(code.startsWith('SHYL1:')).toBe(true);

    // 重置为初始默认存档后再恢复
    useGameStore.setState({ save: createInitialSave(1700000000000) });

    const directParsed = importSaveCode(code);
    expect(directParsed.ok).toBe(true);
    if (directParsed.ok) {
      expect(directParsed.data.settings.bgmMuted).toBe(true);
      expect(directParsed.data.settings.bgmVolume).toBe(0.68);
      expect(directParsed.data.settings.sfxVolume).toBe(0.32);
      expect(directParsed.data.settings.ultCutinMode).toBe('once');
    }

    const restoreRes = useGameStore.getState().restoreFromCode(code);
    expect(restoreRes.ok).toBe(true);

    const restored = useGameStore.getState().save.settings;
    expect(restored.bgmMuted).toBe(true);
    expect(restored.bgmVolume).toBe(0.68);
    expect(restored.sfxVolume).toBe(0.32);
    expect(restored.ultCutinMode).toBe('once');
    expect(restored.muted).toBe(before.settings.muted);
  });
});
