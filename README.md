# 山海异灵录

纯前端零后端的 iPhone 竖屏放置抽卡养成 PWA 手游，题材源自《山海经》神兽收集，采用「明刊朱墨套印志」国风视觉体系，融合实时 5v5 自动战斗、画符召唤、器魂淬炼与免费模拟氪金体验。

## 核心玩法模块

- **山海挂机 & 实时战斗**：10 大章节共 100 个主线关卡（每章第 5/10 关为精英/首领），外加「不周山无尽试炼塔」与最长 12 小时的离线挂机灵箱。支持 5v5 前 2 后 3 编队、阵营环状克制（+25%）与共鸣光环、手动/自动大招、1x/2x/4x 倍速与跳过。
- **灵兽养成 & 山海异闻录**：20 位原典神兽，涵盖升级、突破、升星（白/蓝/紫/金/红/彩星）、一键 100% 无损重置、原典古文与白话异闻图鉴领奖，以及支持触控拖拽与手机陀螺仪倾斜的 3D 灵光闪卡。
- **灵坛画符召唤**：常驻池与限定 UP 池（支持心愿单），手指画符启阵、光柱与翻牌演出、十连必出 SR+、50 抽保底 SSR/SP、保底倒计时与召唤记录追踪。
- **秘境 & 上古器魂**：5 阶器魂秘境挑战与定向祈愿、VIP 4 一键扫荡、背囊筛选与批量分解、`+0 → +15` 强化赌副词条及 2/4 件套配装。
- **仙缘珍宝阁（免费模拟氪金）**：首充礼、月卡、基金、战令与多档位仙玉（首充双倍）体验，搭配「空气银行黑卡 · 余额 ∞」假支付结算、VIP 0–15 成长线、现实省钱账单，以及设置页隐藏的 GM 天道神豪开关（默认关闭）。

## 本地开发与校验

```bash
npm install
npm run dev        # 启动本地预览（默认 http://localhost:5173，桌面端自动居中 9:19.5 竖屏画框）
npm run typecheck  # 类型检查（tsconfig.app.json + tsconfig.node.json）
npm test           # 运行 Vitest 单元测试
npm run build      # 生产构建并生成 PWA manifest 与 Workbox 离线缓存
```

## 美术资源一键同步指南（`raw-assets/`）

项目已内置一键压制与同步脚本，不会覆盖或删除 `raw-assets/` 原图；若 `raw-assets/` 中未放入某张图而 `public/` 已存在对应成品（例如 `xuangui.webp`），脚本会安全保留现有文件。

```bash
npm run sync-assets
```

支持的原图扩展名：`.png` / `.jpg` / `.jpeg` / `.webp`（依赖本机 macOS `sips` 与 `cwebp`）。

| 资源类别 | `raw-assets/` 源文件名 | 输出路径与规格 |
| --- | --- | --- |
| App 图标 | `app-icon.*` | `public/icons/apple-touch-icon.png` (180)、`icon-192.png`、`icon-512.png` |
| 主线背景 | `campaign-qingqiu.*` | `public/assets/scenes/campaign-qingqiu.webp` (宽 1080, q85) |
| 召唤祭坛 | `summon-altar.*` | `public/assets/scenes/summon-altar.webp` (宽 640, q85) |
| 20 位神兽立绘 | `<spiritId>.*` | `public/assets/spirits/<spiritId>.webp` (宽 512, q84) |

20 位神兽 `spiritId` 对照：

- **苍青**：`jiuweihu`（青丘九尾狐）、`jumang`（句芒）、`dangkang`（当康）、`chongming`（重明鸟）、`lushu`（鹿蜀）
- **赤曜**：`zhurong`（祝融）、`bifang`（毕方）、`fenghuang`（凤凰）、`xingxing`（狌狌）、`jingwei`（精卫）
- **霜金**：`luwu`（陆吾）、`xingtian`（刑天）、`baize`（白泽）、`zouwu`（驺吾）、`fuzhu`（夫诸）
- **玄冥**：`zhulong`（烛龙）、`kunpeng`（鲲鹏）、`xiangliu`（相柳）、`yinglong`（应龙）、`xuangui`（玄龟）

## GitHub Pages 零配置自动部署

仓库已包含 [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)，会自动设置 `VITE_BASE_PATH="/${{ github.event.repository.name }}/"` 并完成类型检查、测试、构建与 Pages 发布：

```bash
git init
git add .
git commit -m "feat: initial release of shanhai-yilinglu v1.0.0"
git branch -M main
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git push -u origin main
```

推送后打开 GitHub 仓库 → **Settings** → **Pages** → 将 **Build and deployment / Source** 切换为 **GitHub Actions**，等待工作流完成后即可通过 `https://<你的用户名>.github.io/<仓库名>/` 访问。

## iPhone 主屏幕安装与存档备份

1. **添加到主屏幕（全屏离线 PWA）**：在 iPhone 上用 **Safari** 打开部署地址，点击底部「分享」按钮 → 选择「**添加到主屏幕**」→ 确认添加。首次打开并缓存完成后支持断网启动与灵动岛/底部安全区适配。
2. **双保险存档与换机迁移**：日常进度会自动写入 `IndexedDB`（失败时兜底 `localStorage`）并尝试申请持久存储锁。如需清理缓存或更换设备，请点击顶部齿轮打开「设置与双保险存档」：
   - 点击「**复制存档码**」保存 `SHYL1:` 开头的压缩 Base64 字符串；
   - 在新设备粘贴到输入框，点击「**粘贴恢复存档**」即可 100% 还原神兽、器魂、抽卡记录、VIP 与推图进度。
