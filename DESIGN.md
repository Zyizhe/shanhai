---
name: 《山海异灵录》
description: 明刊朱墨套印志——亮白桑皮纸、松烟实墨、朱砂套印与黑口鱼尾装帧的竖屏《山海经》放置手游设计系统。
colors:
  paper-base: "#F5F1E8"
  paper-leaf: "#FAF7F0"
  paper-well: "#EBE4D5"
  paper-edge: "#D8CEBC"
  desk-backdrop: "#1F1C18"
  ink-primary: "#171614"
  ink-secondary: "#4B453C"
  ink-muted: "#6A6256"
  cinnabar: "#C62F24"
  cinnabar-deep: "#9F2219"
  cinnabar-text: "#B4251B"
  cinnabar-wash: "#F5E0DC"
  faction-chiyao: "#B8291E"
  faction-chiyao-bg: "#F4DFDC"
  faction-cangqing: "#1C634D"
  faction-cangqing-bg: "#DCECE5"
  faction-xuanming: "#1B4163"
  faction-xuanming-bg: "#DDE7F0"
  faction-shuangjin: "#7D5710"
  faction-shuangjin-bg: "#F1E6CC"
  rarity-r: "#284B6E"
  rarity-r-bg: "#E4ECF2"
  rarity-sr: "#5B337A"
  rarity-sr-bg: "#EDE4F5"
  rarity-ssr: "#8A5C0C"
  rarity-ssr-bg: "#F6E9C8"
  rarity-sp: "#FAF7F0"
  rarity-sp-bg: "#C62F24"
typography:
  display:
    fontFamily: '"Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", Georgia, serif'
    fontSize: "20px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "0.06em"
  cta-stamp:
    fontFamily: '"Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", Georgia, serif'
    fontSize: "19px"
    fontWeight: 900
    lineHeight: 1
    letterSpacing: "0.12em"
  headline:
    fontFamily: '"Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", Georgia, serif'
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "0.06em"
  title:
    fontFamily: '"Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", Georgia, serif'
    fontSize: "13px"
    fontWeight: 700
    lineHeight: 1.35
    letterSpacing: "0.04em"
  body:
    fontFamily: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, -apple-system, sans-serif'
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  label:
    fontFamily: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, -apple-system, sans-serif'
    fontSize: "10px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.04em"
rounded:
  none: "0px"
  seal: "1px"
  folio: "2px"
  shell: "4px"
spacing:
  hair: "3px"
  xs: "4px"
  sm: "8px"
  md: "12px"
  sheet: "14px"
  lg: "16px"
components:
  button-chop-cinnabar:
    backgroundColor: "{colors.cinnabar}"
    textColor: "{colors.paper-leaf}"
    typography: "{typography.cta-stamp}"
    rounded: "{rounded.folio}"
    padding: "0 14px"
    height: "46px"
  button-chop-cinnabar-hover:
    backgroundColor: "{colors.cinnabar-deep}"
    textColor: "{colors.paper-leaf}"
  button-chop-ink:
    backgroundColor: "{colors.ink-primary}"
    textColor: "{colors.paper-leaf}"
    typography: "{typography.label}"
    rounded: "{rounded.folio}"
    padding: "6px 10px"
  button-chop-paper:
    backgroundColor: "{colors.paper-leaf}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.folio}"
    padding: "8px 12px"
  button-chop-paper-hover:
    backgroundColor: "{colors.paper-well}"
    textColor: "{colors.ink-primary}"
  seal-cinnabar:
    backgroundColor: "{colors.cinnabar}"
    textColor: "{colors.paper-leaf}"
    typography: "{typography.label}"
    rounded: "{rounded.seal}"
    padding: "1px 6px"
  seal-gold:
    backgroundColor: "{colors.faction-shuangjin-bg}"
    textColor: "{colors.faction-shuangjin}"
    typography: "{typography.label}"
    rounded: "{rounded.seal}"
    padding: "1px 6px"
  seal-jade:
    backgroundColor: "{colors.faction-cangqing-bg}"
    textColor: "{colors.faction-cangqing}"
    typography: "{typography.label}"
    rounded: "{rounded.seal}"
    padding: "1px 6px"
  seal-ink:
    backgroundColor: "{colors.paper-leaf}"
    textColor: "{colors.ink-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.seal}"
    padding: "1px 6px"
  folio-frame:
    backgroundColor: "{colors.paper-leaf}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.folio}"
    padding: "10px 12px"
  folio-box:
    backgroundColor: "{colors.paper-leaf}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.folio}"
    padding: "10px 12px"
  folio-well:
    backgroundColor: "{colors.paper-well}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.folio}"
    padding: "8px 10px"
  fishtail-divider:
    backgroundColor: "{colors.ink-primary}"
    textColor: "{colors.paper-base}"
    typography: "{typography.title}"
    rounded: "{rounded.none}"
    padding: "5px 10px"
  top-resource-bar:
    backgroundColor: "{colors.ink-primary}"
    textColor: "{colors.paper-leaf}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "8px 10px"
  bottom-tab-bar:
    backgroundColor: "{colors.paper-well}"
    textColor: "{colors.ink-secondary}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "8px 0"
---

# Design System: 《山海异灵录》

## Overview

**Creative North Star: "明刊朱墨套印志"**

《山海异灵录》以明代朱墨双色木刻套印典籍为视觉母体：全站建立在明亮清爽的桑皮纸面之上，由浓郁松烟实墨构筑黑口双线书框、鱼尾分隔带与排线山河版画，以克制而饱满的朱砂完成核心行动落印、进度游标与核验印鉴。整体密度紧凑利落、层级靠纸阶与线框粗细成立，兼顾单手 2–5 分钟高频操作与《山海经》典籍阅览质感。

系统明确摒弃暗紫底加细金边通用卡片与做旧发黄羊皮纸卷轴两类模板套路，彻底移除 `lucide-react` 图标引用与毛玻璃浮层；一切装饰元素均服务于信息分组、阵营辨识与读数核验。本规范以当前已落地源码（`src/styles/tokens.css`、`src/index.css`、`src/components/**`、`index.html`、`vite.config.ts`）为唯一事实来源。

**Key Characteristics:**
- 亮白桑皮纸三阶底面（主版纸叶 / 基底纸 / 凹陷纸栏）叠加松烟实墨高对比排版。
- 双线黑口框、松烟黑底鱼尾分隔带与 `0–2px` 锐利直角印鉴构成全站结构骨架。
- 27 枚统一 `1.75px` 方角几何 SVG 木刻符号（`WoodcutIcons.tsx`）取代通用线性图标库。
- 账簿化刻线列表与单轨朱砂进度尺替代均分 KPI 圆角小格与多层嵌套卡片。
- 零外部中文字体网络阻塞，断网 PWA 秒开，全站数值强制 `tabular-nums`。
- 招牌动效限于三处：朱印落章微压感（`110ms`）、切页翻叶微升（`180ms`）、单轨朱砂游标细环呼吸。

## Colors

色板围绕“亮白桑皮纸 + 松烟实墨 + 朱砂套印”建立，并以低饱和矿物淡套色承载四阵营、四稀有度与六器魂套装的分类辨识。所有常用前景/背景组合均已实测满足 WCAG AA（≥ 4.75:1）。

### Primary
- **朱砂实印 (`cinnabar`)**：主行动按钮（`迎战关卡`、`十连启阵`、商城 `¥` 购买）、顶栏「灵」章与 `¥0` 印、10 关及 12h 进度填充、SP 兽牌反白徽章及底部选中顶带。与纸叶白字对比度实测 `5.12:1`。
- **深朱压印 (`cinnabar-deep`)**：朱砂大印悬停态与主按钮内嵌推荐战力签底色，提供按压明度回落。
- **纸面朱字 (`cinnabar-text`)**：专用于纸面上的朱色数值与标题前缀（如关卡号 `1-1`、铜钱收益、累计模拟金额、当前关隘进度、保底刻度重点），比实印色更深一阶以确保 `6.09:1`（`paper-leaf`）/ `5.78:1`（`paper-base`）可读性。
- **淡朱洗底 (`cinnabar-wash`)**：挂机灵箱图标槽、重置存档警示按钮及 GM 激活项的轻浅套色底。

### Secondary
- **赤曜印色 (`faction-chiyao` / `faction-chiyao-bg`)**：南荒焚天阵营专属墨字与淡底（对比度 `4.87:1`），同时用于神农器魂淡套色。
- **苍青印色 (`faction-cangqing` / `faction-cangqing-bg`)**：东山灵韵阵营、当康全局被动核验印、灵气数值与 `jade` 语义印鉴（对比度 `5.84:1`），兼用于女娲器魂淡套色。
- **玄冥印色 (`faction-xuanming` / `faction-xuanming-bg`)**：北冥渊海阵营、突破石数值、不周山试炼塔图标槽（对比度 `8.45:1`），兼用于东皇器魂淡套色。
- **霜金印色 (`faction-shuangjin` / `faction-shuangjin-bg`)**：西极昆仑阵营与 `gold` 语义印鉴（如收录计数、精英关隘、商城推荐角标，对比度 `5.22:1`），兼用于轩辕器魂淡套色。

### Tertiary
- **稀有度玄蓝 (`rarity-r` / `rarity-r-bg`)**：R 品阶角标（对比度 `7.57:1`）。
- **稀有度绛紫 (`rarity-sr` / `rarity-sr-bg`)**：SR 品阶角标（对比度 `7.74:1`），兼用于混沌器魂淡套色。
- **稀有度琥珀 (`rarity-ssr` / `rarity-ssr-bg`)**：SSR 品阶角标及内缩双线套印边框（对比度 `4.81:1`）。
- **稀有度朱地反白 (`rarity-sp` / `rarity-sp-bg`)**：SP 品阶印鉴采用朱砂实底配纸白字与双黑口框（对比度 `5.12:1`），兽牌底栏反转为松烟黑底，不使用七彩虹光渐变。

### Neutral
- **桑皮基底 (`paper-base`)**：全局页面与 `<main>` 底色、PWA manifest `background_color`。
- **上印纸叶 (`paper-leaf`)**：`.folio-frame` / `.folio-box` 主版面、兽牌铭牌、弹窗内衬与深底反白文字。
- **凹陷纸栏 (`paper-well`)**：`.folio-well`、底部 5-Tab 栏、顶部 10 关刻度底带、进度条轨道与滚动条轨道。
- **纸缘分隔 (`paper-edge`)**：账簿内部分项细分隔线与深底次要文字。
- **松烟实墨 (`ink-primary`)**：全局边框、顶部资源栏、鱼尾分隔带、空气银行黑卡头栏、HTML `theme-color` 及正文主墨（对比度 `16.04:1` on `paper-base` / `16.9:1` on `paper-leaf`）。悬停态微提至 `#2A2722`。
- **次墨 (`ink-secondary`)**：副标题、说明文案、未选中 Tab 标签及未入册铭牌字（对比度 `8.41:1` / `8.86:1`）。
- **淡墨 (`ink-muted`)**：时间戳、刻度辅助数、占位提示及排排副注（对比度 `5.33:1` on `paper-base` / `4.75:1` on `paper-well`）。
- **深木书案 (`desk-backdrop`)**：宽屏桌面端 `>= 520px` 画框外环境底色，以 `#28241E` → `#1F1C18` → `#161411` 极缓径向过渡承托竖屏书匣。
- **组件局部辅助底色**：木刻近景崖面浅纸 `#DCD3C1`、未入册图版淡灰纸 `#EAE4D9`、盘古器魂石青灰 `#E6E0D3`。

### Named Rules
- **The Print-Paper Contrast Rule.** 纸面文字禁用 `cinnabar` 充当正文细字，一律改用加深一阶的 `cinnabar-text`；未入册兽牌仅允许对上部图版区降噪（`opacity: 0.70–0.75` + 灰度），底部铭牌必须保持 100% 不透明实底。
- **The Restrained Overprint Rule.** 朱砂只承载核心行动印、进度游标、活跃状态与「实付 ¥0」核验，严禁大面积铺满整屏背景；四阵营与六器魂套装均只使用低饱和矿物淡套色，杜绝荧光霓虹色。
- **The No-Neon-Rarity Rule.** SP 稀有度通过朱砂实底、双线黑口框与反墨姓名栏建立最高层级，禁止彩虹渐变边框或发光文字。

## Typography

**Display Font:** `"Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", Georgia, serif`（本地零外链宋体栈，断网秒开）  
**Body Font:** `"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, -apple-system, sans-serif`（本地系统无衬线栈）  
**Mono Font:** 系统等宽栈（仅用于 `SettingsModal.tsx` 存档码 `<textarea>`）

**Character:** 刊刻宋体承担章节卷题、神兽名、器魂名、原典引文与朱砂主印，建立典籍质感；紧凑无衬线承担按钮附注、进度数据与长段说明，在 390px 窄屏内保持清晰锐利。

### Hierarchy
- **Display** (`700`, `18px–22px`, `line-height: 1.25`, `letter-spacing: 0.05em–0.14em`): 关卡主标题（`CampaignTab` `20px`）、各卷页头（`18px–19px`）及展卷加载页标题（`22px`）。
- **CTA Stamp** (`900`, `19px`, `line-height: 1`, `letter-spacing: 0.12em`): `迎战关卡` 主朱砂大印专用；显式声明 `-webkit-font-smoothing: auto` 避免反白宋体笔锋在朱红底上发细。
- **Headline** (`700`, `15px–16px`, `line-height: 1.3`, `letter-spacing: 0.06em`): 挂机灵箱、设置弹窗、器魂秘境横幅及商城仙玉面额标题。
- **Title** (`700`, `12px–14px`, `line-height: 1.35`, `letter-spacing: 0.04em–0.08em`): 鱼尾分隔带标题（`12px`）、神兽卡名、技能名、器魂套装名、原典古文摘录（`14px`）。
- **Body** (`400–500`, `11px–12px`, `line-height: 1.5–1.6`): 说明段落、技能效果、存档状态与保底规则注脚。
- **Label** (`600–700`, `9px–11px`, `line-height: 1.2`, `letter-spacing: 0.04em`): 印鉴徽章、顶部资源签、进度刻度、阵营眉批与底栏标签。

### Named Rules
- **The Tabular Numerals Rule.** 全站战力、货币、倒计时、保底抽数、关隘分数、概率百分比与账单金额必须启用 `font-variant-numeric: tabular-nums`。
- **The No-Eyebrow Rule.** 禁止在标题上方堆叠小号全大写或细字眉标（eyebrow / kicker）；关隘编号（如 `1-1`）直接内联进 `h1` 标题前缀，品阶/精英/首领标识置于同行右侧印鉴。
- **The Keep-CJK-Terms-Whole Rule.** 窄屏 Toast 提示与斜杠分隔词条池须按完整中文词段施加 `whitespace-nowrap` / `break-keep`，严禁将「突破石」「防御%」等短语在词中折断。

## Layout

系统遵循竖屏手机优先（390×844px 基准）的三段固定书匣结构：顶部固定资源栏、中央可独立纵滚 `<main>`、底部固定 5-Tab 导航栏。

- **视口锁定与安全区**：`html / body / #root` 锁定 `100dvh` 与 `overflow: hidden`，禁止整页橡皮筋回弹与双击缩放。顶部栏 `padding-top: max(8px, var(--sat))`，底栏 `padding-bottom: max(6px, var(--sab))`，默认读取 iOS `env(safe-area-inset-*)`。
- **响应式画框断点**：
  - `< 360px`：顶栏自动隐藏最右侧 `¥0` 印以保护三项货币可读性。
  - `>= 520px`（桌面居中预览）：`.phone-frame` 收束为 `aspect-ratio: 9 / 19.5`、`height: min(calc(100dvh - 36px), 844px)`、`max-width: 412px`，外围以深木书案渐变承托。
  - `>= 1024px`：画框右下外侧显示「9:19.5 竖屏预览 | 模拟灵动岛安全区」素签，开启 `data-sim-safe="true"` 后注入 `--sat: 44px; --sab: 28px` 并渲染绝对定位的灵动岛与底部指示条标尺（使用 `absolute` 避免在 520–639px 区间脱离画框）。
- **间距节奏**：页面横向外留白采用 `12px`（山海、灵兽）或 `14px`（召唤、秘境、珍宝阁）；垂直区块间距 `10px–12px`；五列阵排 `gap: 6px`，三列灵兽谱 `gap: 8px`，双列仙玉账目格使用 `1px` 实墨底网（`gap-px` on `ink-primary`）。
- **跨卷信息结构**：
  - 卷一（山海）：单轨 10 关刻度尺 → `204px` 三层木刻山河舞台（远山套色横排线 / 中景斜排线 / 近景密排线与松烟实墨锚面 + 竖排朱砂 `山海异灵录` 题签）→ 鱼尾分隔带 → 5 槽阵排（前 2 后 3）与全宽主战印 → 双线黑口挂机灵箱账簿（单轨 12h 进度 + 单行虚线 3 列账条）→ 凹陷框不周山试炼塔。
  - 卷二（灵兽）：题栏 + 5 键筛选印 + 单行克制链细注 + 3 列兽印牌 + 线装原典详卡弹窗。
  - 卷三（召唤）：双木刻池签 + 几何八卦罗盘祭坛 + 单轨 50 抽保底尺（标示软保底刻度）+ 单行 4 档概率账条 + 双印召唤按钮。
  - 卷四（秘境）：器魂秘境黑口横幅 + 鱼尾带衔接的 6 套装刻线册 + 逐项不折行副词条池。
  - 卷五（珍宝阁）：黑口框内松烟黑银票头栏（「实付 ¥0」核验印）+ 紧贴水平核账条 + 单轨 VIP 0→15 进度尺 + 特惠刻线表 + 1px 实墨网格双列仙玉账目格。

### Named Rules
- **The Single-Scroll-Pane Rule.** 外壳严禁滚动，所有滚动严格收口至 `.scroll-pane`（`-webkit-overflow-scrolling: touch; overscroll-behavior-y: contain`）；滚动条统一为 `4px` 松烟半透明直角滑块配 `paper-well` 轨道。
- **The One-Axis-Rail Rule.** 10 关进度、12h 挂机累计、50 抽保底与 VIP 升阶一律压缩为单轨水平标尺，确保“当前所在”与“何时领满”一眼读清。
- **The No-Nested-KPI-Tiles Rule.** 多项并列统计（挂机收益、省钱账单、概率公示、详卡四维）统一使用细竖/横线分隔的水平或垂直账簿行，不再切分为独立圆角方盒。

## Elevation & Depth

本系统采用**纸阶分层 + 黑口线框粗细**的扁平印制层级，而非模糊投影或半透明玻璃。常规纸面元素静止时零投影，靠底色差（`paper-well` 凹 → `paper-base` 平 → `paper-leaf` 升 → `ink-primary` 压）与 `1px–2px` 实墨线区分前后。

### Shadow Vocabulary
- **桌面书匣落影**（`box-shadow: 0 22px 60px rgba(0, 0, 0, 0.55)`）：仅用于 `>= 520px` 时浮于深木书案上的 `.phone-frame` 外壳。
- **典籍弹窗浮影**（`SettingsModal`：`0 16px 40px rgba(23, 22, 20, 0.34)`；`SpiritsTab` 详卡：`0 18px 42px rgba(23, 22, 20, 0.34)`）：仅配合松烟半透明遮罩（`rgba(23, 22, 20, 0.68–0.72)`）托起模态框。
- **墨签 Toast 轻影**（`0 6px 18px rgba(23, 22, 20, 0.28)`）：提示条脱离页面流时使用。
- **游标细环呼吸**（`0 0 0 0` → `0 0 0 2px rgba(198, 47, 36, 0.42)`）：`.rail-cursor-pulse` 唯一动效外环，全程保持实朱 `opacity: 1` 不褪色。

### Named Rules
- **The Flat-At-Rest Rule.** 常规页面内的面板、兽牌、按钮与列表项静止时禁用 `box-shadow` 与 `backdrop-filter: blur()`；杜绝任何 `3px 3px 0` 等新粗野主义硬偏移阴影。
- **The Ink-Anchor Stage Rule.** 山河舞台必须通过远（浅横排线）、中（中斜排线）、近（密斜排线 + 松烟实墨块面与纸白刻痕亮线）三级黑白疏密建立纵深，禁用黑雾渐变遮罩。

## Shapes

全站沿用刀刻木版与书口印章的几何语言，圆角极度克制：
- `0px`（`none`）：通栏顶/底栏、鱼尾分隔带、内部滚动滑块、几何方点及刻线。
- `1px`（`seal`）：印鉴徽章、`.folio-frame` 内缩黑线、顶部资源刻签、竖排书签、兽牌稀有度角标与进度标尺。
- `2px`（`folio`）：双线黑口框、单线实墨框、凹陷纸栏、全部按钮、兽印牌外框、存档输入框与 Toast。
- `4px`（`shell`）：仅桌面居中手机外壳外框。

标志性几何构件：
- **黑口双线书框（`.folio-frame`）**：`2px` 实墨外框配合 `inset: 3px` 的 `1px` 内缩黑线伪元素（内部元素须置 `z-10`/`z-[2]` 避免被边框线遮盖）。
- **鱼尾分隔带（`.fishtail-divider`）**：松烟黑底通栏内嵌一对朱砂对称燕尾 SVG 符号。
- **眉批引线**：山河舞台以 `1.2px` 朱砂折线与方点将地脉说明锚定至具体山脊节点。
- **统一木刻图标（`WoodcutIcons.tsx`）**：27 枚 `24×24` 几何 SVG，统一 `strokeWidth: 1.75`（主 CTA 剑标 `2.2`）、`strokeLinecap: square`、`strokeLinejoin: miter`、`fill: none`。

## Components

组件气质为“落印干脆、边角刀切、信息紧凑”。公共样式与 React 原语位于 `src/index.css` 及 `src/components/common/`。

### Buttons
- **Shape:** 刀切微圆角（`2px`），`1.5px` 实墨描边，统一配朱印落章压感（`:active` `translateY(1px) scale(0.985)`，`110ms cubic-bezier(0.22, 1, 0.36, 1)`，无弹性过冲）。
- **Primary (`btn-chop-cinnabar`):** `cinnabar` 实底配 `paper-leaf` 文字，悬停转 `cinnabar-deep`；`迎战关卡` 叠加 `h-[46px]`、`19px` 宋体 `900` 字重、内缩半透明纸白亮环及 `cinnabar-deep` 推荐战力框。
- **Secondary Ink (`btn-chop-ink`):** `ink-primary` 实底配 `paper-leaf` 文字，悬停 `#2A2722`；挂机灵箱 `开启领取` 显式覆写 `#C62F24` 边框呼应主印。
- **Tertiary Paper (`btn-chop-paper`):** `paper-leaf` 纸底配 `ink-primary` 文字，悬停 `paper-well`；禁用态统一 `opacity: 0.5`。
- **Focus:** 全站 `:focus-visible` 为 `2px solid #C62F24`、`outline-offset: 2px`。

### Chips / Seals
- **Style:** `SealBadge` 为 `1px` 圆角、`1px` 实线描边、`10px` 粗体、`padding: 1px 6px`、不折行方印；提供四种语义色：`cinnabar`（核心/首领/SP/双倍）、`gold`（收录/精英/推荐）、`jade`（当康增益/双槽存档）、`ink`（常规编号/心愿单/等级）。
- **Filter State:** 灵兽筛选条与 GM 预设项切换为反色实底与 `aria-pressed` 绑定；全部项选态为实朱，四阵营选态为各自阵营墨色反白。

### Cards / Containers
- **Corner Style:** `2px` 锐角。
- **Folio Frame (`.folio-frame`):** 重要账簿与弹窗主体（挂机灵箱、召唤祭坛、器魂秘境横幅、空气银行黑卡、设置/详卡弹窗），可选 `corners` 四隅 L 形墨角。
- **Folio Box (`.folio-box`):** 列表与区块容器（如器魂 6 卷册、仙缘特惠表），与鱼尾带对接时去掉顶部圆角与上边线避免双线叠加。
- **Folio Well (`.folio-well`):** 凹陷辅助区块（不周山试炼塔、原典古文块、存储状态框、GM 设置块）。
- **Shadow Strategy:** 常规容器零投影，仅模态框使用典籍浮影。

### Inputs / Fields
- **Style:** 设置弹窗存档码 `<textarea>` 采用 `paper-base` 纸底、`1px` 实墨框、`2px` 圆角、`10px` 等宽字体；仅 `input` / `textarea` 允许用户选中文字，光标色为 `cinnabar`。
- **Focus / Error:** 聚焦边框切为 `cinnabar`；校验错误以 `cinnabar-text` `11px` 提示。

### Navigation
- **Top Resource Bar (`TopResourceBar.tsx`):** `ink-primary` 通栏底、`2px` `cinnabar` 下边线；左侧朱砂方印「灵」与 `VIP / 战力`（点击开设置），右侧三枚 `35%` 纸白细框资源刻签与实朱 `¥0` 印（点击跳珍宝阁）。
- **Bottom Tab Bar (`BottomTabBar.tsx`):** `paper-well` 底、`2px` `ink-primary` 上边线、五等分竖线分隔（`山海 / 灵兽 / 召唤 / 秘境 / 珍宝阁`）；选中态切至 `paper-leaf` 底、`cinnabar-text` 字、`font-display` 粗体并点亮顶部 `3px` 朱砂条。挂机红点每 `30s` 定时器刷新，禁止渲染期直接调 `Date.now()`。

### Signature Components
- **Woodcut Spirit Plate (`SpiritCardThumb.tsx`):** 支持 `sm`（阵排 `76px`）/ `md`（图鉴 `132px`）/ `lg`（详卡 `144×200px`）三档；优先加载 `portraitPath` 真实立绘，缺失时自动降级为双线圆/方几何印框 + 宋体单字 + 阵营淡套色木刻牌。SSR 加内缩琥珀套印线，SP 加 `2px` 黑口框、朱地内缩线与反墨姓名底栏；未入册仅降噪图版区，底栏保持高对比实底。
- **Fishtail Divider (`FolioDivider.tsx`):** 松烟黑底中夹朱砂鱼尾纹的通栏卷节带，右侧挂载 `tabular-nums` 汇总信息。
- **Single-Rail Progress Meters:** 包含 10 关朱墨刻度尺（精英菱心、首领套方、当前格饱满实朱脉冲）、12h 挂机累计尺、50 抽保底刻度尺与 VIP 0→15 进度尺。
- **Motion & Selection:** 切页 `.folio-leaf-enter` 采用 `180ms` 上浮 `4px` 淡入；`::selection` 为 `cinnabar` 底配 `paper-leaf` 字；`@media (prefers-reduced-motion: reduce)` 下全面关闭动画与过渡。

## Do's and Don'ts

### Do:
- **Do** 坚持亮白桑皮纸（`#F5F1E8` / `#FAF7F0`）与松烟实墨（`#171614`）高对比体系，并优先使用 `src/styles/tokens.css` 语义变量。
- **Do** 让所有数字、金额、倒计时、抽数与概率使用 `tabular-nums`。
- **Do** 用 `FolioDivider`、水平细线、虚线账条与纸阶切换组织复杂信息，保持每项容器边框 ≤ 2 层（`.folio-frame` 内禁止再套完整第三层黑框）。
- **Do** 在新增图标时统一沿用 `WoodcutIcons.tsx` 的 `24×24`、`1.75px`、`square / miter` 几何规范。
- **Do** 在所有未入册/禁用状态下保证文字铭牌独立不透明、对比度 ≥ `4.5:1`，并为短中文词条保留 `whitespace-nowrap`。
- **Do** 在交互动画外层尊重 `prefers-reduced-motion: reduce`，保持朱砂活跃游标在脉动全程 `opacity: 1`。

### Don't:
- **Don't** 重新引入暗紫底（`#09080D` / `#12101A`）、1px 细金渐变框、荧光色标签或 SP 彩虹渐变。
- **Don't** 在任何常规界面中使用 `backdrop-filter: blur()` 毛玻璃胶囊或 `3px 3px 0` 硬偏移阴影。
- **Don't** 添加单侧粗彩色装饰条（如 `border-left: 4px/6px`）或标题上方 eyebrow / kicker 小眉标。
- **Don't** 重新引入 `lucide-react` 图标、emoji 替代 UI 图标、廉价 `feTurbulence` 噪点或随手涂鸦式 SVG 插画。
- **Don't** 使用 `gradient text` 或 3/4 列均分圆角 KPI 小卡片嵌套堆叠。
- **Don't** 忽略 iOS `viewport-fit=cover` 安全区或使用 `fixed` 定位装饰标尺导致 520–639px 区间逃出手机画框。

---

## Stage 2 Woodblock Art Prompt Guide

为确保阶段 2 补齐的 20 位《山海经》神兽立绘（`public/assets/spirits/*.webp`）、章节山河版画背景与 App 图标与当前「明刊朱墨套印志」UI 无缝融为一体，后续生图统一采用**明刊朱墨双色木刻版画风**母版（彻底替换旧版暗紫暗黑厚涂 Prompt）。

### 1. 统一画风前缀（Style Prefix）
`Ming-dynasty two-color woodblock print illustration from an antique Shan Hai Jing bestiary folio, crisp hand-carved pine-soot black ink (#171614) linework and dense woodcut cross-hatching, surgical vermilion cinnabar (#C62F24) overprint stamp accents, printed on clean bright warm-white mulberry xuan paper (#FAF7F0), bold flat mineral ink planes with negative-space carving, museum-grade collectible indie game character plate, vertical 2:3 composition, zero text, zero calligraphy, zero watermarks, zero UI borders.`

### 2. 负向约束（Negative Constraints）
`dark purple background, obsidian night, glowing neon, cyberpunk, 3D render, glossy impasto oil painting, airbrushed gradient, volumetric bloom, lens flare, anime cel-shading blur, heavy yellow parchment stain, messy sketch, watermark, modern typography, UI frame.`

### 3. 构图与交付规格
- **角色立绘（`public/assets/spirits/<id>.webp`）**：神兽主体占画面中央 72%–78%，四周留白自然衔接 `#FAF7F0` / 阵营淡套色底，底部留出 12% 干净纸面或疏排线区便于铭牌叠放；输出压缩为 `512×768` WebP（质量 82，目标单张 `≤ 95KB`）。
- **与 `SpiritCardThumb` 衔接**：文件就位后 `SpiritCardThumb` 会自动从木刻字印降级切换为 `<img src="./assets/spirits/<id>.webp" />` 实图。

### 4. 四阵营单色套印后缀（Faction Overprint Suffix）
在通用前缀后仅追加**一种**低饱和矿物淡套色，避免多色杂揉破坏明刊版画统一感：
- **赤曜 (`chiyao`)**：`limited vermilion cinnabar (#B8291E) flat overprint accents with pale peach wash (#F4DFDC), stylized flame woodcut curls`
- **苍青 (`cangqing`)**：`limited celadon pine-green (#1C634D) flat overprint accents with pale bamboo wash (#DCECE5), crisp leaf and wind-line carving`
- **玄冥 (`xuanming`)**：`limited indigo ink-blue (#1B4163) flat overprint accents with pale mist wash (#DDE7F0), engraved wave-crest hatch patterns`
- **霜金 (`shuangjin`)**：`limited raw ochre-amber (#7D5710) flat overprint accents with pale straw-gold wash (#F1E6CC), geometric Kunlun cloud and frost-crystal linework`

### 5. 场景图与 App 图标
- **章节山河舞台背景（`9:16` 或 `390:204` 横幅）**：远中近三层清晰刀刻山脊与横斜排线层次，明亮桑皮纸天空留白，局部朱砂日印或云印，保证前景黑口标题框与阵营眉批清晰可读。
- **抽卡祭坛底纹（`9:16`）**：以居中对称木刻八卦星轨与符箓雕线为主体，四周大幅桑皮纸留白，突出朱砂落符焦点。
- **App 图标（`1:1`）**：松烟实墨底或亮白桑皮纸底，居中精刻朱砂方印九尾/饕餮神纹，适配 iOS 圆角裁切且与 `theme_color: #171614` / `background_color: #F5F1E8` 呼应。

---

## 附录：2026-12-25 质感柔化升级（现行生效）

在保留「明刊朱墨套印志」桑皮纸、松烟墨与朱砂套印体系的前提下，为提升手游温润手感与灵动度，现行 UI 边框与动效已升级如下：

- **温润墨阶与纸感柔影（`src/styles/tokens.css`）**：`--ink-border-strong: rgba(23,22,20,0.56)`、`--ink-border-soft: rgba(23,22,20,0.16)`、`--ink-border-warm: #D0C4AE`、`--shadow-card: 0 4px 14px rgba(34,27,19,0.08), 0 1px 2px rgba(34,27,19,0.04)`、`--shadow-chop: 0 5px 14px rgba(198,47,36,0.24), inset 0 1px 0 rgba(255,245,235,0.28)`。
- **圆角阶梯**：桌面掌机外框 `28px`、`folio-frame` 外框 `13px` / 内框 `9px`、`folio-box` `11px`、`folio-well` `10px`、`btn-chop-cinnabar` `10px`（朱漆纵深微渐变）、`btn-chop-ink/paper` `9px`、`SpiritCardThumb` `11px`、`SealBadge` `5px`、进度条与竹节关隘刻度 `rounded-full`。
- **灵动微动效（遵循 `prefers-reduced-motion`）**：`.spirit-mote`（舞台青/金灵萤飘浮）、`.chest-ready-pulse`（挂机灵箱可领呼吸）、`.card-interactive`（卡片微浮按压）。
- **山河舞台与祭坛资产钩子**：`CampaignTab` 已彻底移除锯齿多边形折线，优先加载 `public/assets/scenes/campaign-qingqiu.webp`（缺失时降级为纯三次贝塞尔曲线水墨云山层叠）；`SummonTab` 优先加载 `public/assets/scenes/summon-altar.webp`（缺失时降级为同心弧叶灵阵）。后续外部生成或恢复生图容量后直接放入 `public/assets/scenes/` 与 `public/assets/spirits/` 即可零改动自动生效。
