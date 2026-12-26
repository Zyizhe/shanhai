import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { SealBadge } from '@/components/common/SealBadge';
import { IconClose, IconCompass, IconSpark } from '@/components/common/WoodcutIcons';
import { SpDepthLiveCard25D } from '@/components/spirits/SpDepthLiveCard25D';
import { ZhulongLiveCard25D } from '@/components/spirits/ZhulongLiveCard25D';
import { getSpiritShowcaseVerse, getSpiritUltQuote } from '@/data/ultQuotes';
import { useGameStore } from '@/store/useGameStore';
import { playTap, playUltCast } from '@/utils/sfx';
import { playSpiritVoice, preloadVoiceManifest, stopSpiritVoice } from '@/utils/voice';

export type ShowcaseSpId = 'zhulong' | 'zhurong' | 'jumang';

interface ZhulongShowcaseModalProps {
  open: boolean;
  initialSpiritId?: ShowcaseSpId;
  onClose: () => void;
}

const SP_TABS: ReadonlyArray<{
  id: ShowcaseSpId;
  name: string;
  subtitle: string;
  activeBg: string;
  activeBorder: string;
  dotColor: string;
}> = [
  {
    id: 'zhulong',
    name: '烛龙',
    subtitle: '5 层真拆层 · 昼夜差分',
    activeBg: '#1B4163',
    activeBorder: '#6EA8E5',
    dotColor: '#6EA8E5',
  },
  {
    id: 'zhurong',
    name: '祝融',
    subtitle: '3 层景深 · 南明离火',
    activeBg: '#9F2219',
    activeBorder: '#F29A58',
    dotColor: '#F29A58',
  },
  {
    id: 'jumang',
    name: '句芒',
    subtitle: '3 层景深 · 建木春生',
    activeBg: '#1C634D',
    activeBorder: '#7CE0B8',
    dotColor: '#7CE0B8',
  },
];

const ZHULONG_EXPLODE_LAYERS = [
  {
    key: 'bg',
    label: 'L1 · 墨云天穹',
    src: './assets/live25d/zhulong/bg.webp',
    z: -110,
    isWheel: false,
    tagColor: 'bg-[#1B4163]/90 text-[#FAF7F0]',
  },
  {
    key: 'wheel',
    label: 'L2 · 日月轮盘',
    src: './assets/live25d/zhulong/wheel.webp',
    z: -55,
    isWheel: true,
    tagColor: 'bg-[#8A5C0C]/92 text-[#FAF7F0]',
  },
  {
    key: 'dragon',
    label: 'L3 · 盘绕赤龙',
    src: './assets/live25d/zhulong/dragon.webp',
    z: 0,
    isWheel: false,
    tagColor: 'bg-[#B8291E]/92 text-[#FAF7F0]',
  },
  {
    key: 'charOpen',
    label: 'L4 · 烛龙神君',
    src: './assets/live25d/zhulong/character-open.webp',
    z: 55,
    isWheel: false,
    tagColor: 'bg-[#1C634D]/92 text-[#FAF7F0]',
  },
  {
    key: 'charClosed',
    label: 'L5 · 闭目差分',
    src: './assets/live25d/zhulong/character-closed.webp',
    z: 108,
    isWheel: false,
    tagColor: 'bg-[#5B337A]/92 text-[#FAF7F0]',
  },
] as const;

const DEPTH_EXPLODE_META: Record<
  'zhurong' | 'jumang',
  {
    sizeLabel: string;
    layers: ReadonlyArray<{
      key: string;
      label: string;
      src: string;
      z: number;
      tagColor: string;
    }>;
  }
> = {
  zhurong: {
    sizeLabel: '283.4 KB',
    layers: [
      {
        key: 'color',
        label: 'L1 · 原画底图',
        src: './assets/live25d/zhurong/color.webp',
        z: -80,
        tagColor: 'bg-[#9F2219]/92 text-[#FAF7F0]',
      },
      {
        key: 'depth',
        label: 'L2 · 景深灰度',
        src: './assets/live25d/zhurong/depth.webp',
        z: 0,
        tagColor: 'bg-[#4B453C]/92 text-[#FAF7F0]',
      },
      {
        key: 'emissive',
        label: 'L3 · 自发光罩',
        src: './assets/live25d/zhurong/emissive.webp',
        z: 80,
        tagColor: 'bg-[#B36A10]/94 text-[#FAF7F0]',
      },
    ],
  },
  jumang: {
    sizeLabel: '263.4 KB',
    layers: [
      {
        key: 'color',
        label: 'L1 · 原画底图',
        src: './assets/live25d/jumang/color.webp',
        z: -80,
        tagColor: 'bg-[#1C634D]/92 text-[#FAF7F0]',
      },
      {
        key: 'depth',
        label: 'L2 · 景深灰度',
        src: './assets/live25d/jumang/depth.webp',
        z: 0,
        tagColor: 'bg-[#4B453C]/92 text-[#FAF7F0]',
      },
      {
        key: 'emissive',
        label: 'L3 · 自发光罩',
        src: './assets/live25d/jumang/emissive.webp',
        z: 80,
        tagColor: 'bg-[#2C7F68]/94 text-[#FAF7F0]',
      },
    ],
  },
};

const MODE_LABELS: Record<
  ShowcaseSpId,
  {
    badgeIdle: string;
    badgeAlt: string;
    toggleIdleTitle: string;
    toggleIdleSub: string;
    toggleAltTitle: string;
    toggleAltSub: string;
    ultBtnTitle: string;
    ultBannerAccent: string;
    altBtnClass: string;
    idleBtnClass: string;
  }
> = {
  zhulong: {
    badgeIdle: '视昼 · 睁目耀阳',
    badgeAlt: '瞑夜 · 闭目永夜',
    toggleIdleTitle: '切入瞑夜',
    toggleIdleSub: '闭目永夜',
    toggleAltTitle: '切回视昼',
    toggleAltSub: '睁目耀阳',
    ultBtnTitle: '昼夜轮转',
    ultBannerAccent: '#6EA8E5',
    altBtnClass: 'border-[#6EA8E5]/60 bg-[#1B4163] text-[#FAF7F0]',
    idleBtnClass: 'border-[#D4A853]/65 bg-[#3A2F1D] text-[#F6DF9A]',
  },
  zhurong: {
    badgeIdle: '南荒火正 · 炎威',
    badgeAlt: '离火暴走 · 焚天',
    toggleIdleTitle: '烈焰暴走',
    toggleIdleSub: '离火焚天',
    toggleAltTitle: '收敛炎威',
    toggleAltSub: '复归火正',
    ultBtnTitle: '南明焚天',
    ultBannerAccent: '#F29A58',
    altBtnClass: 'border-[#F29A58]/75 bg-[#8E2417] text-[#FFE8C8]',
    idleBtnClass: 'border-[#D4A853]/65 bg-[#3E2418] text-[#F8D8A6]',
  },
  jumang: {
    badgeIdle: '东海春神 · 苍玉',
    badgeAlt: '春风渡厄 · 建木',
    toggleIdleTitle: '春风渡厄',
    toggleIdleSub: '建木流光',
    toggleAltTitle: '收敛青辉',
    toggleAltSub: '复归春神',
    ultBtnTitle: '建木回春',
    ultBannerAccent: '#7CE0B8',
    altBtnClass: 'border-[#7CE0B8]/70 bg-[#175542] text-[#E6FFF4]',
    idleBtnClass: 'border-[#7CE0B8]/45 bg-[#1B332C] text-[#CBEFE0]',
  },
};

type GyroPermissionState = 'idle' | 'enabled' | 'denied' | 'unsupported';

export function ZhulongShowcaseModal({
  open,
  initialSpiritId = 'zhulong',
  onClose,
}: ZhulongShowcaseModalProps) {
  const showToast = useGameStore((s) => s.showToast);

  const [activeSp, setActiveSp] = useState<ShowcaseSpId>(initialSpiritId);
  const [altMode, setAltMode] = useState(false);
  const [explodeView, setExplodeView] = useState(false);
  const [ultTriggerCount, setUltTriggerCount] = useState(0);
  const [ultActive, setUltActive] = useState(false);
  const [ultQuoteVisible, setUltQuoteVisible] = useState(false);
  const [gyroState, setGyroState] = useState<GyroPermissionState>('idle');
  const [gyroTilt, setGyroTilt] = useState<{ x: number; y: number } | null>(null);

  const [explodeYaw, setExplodeYaw] = useState(-32);
  const [explodePitch, setExplodePitch] = useState(14);
  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });
  const quoteTimerRef = useRef<number | null>(null);

  const clearQuoteTimer = () => {
    if (quoteTimerRef.current !== null) {
      window.clearTimeout(quoteTimerRef.current);
      quoteTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (open) {
      setActiveSp(initialSpiritId);
      setAltMode(false);
      setExplodeView(false);
      setUltActive(false);
      setUltQuoteVisible(false);
      void preloadVoiceManifest();
    } else {
      clearQuoteTimer();
      stopSpiritVoice();
      setUltQuoteVisible(false);
      setUltActive(false);
    }
    return () => {
      clearQuoteTimer();
    };
  }, [open, initialSpiritId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || gyroState !== 'enabled') return;
    let rafId = 0;
    const onOrientation = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null || rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const nx = Math.max(-1, Math.min(1, (e.gamma ?? 0) / 28));
        const ny = Math.max(-1, Math.min(1, ((e.beta ?? 45) - 45) / 28));
        setGyroTilt({ x: nx, y: ny });
      });
    };
    window.addEventListener('deviceorientation', onOrientation, { passive: true });
    return () => {
      window.removeEventListener('deviceorientation', onOrientation);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [open, gyroState]);

  if (!open) return null;

  const activeTab = SP_TABS.find((t) => t.id === activeSp) ?? SP_TABS[0];
  const modeMeta = MODE_LABELS[activeSp];
  const showcaseVerse = getSpiritShowcaseVerse(activeSp) ?? '';
  const ultQuote = getSpiritUltQuote(activeSp) ?? '';

  const stageBg =
    activeSp === 'zhulong'
      ? altMode
        ? 'radial-gradient(ellipse 80% 70% at 50% 42%, #1F2B3F 0%, #141720 68%, #0F1014 100%)'
        : 'radial-gradient(ellipse 80% 70% at 50% 42%, #332B22 0%, #1E1A16 68%, #14120F 100%)'
      : activeSp === 'zhurong'
        ? altMode
          ? 'radial-gradient(ellipse 80% 70% at 50% 42%, #4E2216 0%, #26120D 68%, #130B09 100%)'
          : 'radial-gradient(ellipse 80% 70% at 50% 42%, #39231B 0%, #201511 68%, #130F0D 100%)'
        : altMode
          ? 'radial-gradient(ellipse 80% 70% at 50% 42%, #1A4235 0%, #10241E 68%, #0B1412 100%)'
          : 'radial-gradient(ellipse 80% 70% at 50% 42%, #1F332C 0%, #131E1A 68%, #0D1210 100%)';

  const handleSwitchSpirit = (nextId: ShowcaseSpId) => {
    if (nextId === activeSp) return;
    playTap();
    clearQuoteTimer();
    stopSpiritVoice();
    setActiveSp(nextId);
    setAltMode(false);
    setExplodeView(false);
    setUltActive(false);
    setUltQuoteVisible(false);
    setExplodeYaw(-32);
    setExplodePitch(14);
  };

  const handleToggleAlt = () => {
    playTap();
    setAltMode((prev) => !prev);
  };

  const handleTriggerUlt = () => {
    playUltCast();
    playSpiritVoice(activeSp);
    if (explodeView) setExplodeView(false);
    setUltTriggerCount((c) => c + 1);
    setUltQuoteVisible(true);
    clearQuoteTimer();
    quoteTimerRef.current = window.setTimeout(() => {
      setUltQuoteVisible(false);
      quoteTimerRef.current = null;
    }, 2550);
  };

  const handleToggleExplode = () => {
    playTap();
    setExplodeView((v) => {
      const next = !v;
      if (next) {
        setExplodeYaw(-34);
        setExplodePitch(14);
      }
      return next;
    });
  };

  const handleEnableGyro = async () => {
    playTap();
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setGyroState('unsupported');
      showToast('当前设备不支持陀螺仪，可用手指或鼠标拖动赏玩');
      return;
    }

    const DOE = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };

    if (typeof DOE.requestPermission === 'function') {
      try {
        const res = await DOE.requestPermission();
        if (res === 'granted') {
          setGyroState('enabled');
          showToast('已开启手机陀螺仪，轻晃机身体验 2.5D 景深');
        } else {
          setGyroState('denied');
          showToast('未授予陀螺仪权限，仍可手指拖动体验');
        }
      } catch {
        setGyroState('denied');
        showToast('陀螺仪授权未完成，请用手指拖动体验');
      }
      return;
    }

    setGyroState((prev) => (prev === 'enabled' ? 'idle' : 'enabled'));
    showToast('已启用陀螺仪监听；桌面端可直接拖动卡片查看景深');
  };

  const handleExplodePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
    if (e.pointerType !== 'mouse') {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const handleExplodePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    setExplodeYaw((yaw) => Math.max(-68, Math.min(68, yaw + dx * 0.45)));
    setExplodePitch((pitch) => Math.max(-24, Math.min(34, pitch - dy * 0.35)));
  };

  const handleExplodeRelease = () => {
    dragRef.current.active = false;
  };

  const modalContent = (
    <div
      className="absolute inset-0 z-[60] flex flex-col overflow-hidden bg-[#171614] text-[#FAF7F0]"
      role="dialog"
      aria-modal="true"
      aria-label="太古三神 2.5D 典藏展馆"
      onClick={(e) => e.stopPropagation()}
    >
      {/* 顶部松烟墨金栏 + 三太古切换胶囊条 */}
      <header
        className="shrink-0 border-b-[1.5px] border-[#C62F24]/85 bg-gradient-to-b from-[#2A2520] to-[#171614] px-3.5 pb-2"
        style={{ paddingTop: 'max(10px, var(--sat))' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-display truncate text-[16px] font-bold tracking-[0.06em] text-[#FAF7F0]">
                {activeTab.name} · 2.5D 典藏展馆
              </h2>
              <SealBadge tone={altMode ? (activeSp === 'zhulong' ? 'ink' : 'cinnabar') : 'gold'}>
                {altMode ? modeMeta.badgeAlt : modeMeta.badgeIdle}
              </SealBadge>
            </div>
            <p className="mt-0.5 truncate text-[10px] text-[#D8CEBC]">
              {explodeView
                ? activeSp === 'zhulong'
                  ? '左右拖动旋转视角 · 检视 5 层真实透明图层'
                  : '左右拖动旋转视角 · 检视景深与自发光 3 层贴图'
                : activeSp === 'zhulong'
                  ? '轻滑赏 5 层景深视差 · 日月轮盘与闭目差分实时合成'
                  : '轻滑赏 8 步景深视差 · WebGL 实时自发光与粒子流转'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              playTap();
              stopSpiritVoice();
              onClose();
            }}
            aria-label="关闭典藏展馆"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-[#FAF7F0]/35 bg-transparent text-[#FAF7F0] transition-colors hover:border-[#C62F24] hover:bg-[#C62F24]"
          >
            <IconClose className="h-4 w-4" />
          </button>
        </div>

        {/* 烛龙 / 祝融 / 句芒 三太古切换胶囊条 */}
        <div
          role="tablist"
          aria-label="太古三神切换"
          className="mt-2 grid grid-cols-3 gap-1.5 rounded-[10px] border border-[#FAF7F0]/14 bg-[#141210]/85 p-1"
        >
          {SP_TABS.map((tab) => {
            const selected = tab.id === activeSp;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => handleSwitchSpirit(tab.id)}
                className={`flex items-center justify-center gap-1.5 rounded-[7px] border py-1.5 text-[11px] font-bold tracking-[0.06em] transition-all duration-150 ${
                  selected
                    ? 'text-[#FAF7F0] shadow-[0_2px_8px_rgba(0,0,0,0.34)]'
                    : 'border-transparent bg-transparent text-[#D8CEBC]/80 hover:bg-[#FAF7F0]/8 hover:text-[#FAF7F0]'
                }`}
                style={
                  selected
                    ? { backgroundColor: tab.activeBg, borderColor: `${tab.activeBorder}A8` }
                    : undefined
                }
              >
                <span
                  aria-hidden="true"
                  className="h-[6px] w-[6px] shrink-0 rounded-full"
                  style={{ backgroundColor: selected ? tab.dotColor : '#6A6256' }}
                />
                <span className="font-display">{tab.name}</span>
                <span className="rounded-[3px] bg-[#FAF7F0]/14 px-1 py-[0.5px] text-[8px] font-semibold tracking-normal text-[#F6DF9A]">
                  SP
                </span>
              </button>
            );
          })}
        </div>
      </header>

      {/* 中央大舞台 */}
      <div
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-5 py-3"
        style={{ background: stageBg }}
      >
        {/* 大招书法判词横条（释放特写时飘出） */}
        {ultQuoteVisible && ultQuote ? (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute top-3 right-3 left-3 z-30 flex justify-center motion-reduce:transition-none"
          >
            <div
              className="rounded-[10px] border-[1.5px] bg-[#171614]/92 px-3.5 py-1.5 text-center shadow-[0_10px_28px_rgba(0,0,0,0.52)]"
              style={{ borderColor: modeMeta.ultBannerAccent }}
            >
              <span
                className="block text-[9px] font-bold tracking-[0.2em]"
                style={{ color: modeMeta.ultBannerAccent }}
              >
                {activeTab.name} · {modeMeta.ultBtnTitle}
              </span>
              <p className="font-display mt-0.5 text-[15px] font-bold tracking-[0.08em] text-[#FAF7F0]">
                「{ultQuote}」
              </p>
            </div>
          </div>
        ) : null}

        {/* 2.5D 活卡舞台 */}
        {!explodeView ? (
          <div className="flex w-full max-w-[330px] flex-col items-center">
            {activeSp === 'zhulong' ? (
              <ZhulongLiveCard25D
                key="zhulong"
                mode="showcase"
                nightMode={altMode}
                ultTriggerCount={ultTriggerCount}
                tiltOverride={gyroTilt}
                onUltStateChange={setUltActive}
                className="w-full"
              />
            ) : (
              <SpDepthLiveCard25D
                key={activeSp}
                spiritId={activeSp}
                mode="showcase"
                altMode={altMode}
                ultTriggerCount={ultTriggerCount}
                tiltOverride={gyroTilt}
                onUltStateChange={setUltActive}
                className="w-full"
              />
            )}
            <p className="font-display mt-2 text-center text-[11px] tracking-[0.08em] text-[#E6DCCB]/92">
              {ultActive && ultQuote
                ? `「${ultQuote}」`
                : `「${showcaseVerse}」`}
            </p>
          </div>
        ) : (
          /* 3D 拆层透视视图 */
          <div
            onPointerDown={handleExplodePointerDown}
            onPointerMove={handleExplodePointerMove}
            onPointerUp={handleExplodeRelease}
            onPointerCancel={handleExplodeRelease}
            onPointerLeave={handleExplodeRelease}
            className="flex h-full w-full cursor-grab touch-none flex-col items-center justify-center active:cursor-grabbing"
            style={{ perspective: '920px' }}
          >
            <div
              className="relative aspect-[2/3] w-[206px]"
              style={{
                transformStyle: 'preserve-3d',
                transform: `rotateX(${explodePitch}deg) rotateY(${explodeYaw}deg)`,
                transition: dragRef.current.active ? 'none' : 'transform 260ms ease-out',
              }}
            >
              {activeSp === 'zhulong'
                ? ZHULONG_EXPLODE_LAYERS.map((layer) => (
                    <div
                      key={layer.key}
                      className="pointer-events-none absolute inset-0 rounded-[10px] border border-[#FAF7F0]/35 shadow-[0_8px_22px_rgba(0,0,0,0.34)]"
                      style={{
                        transform: `translateZ(${layer.z}px)`,
                        backgroundColor:
                          layer.key === 'bg' ? 'rgba(23,22,20,0.55)' : 'rgba(250,247,240,0.06)',
                      }}
                    >
                      {layer.isWheel ? (
                        <img
                          src={layer.src}
                          alt={layer.label}
                          className="absolute object-contain"
                          style={{
                            left: `${(0.4985 - 0.37931 / 2) * 100}%`,
                            top: `${(0.289 - 0.25281 / 2) * 100}%`,
                            width: `${0.37931 * 100}%`,
                            height: `${0.25281 * 100}%`,
                          }}
                        />
                      ) : (
                        <img
                          src={layer.src}
                          alt={layer.label}
                          className="h-full w-full rounded-[10px] object-cover"
                        />
                      )}
                      <span
                        className={`absolute -top-2.5 left-1.5 rounded-[5px] border border-[#FAF7F0]/35 px-1.5 py-[1px] text-[9px] font-bold tracking-[0.04em] whitespace-nowrap shadow-[0_2px_6px_rgba(0,0,0,0.35)] ${layer.tagColor}`}
                      >
                        {layer.label}
                      </span>
                    </div>
                  ))
                : DEPTH_EXPLODE_META[activeSp].layers.map((layer) => (
                    <div
                      key={layer.key}
                      className="pointer-events-none absolute inset-0 rounded-[10px] border border-[#FAF7F0]/38 shadow-[0_8px_22px_rgba(0,0,0,0.36)]"
                      style={{
                        transform: `translateZ(${layer.z}px)`,
                        backgroundColor:
                          layer.key === 'emissive'
                            ? 'rgba(12,10,9,0.28)'
                            : 'rgba(23,22,20,0.55)',
                      }}
                    >
                      <img
                        src={layer.src}
                        alt={layer.label}
                        className="h-full w-full rounded-[10px] object-cover"
                        style={layer.key === 'emissive' ? { mixBlendMode: 'screen' } : undefined}
                      />
                      <span
                        className={`absolute -top-2.5 left-1.5 rounded-[5px] border border-[#FAF7F0]/35 px-1.5 py-[1px] text-[9px] font-bold tracking-[0.04em] whitespace-nowrap shadow-[0_2px_6px_rgba(0,0,0,0.35)] ${layer.tagColor}`}
                      >
                        {layer.label}
                      </span>
                    </div>
                  ))}
            </div>
            <p className="mt-7 text-center text-[10px] tracking-[0.06em] text-[#D8CEBC]/85">
              {activeSp === 'zhulong'
                ? '5 张透明 WebP 实装总计 433.4 KB · 左右滑动可旋转查看层次间距'
                : `3 张景深 WebP 实装总计 ${DEPTH_EXPLODE_META[activeSp].sizeLabel} · 左右滑动可旋转查看贴图层次`}
            </p>
          </div>
        )}
      </div>

      {/* 底部 4 键交互控制栏 */}
      <footer
        className="shrink-0 border-t border-[#FAF7F0]/14 bg-[#1F1C18] px-3 pt-2.5"
        style={{ paddingBottom: 'max(12px, calc(var(--sab) - 6px))' }}
      >
        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={handleToggleAlt}
            className={`flex flex-col items-center justify-center rounded-[10px] border py-2 text-[10.5px] font-bold transition-all active:scale-[0.96] ${
              altMode ? modeMeta.altBtnClass : modeMeta.idleBtnClass
            }`}
          >
            <span>{altMode ? modeMeta.toggleAltTitle : modeMeta.toggleIdleTitle}</span>
            <span className="mt-0.5 text-[8.5px] font-normal opacity-80">
              {altMode ? modeMeta.toggleAltSub : modeMeta.toggleIdleSub}
            </span>
          </button>

          <button
            type="button"
            onClick={handleTriggerUlt}
            disabled={ultActive}
            className="btn-chop-cinnabar flex flex-col items-center justify-center py-2 text-[10.5px]"
          >
            <span className="inline-flex items-center gap-0.5">
              <IconSpark className="h-3 w-3" />
              <span>{modeMeta.ultBtnTitle}</span>
            </span>
            <span className="mt-0.5 text-[8.5px] font-normal text-[#F5E0DC]">
              {ultActive ? '演出中…' : '大招特写'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleToggleExplode}
            className={`flex flex-col items-center justify-center rounded-[10px] border py-2 text-[10.5px] font-bold transition-all active:scale-[0.96] ${
              explodeView
                ? 'border-[#C62F24]/80 bg-[#FAF7F0] text-[#B4251B]'
                : 'border-[#FAF7F0]/22 bg-[#2B2621] text-[#FAF7F0]'
            }`}
          >
            <span>{explodeView ? '合成舞台' : '拆层透视'}</span>
            <span className="mt-0.5 text-[8.5px] font-normal opacity-80">
              {explodeView ? '返回活卡' : activeSp === 'zhulong' ? '5 层展开' : '3 层展开'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleEnableGyro()}
            className={`flex flex-col items-center justify-center rounded-[10px] border py-2 text-[10.5px] font-bold transition-all active:scale-[0.96] ${
              gyroState === 'enabled'
                ? 'border-[#3FB896]/70 bg-[#1C634D] text-[#FAF7F0]'
                : 'border-[#FAF7F0]/22 bg-[#2B2621] text-[#D8CEBC]'
            }`}
          >
            <span className="inline-flex items-center gap-0.5">
              <IconCompass className="h-3 w-3" />
              <span>陀螺仪</span>
            </span>
            <span className="mt-0.5 text-[8.5px] font-normal opacity-80">
              {gyroState === 'enabled' ? '已启用' : gyroState === 'denied' ? '已拒绝' : '授权倾斜'}
            </span>
          </button>
        </div>
      </footer>
    </div>
  );

  const target =
    typeof document !== 'undefined'
      ? (document.querySelector('.phone-frame') as HTMLElement | null)
      : null;

  return target ? createPortal(modalContent, target) : modalContent;
}
