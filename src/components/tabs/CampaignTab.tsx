import { useEffect, useId, useMemo, useState } from 'react';
import { BattleArenaOverlay } from '@/components/battle/BattleArenaOverlay';
import { AfkRewardModal } from '@/components/campaign/AfkRewardModal';
import { BondsModal } from '@/components/campaign/BondsModal';
import { ChapterMapModal } from '@/components/campaign/ChapterMapModal';
import { LeaderboardModal } from '@/components/campaign/LeaderboardModal';
import { TowerModal } from '@/components/campaign/TowerModal';
import { FolioDivider } from '@/components/common/FolioDivider';
import { SealBadge } from '@/components/common/SealBadge';
import { SpiritCardThumb } from '@/components/common/SpiritCardThumb';
import {
  IconChest,
  IconClock,
  IconCrown,
  IconSword,
  IconTower,
} from '@/components/common/WoodcutIcons';
import { BONDS, calcActiveBonds } from '@/data/bonds';
import { CHAPTERS, getStageDef, getTowerFloorConfig } from '@/data/chapters';
import { FACTIONS } from '@/data/factions';
import { buildLeaderboard } from '@/data/rankings';
import { SPIRIT_MAP } from '@/data/spirits';
import {
  calcAfkRewards,
  calcVipTier,
  formatDuration,
  formatNumber,
} from '@/engine/formulas';
import {
  getTodayKey,
  selectFormationPower,
  useGameStore,
  type AfkClaimReceipt,
} from '@/store/useGameStore';
import type { Faction } from '@/types/game';
import { playTap, playUpgrade } from '@/utils/sfx';

const FACTION_PRINT_INK: Record<Faction, string> = {
  chiyao: '#B8291E',
  cangqing: '#1C634D',
  xuanming: '#1B4163',
  shuangjin: '#7D5710',
};

const MAX_AFK_SECONDS = 12 * 3600;

interface MountainWashGeometry {
  sunX: number;
  sunY: number;
  farPath: string;
  midPath: string;
  midCrestPath: string;
  nearPath: string;
  nearLeftHill: string;
  mistBand1: string;
  mistBand2: string;
  cloudWisp: string;
}

const MOUNTAIN_WASHES: MountainWashGeometry[] = [
  {
    sunX: 282,
    sunY: 62,
    farPath:
      'M-10 144 C26 130, 52 96, 94 108 C134 120, 162 72, 206 82 C248 92, 270 118, 314 100 C346 86, 372 98, 400 118 L400 222 L-10 222 Z',
    midPath:
      'M-10 168 C32 152, 66 118, 114 134 C156 148, 192 104, 240 122 C284 138, 318 112, 358 128 C378 136, 390 144, 400 152 L400 222 L-10 222 Z',
    midCrestPath:
      'M-10 168 C32 152, 66 118, 114 134 C156 148, 192 104, 240 122 C284 138, 318 112, 358 128 C378 136, 390 144, 400 152',
    nearPath:
      'M-10 192 C48 178, 92 162, 148 176 C198 188, 248 164, 304 158 C346 153, 374 166, 400 176 L400 222 L-10 222 Z',
    nearLeftHill:
      'M-10 176 C24 164, 62 174, 108 188 C154 202, 196 208, 250 222 L-10 222 Z',
    mistBand1:
      'M-20 132 C48 118, 110 142, 178 128 C246 114, 312 138, 410 122 L410 164 C330 174, 252 152, 176 164 C104 176, 42 156, -20 166 Z',
    mistBand2:
      'M-20 168 C58 156, 130 182, 210 168 C290 154, 344 172, 410 162 L410 206 C322 214, 248 196, 172 204 C98 212, 36 196, -20 204 Z',
    cloudWisp:
      'M168 62 C184 52, 206 54, 220 62 C232 56, 248 58, 258 66 C236 69, 192 70, 168 62 Z',
  },
  {
    sunX: 274,
    sunY: 58,
    farPath:
      'M-10 136 C34 114, 72 82, 118 98 C158 112, 190 76, 234 90 C278 104, 312 72, 356 96 C378 108, 390 116, 400 124 L400 222 L-10 222 Z',
    midPath:
      'M-10 164 C38 140, 82 124, 132 140 C174 154, 214 106, 266 128 C306 144, 340 120, 400 144 L400 222 L-10 222 Z',
    midCrestPath:
      'M-10 164 C38 140, 82 124, 132 140 C174 154, 214 106, 266 128 C306 144, 340 120, 400 144',
    nearPath:
      'M-10 190 C54 170, 112 184, 174 170 C232 156, 286 150, 342 164 C368 170, 386 176, 400 182 L400 222 L-10 222 Z',
    nearLeftHill:
      'M-10 170 C34 156, 76 176, 128 192 C176 206, 220 212, 272 222 L-10 222 Z',
    mistBand1:
      'M-20 126 C52 140, 118 114, 192 128 C262 142, 326 118, 410 132 L410 166 C332 156, 256 172, 180 160 C108 148, 44 170, -20 158 Z',
    mistBand2:
      'M-20 166 C66 178, 138 156, 218 170 C296 184, 348 160, 410 168 L410 208 C326 198, 248 214, 174 204 C98 194, 38 210, -20 202 Z',
    cloudWisp:
      'M148 56 C166 46, 188 49, 202 56 C214 50, 232 52, 242 60 C216 64, 176 64, 148 56 Z',
  },
  {
    sunX: 290,
    sunY: 64,
    farPath:
      'M-10 140 C28 124, 62 104, 108 86 C152 68, 186 106, 236 92 C282 78, 322 108, 366 94 C382 88, 392 96, 400 108 L400 222 L-10 222 Z',
    midPath:
      'M-10 166 C42 134, 88 120, 142 138 C186 152, 224 114, 278 134 C322 150, 356 116, 400 138 L400 222 L-10 222 Z',
    midCrestPath:
      'M-10 166 C42 134, 88 120, 142 138 C186 152, 224 114, 278 134 C322 150, 356 116, 400 138',
    nearPath:
      'M-10 186 C42 164, 96 178, 160 172 C222 166, 276 146, 336 160 C366 166, 386 172, 400 178 L400 222 L-10 222 Z',
    nearLeftHill:
      'M-10 174 C30 162, 70 172, 118 190 C166 206, 208 212, 258 222 L-10 222 Z',
    mistBand1:
      'M-20 130 C56 118, 124 138, 198 124 C268 110, 334 134, 410 120 L410 162 C330 170, 254 150, 180 162 C106 174, 44 152, -20 164 Z',
    mistBand2:
      'M-20 170 C62 158, 134 180, 214 166 C292 152, 346 174, 410 164 L410 206 C324 214, 252 194, 174 204 C98 214, 38 196, -20 206 Z',
    cloudWisp:
      'M176 66 C192 56, 212 58, 224 65 C236 59, 252 61, 260 69 C238 72, 200 73, 176 66 Z',
  },
];

const SPIRIT_MOTES = [
  { top: '24%', left: '61%', size: 6, color: '#5FD1B4', glow: 'rgba(95, 209, 180, 0.55)', delay: '0s', duration: '4.4s' },
  { top: '48%', left: '77%', size: 5, color: '#7BE5CB', glow: 'rgba(123, 229, 203, 0.5)', delay: '1.2s', duration: '5.2s' },
  { top: '63%', left: '43%', size: 4.5, color: '#F0B36B', glow: 'rgba(240, 179, 107, 0.52)', delay: '2.3s', duration: '4.8s' },
  { top: '57%', left: '19%', size: 5, color: '#61D4B7', glow: 'rgba(97, 212, 183, 0.48)', delay: '0.7s', duration: '5.6s' },
];

export function CampaignTab() {
  const save = useGameStore((s) => s.save);
  const claimAfkPreview = useGameStore((s) => s.claimAfkPreview);
  const selectCampaignStage = useGameStore((s) => s.selectCampaignStage);
  const showToast = useGameStore((s) => s.showToast);
  const setTab = useGameStore((s) => s.setTab);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [sceneFailed, setSceneFailed] = useState(false);
  const [sceneLoaded, setSceneLoaded] = useState(false);
  const [chapterMapOpen, setChapterMapOpen] = useState(false);
  const [towerOpen, setTowerOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [bondsOpen, setBondsOpen] = useState(false);
  const [afkReceipt, setAfkReceipt] = useState<AfkClaimReceipt | null>(null);
  const [activeBattle, setActiveBattle] = useState<
    | { mode: 'campaign'; stage: number }
    | { mode: 'tower'; floor: number }
    | null
  >(null);
  const uid = useId().replace(/:/g, '');

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const currentStage = getStageDef(save.campaign.currentStage);
  const chapter = CHAPTERS[currentStage.chapterIndex - 1];
  const biasFaction = FACTIONS[chapter.factionBias];
  const counteredFaction = FACTIONS[biasFaction.counters];
  const biasInk = FACTION_PRINT_INK[chapter.factionBias];

  const vip = calcVipTier(save.mall.totalSimulatedRmb);
  const elapsedSeconds = Math.max(
    0,
    Math.floor((nowMs - save.afk.lastClaimAt) / 1000),
  );
  const afk = calcAfkRewards({
    maxClearedStage: Math.max(1, save.campaign.maxClearedStage),
    elapsedSeconds,
    ownedSpiritIds: Object.keys(save.spirits),
    vipLevel: vip.level,
  });
  const { totalPower, resonanceLabel } = selectFormationPower(save);

  const activeSlots = save.formation.slots;
  const deployedSpiritIds = activeSlots.filter((id): id is string =>
    Boolean(id && save.spirits[id]),
  );
  const ownedSpiritIds = Object.keys(save.spirits);
  const activeBonds = calcActiveBonds(deployedSpiritIds);
  const powerLeaderboard = useMemo(() => buildLeaderboard(save, 'power'), [save]);
  const worshipUnread =
    save.settings.gmMode || save.social?.lastWorshipDate !== getTodayKey();
  const afkPct = Math.min(100, Math.max(0, (afk.clampedSeconds / MAX_AFK_SECONDS) * 100));
  const afkCursorPct = Math.min(97.5, Math.max(2.5, afkPct));
  const chestReady = afk.clampedSeconds >= 60;
  const wash = MOUNTAIN_WASHES[(chapter.index - 1) % MOUNTAIN_WASHES.length];

  const skyWashId = `sky-wash-${uid}`;
  const sunGlowId = `sun-glow-${uid}`;
  const farWashId = `far-wash-${uid}`;
  const midWashId = `mid-wash-${uid}`;
  const nearWashId = `near-wash-${uid}`;
  const leftHillId = `left-hill-${uid}`;
  const mistId = `mist-${uid}`;

  const stageTierLabel = currentStage.isBoss
    ? '章末首领'
    : currentStage.isElite
      ? '精英关隘'
      : null;

  const hasActiveSpirit = activeSlots.some(
    (id) => Boolean(id && save.spirits[id]),
  );

  const handleOpenChapterMap = () => {
    playTap();
    setChapterMapOpen(true);
  };

  const handleStartCampaign = () => {
    if (!hasActiveSpirit) {
      showToast('请先在灵兽谱中部署至少 1 尊出战神兽');
      return;
    }
    playTap();
    setActiveBattle({ mode: 'campaign', stage: currentStage.globalStage });
  };

  const handleClaimAfk = () => {
    const receipt = claimAfkPreview();
    if (receipt) {
      playUpgrade();
      setAfkReceipt(receipt);
    }
  };

  const handleOpenTower = () => {
    playTap();
    setTowerOpen(true);
  };

  const handleStartTower = (floor: number) => {
    setTowerOpen(false);
    setActiveBattle({ mode: 'tower', floor });
  };

  const battleStageDef =
    activeBattle?.mode === 'campaign' ? getStageDef(activeBattle.stage) : null;
  const battleChapterDef = battleStageDef
    ? CHAPTERS[battleStageDef.chapterIndex - 1]
    : null;
  const battleTowerCfg =
    activeBattle?.mode === 'tower'
      ? getTowerFloorConfig(activeBattle.floor)
      : null;

  return (
    <div className="scroll-pane h-full bg-[#F5F1E8]">
      {/* 1. 顶部温润玉珠 10 关进度尺（可点击打开十卷图谱） */}
      <button
        type="button"
        onClick={handleOpenChapterMap}
        aria-label={`打开山海十卷图谱，当前第 ${chapter.index} 卷`}
        className="flex w-full items-center gap-2 border-b border-[#171614]/14 bg-[#EDE6D8] px-3 py-2 text-left transition-colors hover:bg-[#E5DCC9] active:bg-[#DFD5BF]"
      >
        <span className="font-display shrink-0 text-[11px] font-bold tracking-[0.08em] text-[#171614] whitespace-nowrap">
          第 {chapter.index} 卷
        </span>

        <div
          className="grid flex-1 grid-cols-10 items-center gap-1"
          aria-label={`第 ${chapter.index} 卷 10 关进度`}
        >
          {Array.from({ length: 10 }, (_, idx) => {
            const stageInChapter = idx + 1;
            const globalNum = (chapter.index - 1) * 10 + stageInChapter;
            const isCleared = save.campaign.maxClearedStage >= globalNum;
            const isCurrent = currentStage.stageIndex === stageInChapter;
            const isElite = stageInChapter === 5;
            const isBoss = stageInChapter === 10;

            return (
              <span
                key={stageInChapter}
                title={`${chapter.index}-${stageInChapter}`}
                className={`relative flex items-center justify-center border transition-colors ${
                  isCurrent
                    ? 'rail-cursor-pulse h-[10px] rounded-full border-[#9F2219] bg-[#C62F24]'
                    : isCleared
                      ? 'h-[8px] rounded-full border-[#171614]/40 bg-[#2E2923]'
                      : isBoss
                        ? 'h-[9px] rounded-[4px] border-[#171614]/38 bg-[#FAF7F0]'
                        : 'h-[8px] rounded-full border-[#171614]/35 bg-[#FAF7F0]'
                } ${isBoss && !isCleared && !isCurrent ? 'ring-1 ring-inset ring-[#C62F24]/30' : ''}`}
              >
                {isBoss ? (
                  <span
                    aria-hidden="true"
                    className={`h-[4px] w-[calc(100%-5px)] rounded-full ${
                      isCurrent
                        ? 'bg-[#FAF7F0]/90'
                        : isCleared
                          ? 'bg-[#F5E0DC]/85'
                          : 'bg-[#C62F24]/55'
                    }`}
                  />
                ) : isElite ? (
                  <span
                    aria-hidden="true"
                    className={`h-[4.5px] w-[4.5px] rotate-45 rounded-[1.5px] ${
                      isCurrent
                        ? 'bg-[#FAF7F0]'
                        : isCleared
                          ? 'bg-[#F5E0DC]'
                          : 'bg-[#C62F24]/80'
                    }`}
                  />
                ) : null}
              </span>
            );
          })}
        </div>

        <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap">
          <span className="tabular-nums text-[10px] font-bold tracking-[0.04em] text-[#B4251B]">
            {currentStage.stageIndex}/10
          </span>
          <span className="rounded-[5px] border border-[#171614]/22 bg-[#FAF7F0]/90 px-1 py-[0.5px] text-[9px] font-semibold leading-none text-[#4B453C]">
            图谱
          </span>
        </span>
      </button>

      {/* 2. 上半幅水墨云山主舞台 */}
      <section
        data-stage-hero="true"
        className="relative h-[218px] overflow-hidden bg-[#F5F1E8]"
      >
        {/* 柔美贝塞尔曲线水墨云山层叠 SVG（无图片或加载中平滑兜底） */}
        {!sceneLoaded || sceneFailed ? (
          <svg
            viewBox="0 0 390 218"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
            className="absolute inset-0 h-full w-full"
          >
            <defs>
              <linearGradient id={skyWashId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#EFE8DA" />
                <stop offset="48%" stopColor={chapter.ambientColor} stopOpacity="0.16" />
                <stop offset="100%" stopColor="#F5F1E8" />
              </linearGradient>

              <radialGradient id={sunGlowId} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#D64937" stopOpacity="0.32" />
                <stop offset="48%" stopColor="#E18D6B" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#F5F1E8" stopOpacity="0" />
              </radialGradient>

              <linearGradient id={farWashId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={chapter.ambientColor} stopOpacity="0.42" />
                <stop offset="56%" stopColor="#6D867E" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#F5F1E8" stopOpacity="0.06" />
              </linearGradient>

              <linearGradient id={midWashId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3B544F" stopOpacity="0.54" />
                <stop offset="52%" stopColor="#5D746B" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#F5F1E8" stopOpacity="0.08" />
              </linearGradient>

              <linearGradient id={nearWashId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#26332F" stopOpacity="0.62" />
                <stop offset="45%" stopColor="#4B5850" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#F5F1E8" stopOpacity="0.02" />
              </linearGradient>

              <linearGradient id={leftHillId} x1="0" y1="0" x2="0.8" y2="1">
                <stop offset="0%" stopColor="#1E2824" stopOpacity="0.46" />
                <stop offset="68%" stopColor="#6F7668" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#F5F1E8" stopOpacity="0" />
              </linearGradient>

              <linearGradient id={mistId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FAF7F0" stopOpacity="0.72" />
                <stop offset="55%" stopColor="#F5F1E8" stopOpacity="0.38" />
                <stop offset="100%" stopColor="#F5F1E8" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* 天幕温润淡彩 */}
            <rect x="0" y="0" width="390" height="218" fill={`url(#${skyWashId})`} />

            {/* 朱砂曦日与柔和光晕 */}
            <circle cx={wash.sunX} cy={wash.sunY} r="72" fill={`url(#${sunGlowId})`} />
            <circle cx={wash.sunX} cy={wash.sunY} r="25" fill="#CF3B2D" opacity="0.84" />
            <circle cx={wash.sunX} cy={wash.sunY} r="31" fill="none" stroke="#FAF7F0" strokeOpacity="0.52" strokeWidth="1" />

            {/* 柔云掠影 */}
            <path d={wash.cloudWisp} fill="#FAF7F0" opacity="0.68" />

            {/* 远山云黛 */}
            <path d={wash.farPath} fill={`url(#${farWashId})`} />
            <path d={wash.mistBand1} fill={`url(#${mistId})`} />

            {/* 中景青墨叠嶂 */}
            <path d={wash.midPath} fill={`url(#${midWashId})`} />
            <path
              d={wash.midCrestPath}
              fill="none"
              stroke="#FAF7F0"
              strokeWidth="1.2"
              strokeOpacity="0.46"
              strokeLinecap="round"
            />
            <path d={wash.mistBand2} fill={`url(#${mistId})`} opacity="0.86" />

            {/* 近景烟岚缓坡 */}
            <path d={wash.nearPath} fill={`url(#${nearWashId})`} />
            <path d={wash.nearLeftHill} fill={`url(#${leftHillId})`} />
          </svg>
        ) : null}

        {/* 优先加载真实水墨木刻画作 */}
        {!sceneFailed ? (
          <img
            src="./assets/scenes/campaign-qingqiu.webp"
            alt={`${chapter.name} ${currentStage.name}`}
            onLoad={() => setSceneLoaded(true)}
            onError={() => setSceneFailed(true)}
            className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500 ${
              sceneLoaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
        ) : null}

        {/* 顶底桑皮纸柔融渐层（实景画仅留轻薄边缘过渡，充分释放青绿山水色泽） */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 ${
            sceneLoaded && !sceneFailed ? 'h-8' : 'h-14'
          }`}
          style={{
            background:
              sceneLoaded && !sceneFailed
                ? 'linear-gradient(180deg, rgba(245,241,232,0.34) 0%, rgba(245,241,232,0) 100%)'
                : 'linear-gradient(180deg, rgba(245,241,232,0.72) 0%, rgba(245,241,232,0.16) 58%, rgba(245,241,232,0) 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 bottom-0 ${
            sceneLoaded && !sceneFailed ? 'h-10' : 'h-16'
          }`}
          style={{
            background:
              sceneLoaded && !sceneFailed
                ? 'linear-gradient(0deg, #F5F1E8 0%, rgba(245,241,232,0.28) 45%, rgba(245,241,232,0) 100%)'
                : 'linear-gradient(0deg, #F5F1E8 0%, rgba(245,241,232,0.76) 36%, rgba(245,241,232,0) 100%)',
          }}
        />

        {/* 四枚克制飘浮灵萤 / 青色狐火微点 */}
        {SPIRIT_MOTES.map((mote, i) => (
          <span
            key={i}
            aria-hidden="true"
            className="spirit-mote pointer-events-none absolute rounded-full"
            style={{
              top: mote.top,
              left: mote.left,
              width: `${mote.size}px`,
              height: `${mote.size}px`,
              backgroundColor: mote.color,
              boxShadow: `0 0 8px 2px ${mote.glow}`,
              animationDelay: mote.delay,
              animationDuration: mote.duration,
            }}
          />
        ))}

        <div className="relative z-10 flex h-full flex-col justify-between p-3">
          <div className="flex items-start justify-between gap-2">
            {/* 温润宣纸半透铭牌（可点击展开十卷图谱） */}
            <button
              type="button"
              onClick={handleOpenChapterMap}
              className="min-w-0 max-w-[calc(100%-48px)] rounded-[11px] border border-[#171614]/16 bg-[#FAF7F0]/90 px-3 py-2 text-left shadow-[0_4px_14px_rgba(34,27,19,0.08)] transition-[transform,background-color,border-color] duration-150 hover:border-[#C62F24]/38 hover:bg-[#FAF7F0] active:scale-[0.985]"
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <h1 className="font-display truncate text-[20px] font-bold leading-tight tracking-[0.05em] text-[#171614]">
                  <span className="tabular-nums mr-1.5 text-[#B4251B]">
                    {currentStage.chapterIndex}-{currentStage.stageIndex}
                  </span>
                  {currentStage.name}
                </h1>
                {stageTierLabel ? (
                  <SealBadge tone={currentStage.isBoss ? 'cinnabar' : 'gold'} className="shrink-0">
                    {stageTierLabel}
                  </SealBadge>
                ) : null}
              </div>
              <div className="mt-1 flex min-w-0 items-center justify-between gap-2">
                <p className="truncate text-[11px] font-medium tracking-[0.04em] text-[#4B453C]">
                  {chapter.subtitle}
                </p>
                <span className="shrink-0 text-[9px] font-semibold tracking-[0.06em] text-[#B4251B] whitespace-nowrap">
                  图谱 ›
                </span>
              </div>
            </button>

            {/* 温润丝带竖排朱砂书签 */}
            <div
              className="font-display shrink-0 rounded-[7px] border border-[#8D1D15]/70 bg-gradient-to-b from-[#D2382C] to-[#B7261C] px-[7px] py-2.5 text-[11px] font-bold leading-none tracking-[0.2em] text-[#FAF7F0] shadow-[0_4px_12px_rgba(180,37,27,0.24)] ring-1 ring-inset ring-[#FAF7F0]/35"
              style={{ writingMode: 'vertical-rl' }}
            >
              山海异灵录
            </div>
          </div>

          {/* 柔角地脉克制墨签 */}
          <div className="inline-flex self-start items-center gap-1.5 rounded-[8px] border border-[#171614]/16 bg-[#FAF7F0]/90 px-2.5 py-1 text-[10px] font-semibold text-[#171614] shadow-[0_2px_8px_rgba(34,27,19,0.06)]">
            <span
              aria-hidden="true"
              className="h-[7px] w-[7px] shrink-0 rounded-full ring-1 ring-inset ring-[#171614]/20"
              style={{ backgroundColor: biasInk }}
            />
            <span className="whitespace-nowrap">
              {biasFaction.name}地脉 · 克{counteredFaction.name} +25%
            </span>
          </div>
        </div>
      </section>

      {/* 3. 鱼尾黑口分隔带 */}
      <FolioDivider
        title="出战阵排 · 前2后3"
        right={
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <span>战力</span>
            <strong className="font-bold text-[#FAF7F0]">
              {formatNumber(totalPower)}
            </strong>
            {resonanceLabel ? (
              <span className="text-[#F5E0DC]">· {resonanceLabel}</span>
            ) : null}
          </span>
        }
      />

      {/* 4. 五枚温润兽印牌 + 全宽朱砂主战大印 */}
      <section className="border-b border-[#171614]/12 bg-[#F5F1E8] px-3 pt-2.5 pb-2.5">
        <div className="grid grid-cols-5 gap-1.5">
          {activeSlots.map((id, idx) => {
            const rowLabel = idx < 2 ? '前排' : '后排';
            if (!id || !save.spirits[id]) {
              return (
                <div
                  key={`empty-${idx}`}
                  className="flex min-w-0 flex-col items-center gap-1"
                >
                  <button
                    type="button"
                    onClick={() => setTab('spirits')}
                    className="flex h-[76px] w-full flex-col items-center justify-center rounded-[11px] border-[1.2px] border-dashed border-[#171614]/32 bg-[#FAF7F0]/60 text-[#4B453C] transition-[transform,background-color,border-color] duration-150 hover:border-[#C62F24]/50 hover:bg-[#FAF7F0] active:translate-y-[1px] active:scale-[0.975]"
                  >
                    <span className="font-display text-[16px] font-bold leading-none text-[#171614]/78">
                      ＋
                    </span>
                    <span className="mt-1.5 text-[10px] font-semibold leading-none text-[#4B453C] whitespace-nowrap">
                      空位
                    </span>
                  </button>
                  <span className="text-[9px] font-medium leading-none text-[#6A6256] whitespace-nowrap">
                    {rowLabel}
                  </span>
                </div>
              );
            }

            const def = SPIRIT_MAP[id];
            const inst = save.spirits[id];
            return (
              <div
                key={id}
                className="flex min-w-0 flex-col items-center gap-1"
              >
                <SpiritCardThumb
                  spirit={def}
                  owned
                  level={inst.level}
                  starTier={inst.starTier}
                  size="sm"
                  onClick={() => setTab('spirits')}
                />
                <span className="text-[9px] font-medium leading-none text-[#4B453C] whitespace-nowrap">
                  {rowLabel}
                </span>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          data-primary-action="true"
          onClick={handleStartCampaign}
          className="btn-chop-cinnabar relative mt-2.5 flex h-[46px] w-full items-center justify-between px-3.5 text-[#FAF7F0] ring-1 ring-inset ring-[#FAF7F0]/28"
        >
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <IconSword className="h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />
            <span
              className="font-display text-[19px] font-black leading-none tracking-[0.12em]"
              style={{ WebkitFontSmoothing: 'auto' }}
            >
              迎战关卡
            </span>
          </span>
          <span className="tabular-nums shrink-0 rounded-[6px] border border-[#FAF7F0]/45 bg-[#8E1E16]/75 px-2 py-[3px] text-[10px] font-semibold tracking-[0.03em] text-[#FAF7F0] whitespace-nowrap">
            推荐 {formatNumber(currentStage.recommendedPower)}
          </span>
        </button>
      </section>

      {/* 5 & 6. 双联明刊入口条 + 挂机灵箱 + 不周山无尽试炼塔 */}
      <div className="space-y-2.5 px-3 py-2.5">
        {/* 八荒风云榜 / 宿命羁绊 双联紧凑入口条 */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              playTap();
              setLeaderboardOpen(true);
            }}
            className="relative flex h-[38px] min-w-0 items-center justify-between gap-1 rounded-[10px] border border-[#171614]/18 bg-[#FAF7F0] px-2.5 text-left shadow-[0_2px_6px_rgba(34,27,19,0.05)] transition-[transform,background-color,border-color] duration-150 hover:border-[#C62F24]/45 hover:bg-[#FBF6EC] active:translate-y-[1px] active:scale-[0.985]"
          >
            <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border border-[#8A5C0C]/32 bg-[#F6E9C8] text-[#8A5C0C]">
                <IconCrown className="h-3 w-3" />
              </span>
              <span className="font-display text-[12px] font-bold tracking-[0.04em] text-[#171614]">
                八荒榜
              </span>
            </span>
            <span className="tabular-nums shrink-0 rounded-[5px] border border-[#C62F24]/28 bg-[#FBF0EC] px-1.5 py-[2px] text-[9.5px] font-bold leading-none text-[#9F2219] whitespace-nowrap">
              第{powerLeaderboard.playerRank}名
            </span>
            {worshipUnread ? (
              <span
                aria-label="今日膜拜回礼待领"
                className="pointer-events-none absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-[#D9382C] ring-2 ring-[#F5F1E8]"
              />
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => {
              playTap();
              setBondsOpen(true);
            }}
            className="relative flex h-[38px] min-w-0 items-center justify-between gap-1 rounded-[10px] border border-[#171614]/18 bg-[#FAF7F0] px-2.5 text-left shadow-[0_2px_6px_rgba(34,27,19,0.05)] transition-[transform,background-color,border-color] duration-150 hover:border-[#8A5C0C]/45 hover:bg-[#FBF6EC] active:translate-y-[1px] active:scale-[0.985]"
          >
            <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border border-[#1C634D]/28 bg-[#DCECE5] text-[#1C634D]">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.9}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="h-3 w-3"
                >
                  <path d="M10 13a4 4 0 0 0 5.66 0l2.83-2.83a4 4 0 1 0-5.66-5.66L11.2 6.1" />
                  <path d="M14 11a4 4 0 0 0-5.66 0L5.5 13.83a4 4 0 1 0 5.66 5.66L12.8 17.9" />
                </svg>
              </span>
              <span className="font-display text-[12px] font-bold tracking-[0.04em] text-[#171614]">
                宿命羁绊
              </span>
            </span>
            <span
              className={`tabular-nums shrink-0 rounded-[5px] border px-1.5 py-[2px] text-[9.5px] font-bold leading-none whitespace-nowrap ${
                activeBonds.length > 0
                  ? 'border-[#C59632]/75 bg-gradient-to-b from-[#F9E8B2] to-[#E6C068] text-[#4E3104] shadow-[0_1px_4px_rgba(197,150,50,0.28)]'
                  : 'border-[#171614]/18 bg-[#EDE6D8] text-[#4B453C]'
              }`}
            >
              已激活 {activeBonds.length}/{BONDS.length}
            </span>
          </button>
        </div>

        <section className="folio-frame px-3 py-2.5">
          <div className="relative z-10">
            <div className="flex items-center justify-between gap-2 border-b border-[#171614]/14 pb-2">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] border border-[#C62F24]/28 bg-[#F5E0DC] text-[#B4251B] shadow-[0_2px_8px_rgba(198,47,36,0.14)] ${
                    chestReady ? 'chest-ready-pulse' : ''
                  }`}
                >
                  <IconChest className="h-4 w-4" />
                </span>
                <h2 className="font-display truncate text-[15px] font-bold tracking-[0.06em] text-[#171614]">
                  山海挂机灵箱
                </h2>
                {afk.dangkangBonusActive ? (
                  <SealBadge tone="jade">当康 +15%</SealBadge>
                ) : null}
              </div>

              <button
                type="button"
                onClick={handleClaimAfk}
                className="btn-chop-ink relative shrink-0 px-2.5 py-1.5 text-[11px] tracking-[0.08em] whitespace-nowrap"
              >
                开启领取
                {chestReady ? (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-[#D9382C] ring-2 ring-[#FAF7F0]"
                  />
                ) : null}
              </button>
            </div>

            {/* 单轨 12h 柔角朱砂进度尺 */}
            <div className="mt-2.5 flex items-center gap-2 text-[10px] text-[#4B453C]">
              <span className="tabular-nums inline-flex shrink-0 items-center gap-1 font-semibold text-[#171614] whitespace-nowrap">
                <IconClock className="h-3 w-3 shrink-0 text-[#B4251B]" />
                {formatDuration(afk.clampedSeconds)}
              </span>

              <div
                className="relative h-[8px] flex-1 rounded-full border border-[#171614]/18 bg-[#EDE6D8]"
                aria-label={`挂机累计进度 ${Math.round(afkPct)}%`}
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#D53A2E] to-[#B7261C]"
                  style={{ width: afk.clampedSeconds > 0 ? `${Math.max(4, afkPct)}%` : '0%' }}
                />
                {afk.clampedSeconds > 0 ? (
                  <span
                    aria-hidden="true"
                    className="rail-cursor-pulse absolute top-1/2 h-[11px] w-[11px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-[#FAF7F0] bg-[#C62F24] shadow-[0_1px_4px_rgba(180,37,27,0.4)]"
                    style={{ left: `${afkCursorPct}%` }}
                  />
                ) : null}
              </div>

              <span className="tabular-nums shrink-0 text-[#6A6256] whitespace-nowrap">
                / 12:00:00
              </span>
            </div>

            {/* 单行水平虚线分隔收益账条 */}
            <div className="mt-2.5 grid grid-cols-3 divide-x divide-[#D0C4AE]/75 border-t border-dashed border-[#171614]/18 pt-2">
              <div className="pr-2 text-left">
                <div className="flex items-baseline justify-between gap-1 whitespace-nowrap">
                  <span className="text-[10px] text-[#4B453C]">铜钱</span>
                  <span className="tabular-nums text-[12px] font-bold text-[#B4251B]">
                    +{formatNumber(afk.copper)}
                  </span>
                </div>
                <div className="tabular-nums mt-0.5 text-[9px] text-[#6A6256]">
                  {afk.copperPerMin}/分
                </div>
              </div>

              <div className="px-2 text-left">
                <div className="flex items-baseline justify-between gap-1 whitespace-nowrap">
                  <span className="text-[10px] text-[#4B453C]">灵气</span>
                  <span className="tabular-nums text-[12px] font-bold text-[#1C634D]">
                    +{formatNumber(afk.spiritExp)}
                  </span>
                </div>
                <div className="tabular-nums mt-0.5 text-[9px] text-[#6A6256]">
                  {afk.expPerMin}/分
                </div>
              </div>

              <div className="pl-2 text-left">
                <div className="flex items-baseline justify-between gap-1 whitespace-nowrap">
                  <span className="text-[10px] text-[#4B453C]">突破石</span>
                  <span className="tabular-nums text-[12px] font-bold text-[#1B4163]">
                    +{afk.breakStone}
                  </span>
                </div>
                <div className="tabular-nums mt-0.5 text-[9px] text-[#6A6256]">
                  器魂 {afk.artifactDrops}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 温润纸井：不周山无尽试炼塔 */}
        <section className="folio-well flex items-center justify-between gap-2.5 px-3 py-2.5 shadow-[0_2px_8px_rgba(34,27,19,0.04)]">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[#1B4163]/22 bg-[#DDE7F0] text-[#1B4163]">
              <IconTower className="h-[18px] w-[18px]" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display truncate text-[13px] font-bold tracking-[0.05em] text-[#171614]">
                不周山无尽试炼塔
              </h2>
              <p className="tabular-nums mt-0.5 truncate text-[10px] text-[#4B453C]">
                当前纪录：第 {save.tower.highestFloor} 层 · 每 5 层首领重礼
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleOpenTower}
            className="btn-chop-ink shrink-0 px-3 py-1.5 text-[11px] tracking-[0.08em] whitespace-nowrap"
          >
            挑战
          </button>
        </section>
      </div>

      {/* 十卷关卡图谱 */}
      <ChapterMapModal
        open={chapterMapOpen}
        onClose={() => setChapterMapOpen(false)}
      />

      {/* 不周山无尽试炼塔 */}
      <TowerModal
        open={towerOpen}
        onClose={() => setTowerOpen(false)}
        onChallenge={handleStartTower}
      />

      {/* 八荒风云榜 */}
      <LeaderboardModal
        open={leaderboardOpen}
        onClose={() => setLeaderboardOpen(false)}
      />

      {/* 宿命羁绊图谱 */}
      <BondsModal
        open={bondsOpen}
        onClose={() => setBondsOpen(false)}
        deployedSpiritIds={deployedSpiritIds}
        ownedSpiritIds={ownedSpiritIds}
      />

      {/* 挂机灵箱开匣结算 */}
      <AfkRewardModal
        receipt={afkReceipt}
        onClose={() => setAfkReceipt(null)}
      />

      {/* 实时 5v5 战斗剧场 */}
      {activeBattle?.mode === 'campaign' && battleStageDef && battleChapterDef ? (
        <BattleArenaOverlay
          key={`campaign-${battleStageDef.globalStage}`}
          mode="campaign"
          title={`${battleStageDef.chapterIndex}-${battleStageDef.stageIndex} ${battleStageDef.name}`}
          subtitle={battleChapterDef.subtitle}
          enemies={battleStageDef.enemies}
          campaignStage={battleStageDef.globalStage}
          onClose={() => setActiveBattle(null)}
          onNext={
            battleStageDef.globalStage < 100
              ? () => {
                  const nextStage = battleStageDef.globalStage + 1;
                  selectCampaignStage(nextStage);
                  setActiveBattle({ mode: 'campaign', stage: nextStage });
                }
              : undefined
          }
        />
      ) : null}

      {activeBattle?.mode === 'tower' && battleTowerCfg ? (
        <BattleArenaOverlay
          key={`tower-${battleTowerCfg.floor}`}
          mode="tower"
          title={`不周山 · 第 ${battleTowerCfg.floor} 层`}
          subtitle={
            battleTowerCfg.floor % 5 === 0
              ? '逢五首领重礼 · 必掉 SSR 器魂'
              : '无尽试炼 · 登高破极'
          }
          enemies={battleTowerCfg.enemies}
          towerFloor={battleTowerCfg.floor}
          onClose={() => setActiveBattle(null)}
          onNext={() =>
            setActiveBattle({ mode: 'tower', floor: battleTowerCfg.floor + 1 })
          }
        />
      ) : null}
    </div>
  );
}
