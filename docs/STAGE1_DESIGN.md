# 《山海异灵录》阶段 1 架构与数值设计文档

## 1. 系统分层架构

纯前端无后端 SPA + PWA，通过严格分层确保阶段 2–5 可零重构增量叠加：

```mermaid
flowchart TD
    UI["React 19 视图层\nMobileViewportShell · 5 Tabs · Modals"]
    STORE["Zustand 状态层\nuseGameStore (UI状态 + 存档镜像)"]
    ENGINE["纯函数引擎层\nformulas.ts · (阶段4) battle.ts · (阶段3) gacha.ts"]
    DATA["静态配置层\nfactions · spirits(20) · artifacts(6) · chapters(100) · mall/vip"]
    STORAGE["双保险持久化层\nIndexedDB (主+备份) · storage.persist() · lz-string Base64 存档码"]

    UI --> STORE
    STORE --> ENGINE
    STORE --> DATA
    ENGINE --> DATA
    STORE --> STORAGE
```

### 目录结构
```text
src/
├── types/game.ts               # 全局领域模型与存档 Schema (v1)
├── data/
│   ├── factions.ts             # 四阵营、克制链、山海共鸣光环
│   ├── spirits.ts              # 20 位《山海经》神兽完整设定与古文摘录
│   ├── artifacts.ts            # 6 大神兵器魂套装与词条池
│   ├── chapters.ts             # 10 大章节 / 100 关 / 无尽试炼塔生成器
│   ├── gacha.ts                # 常驻池 / UP 池概率与保底规则
│   └── mall.ts                 # 模拟氪金商品、首充双倍、VIP 0–15 特权
├── engine/
│   ├── formulas.ts             # 全部纯函数数值公式（带单位换算）
│   └── __tests__/formulas.test.ts
├── storage/
│   ├── idb.ts                  # IndexedDB 主/备槽封装 + localStorage 兜底
│   └── saveCode.ts             # SHYL1 校验和 + lz-string Base64 导入导出
├── store/
│   └── useGameStore.ts         # 全局 Zustand Store + 400ms 防抖刷盘
├── styles/
│   └── tokens.css              # 国风暗金视觉 Token 与 PWA 触控约束
├── components/
│   ├── common/                 # GildedPanel, SealBadge, SpiritCardThumb, SettingsModal
│   ├── layout/                 # MobileViewportShell, TopResourceBar, BottomTabBar
│   └── tabs/                   # Campaign / Spirits / Summon / Realm / Mall
├── App.tsx
└── main.tsx
```

---

## 2. 存档与双保险数据模型

`SaveData`（`schemaVersion: 1`）：
- `player`：道号、玩家等级、经验、当前称号框、创角时间
- `currencies`：`copper`（铜钱）、`spiritExp`（灵气经验）、`jade`（仙玉）、`summonTicket`（召灵符）、`breakStone`（突破石）、`enhanceEssence`（淬器晶砂）
- `spirits`：`Record<spiritId, SpiritInstance>`（等级、突破阶、星级 0–5、碎片、四槽位器魂 ID）
- `formation`：`{ slots: (spiritId | null)[5] }`（`0,1` 前排，`2,3,4` 后排）
- `artifacts`：`Record<instanceId, ArtifactInstance>`（套装、部位、品质、强化等级、主属性、最多 4 条随机副词条）
- `campaign`：最高通关编号 `1..100`、当前选中关卡、已领取首通记录
- `tower`：不周山无尽试炼塔最高层数
- `afk`：`lastClaimAt`（真实时间戳毫秒）、`accumulatedOverflow`
- `gacha`：常驻/UP 池保底计数、心愿单、最近 100 条抽卡记录
- `mall`：`totalSimulatedRmb`、`vipExp`、`firstDoubleUsed`（按档位 ID）、`firstChargeClaimed`、`monthlyCardExpireAt`、`growthFundBought`、`battlePassBought`、`dailyBoughtCount`
- `codex`：已解锁图鉴 ID 与已领取图鉴奖励列表
- `settings`：`muted`、`autoUlt`、`battleSpeed`、`gmMode`、`gmRatePreset`

持久化策略：
1. 主存储：`IndexedDB`（`shanhai_yilinglu_db`，`primary` + `backup_prev` 滚动双槽），启动自动调用 `navigator.storage.persist()`；
2. 防丢：状态变更 `400ms` 防抖落盘，`visibilitychange(hidden)` 与 `pagehide` 立即刷盘；
3. 灾备：压缩存档码格式 `SHYL1:<fnv1a8>:<lzBase64>`，带版本与校验和防损坏。

---

## 3. 核心数值平衡公式

### 3.1 神兽属性成长
- 等级倍率：
  $$M_{\text{lvl}}(L) = 1 + 0.115(L-1) + 0.0042(L-1)^2$$
- 突破倍率（每 20 级可突破 1 阶）：
  $$M_{\text{brk}}(B) = 1.16^B$$
- 星级倍率（白/蓝/紫/金/红/彩 6 阶）：
  $$M_{\text{star}} = [1.00,\ 1.15,\ 1.35,\ 1.62,\ 1.95,\ 2.38]$$
- 基础四维计算（`hp` / `atk` / `def`）：
  $$\text{Stat} = \lfloor (\text{Base} \times M_{\text{lvl}} \times M_{\text{brk}} \times M_{\text{star}} + \text{FlatBonus}) \times (1 + \text{PctBonus} + \text{ResonancePct}) \rfloor$$
- 最终速度与暴击：器魂与共鸣直接叠加（暴击率上限 `100%`）。

### 3.2 战力估算
$$\text{CP} = \lfloor 0.16 \cdot \text{HP} + 2.4 \cdot \text{ATK} + 1.5 \cdot \text{DEF} + 6 \cdot \text{SPD} \rfloor \times \bigl(1 + \text{CritRate} \cdot (\text{CritDmg} - 1)\bigr)$$

### 3.3 阵营克制与山海共鸣
- 环状克制倍率：`赤曜 → 苍青 → 玄冥 → 霜金 → 赤曜`，克制方 `×1.25`，其余 `×1.00`。
- 上阵同阵营共鸣光环（自动取最高生效档位）：
  - **3 同阵营**：全队生命 `+10%`、攻击 `+10%`
  - **3+2 阵营**：全队生命 `+15%`、攻击 `+15%`
  - **4 同阵营**：全队生命 `+20%`、攻击 `+18%`、速度 `+6`
  - **5 同阵营**：全队生命 `+28%`、攻击 `+25%`、速度 `+12`、暴击率 `+8%`

### 3.4 战斗伤害公式（供阶段 4 战斗引擎直接调用）
$$\text{MIT} = \frac{\text{DEF}_{\text{eff}}}{\text{DEF}_{\text{eff}} + 420 + 28 \cdot L_{\text{atk}}}$$
$$\text{DMG} = \max\Bigl(1,\ \lfloor \text{ATK} \cdot K_{\text{skill}} \cdot (1 - \text{MIT}) \cdot M_{\text{faction}} \cdot M_{\text{crit}} \cdot (1 + \text{DmgBonus}) \cdot (1 - \text{DmgReduce}) \rfloor\Bigr)$$

### 3.5 无损重置
升级消耗：铜钱 `120 × L^1.45`、灵气经验 `80 × L^1.38`；突破消耗：突破石 `25 × 2.1^(B-1)` + 铜钱。  
一键无损重置严格按累计投入 **100%** 精确返还铜钱、灵气经验与突破石，鼓励自由尝试阵容。

### 3.6 离线挂机收益（上限 12 小时）
- 有效时长：`t = clamp(now - lastClaimAt, 0, 43200)` 秒（12h）。
- 每分钟基础产出随最高关卡 `S` 递增：
  - 铜钱/分：`round(45 + S * 14 + S^1.35 * 1.4)`
  - 经验/分：`round(32 + S * 10 + S^1.32 * 1.1)`
  - 突破石/时：`round(6 + S * 0.55)`
- **当康全局被动「丰穰祥瑞」**：只要神兽库中拥有 `dangkang`（无需上阵），铜钱收益永久 `×1.15`。
- **VIP 加成**：每级 VIP 叠加挂机产出加成（最高 VIP 15 `+150%`）。
- 随机器魂：每挂满 2 小时产出 1 件当前进度区间品质器魂（上限 6 件/次领取）。

### 3.7 抽卡保底与模拟氪金账单
- 概率：SP `0.8%` / SSR `3.2%` / SR `20%` / R `76%`。
- 保底：十连必出 SR+；第 39 抽起进入软保底（每抽 SSR/SP 率 +6%），第 50 抽必出 SSR/SP。
- VIP 0→15 按累计模拟氪金阶梯晋升（`¥0` 至 `¥50,000`）。
- 省钱换算：顶配 iPhone 按 `¥13,999`/台、奶茶按 `¥22`/杯实时折算。

---

## 4. 20 位核心神兽阵容矩阵

| 阵营 | SP | SSR | SR | R |
|---|---|---|---|---|
| 苍青（东山灵韵） | 句芒（灵祝） | 青丘九尾狐（法灵） | 当康（灵祝·挂机金币+15%）、重明鸟（灵祝） | 鹿蜀（影袭） |
| 赤曜（南荒焚天） | 祝融（法灵） | 毕方（法灵）、凤凰（战狂） | 狌狌（影袭） | 精卫（影袭） |
| 霜金（西极昆仑） | — | 陆吾（盾卫）、刑天（战狂）、白泽（灵祝） | 驺吾（影袭） | 夫诸（法灵） |
| 玄冥（北冥渊海） | 烛龙（法灵） | 鲲鹏（盾卫）、相柳（法灵） | 应龙（战狂） | 玄龟（盾卫） |

---

## 5. 五阶段里程碑与验收标准

1. **阶段 1（当前）**：架构与数值文档、Vite+React+TS+Tailwind+PWA 脚手架、GitHub Pages 自动部署、20 神兽/100 关/6 器魂/商城 VIP 数据、数值单测、IndexedDB + Base64 存档码、国风暗金 5-Tab 竖屏主框架。
2. **阶段 2**：批量生成 20 位神兽统一画风立绘、主城/祭坛背景与专属国风 App 图标，压缩为轻量 WebP 并替换占位。
3. **阶段 3**：画符启阵抽卡系统（光柱/翻牌/震屏/保底与记录）+ 免费模拟氪金商城（空气银行黑卡假支付弹窗、VIP 成长、省钱账单、首充双倍）+ 神兽养成升级/突破/升星/无损重置 + 3D 闪卡原典图鉴。
4. **阶段 4**：5v5 实时自动战斗引擎（前排抗伤、能量蓄满手动/自动放大招、倍速/跳过、大招横幅、克制飘字）+ 10 章推图 + 不周山无尽爬塔 + 完整离线挂机 + 秘境刷器魂与强化副词条。
5. **阶段 5**：Web Audio API 合成国风与假充值音效、3D 陀螺仪/拖动镭射卡面打磨、全流程移动端视口验收、存档导出/导入演练与 GitHub Pages 部署文档。
