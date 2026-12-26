import { useRef, useState } from 'react';
import { GM_RATE_PRESETS } from '@/data/gacha';
import { getSpiritUltQuote } from '@/data/ultQuotes';
import { exportSaveCode } from '@/storage/saveCode';
import { useGameStore } from '@/store/useGameStore';
import type { SaveData } from '@/types/game';
import { setBgmScene, syncBgmFromSettings, unlockBgm, type BgmScene } from '@/utils/bgm';
import {
  playPaymentDing,
  playSpiritImpact,
  playSummonBurst,
  playTap,
  unlockAudio,
} from '@/utils/sfx';
import { playSpiritVoice, unlockVoiceAudio } from '@/utils/voice';
import { SealBadge } from './SealBadge';
import {
  IconCheck,
  IconClose,
  IconCopy,
  IconDatabase,
  IconDownload,
  IconReset,
  IconShield,
  IconSpark,
  IconVolume,
  IconVolumeMute,
} from './WoodcutIcons';

const BGM_SCENES: { id: BgmScene; label: string; tone: string }[] = [
  { id: 'main', label: '琴瑟和鸣', tone: 'G宫' },
  { id: 'battle', label: '战鼓激越', tone: 'D羽' },
  { id: 'summon', label: '太古祈灵', tone: 'E五声' },
];

const SFX_DEMOS: { id: string; label: string; sub: string; play: () => void }[] = [
  {
    id: 'axe',
    label: '重斧',
    sub: '刑天暴击',
    play: () => playSpiritImpact({ spiritId: 'xingtian', faction: 'shuangjin', vfxKind: 'slash', isCrit: true }),
  },
  {
    id: 'fire',
    label: '烈焰',
    sub: '祝融爆燃',
    play: () => playSpiritImpact({ spiritId: 'zhurong', faction: 'chiyao', vfxKind: 'fire', isUlt: true }),
  },
  {
    id: 'thunder',
    label: '雷霆',
    sub: '应龙紫雷',
    play: () => playSpiritImpact({ spiritId: 'yinglong', faction: 'xuanming', vfxKind: 'thunder', isCrit: true }),
  },
  {
    id: 'sp',
    label: '太古裂屏',
    sub: 'SP 炸屏',
    play: () => playSummonBurst('SP'),
  },
];

const VOICE_DEMOS: { id: string; label: string; sub: string }[] = [
  { id: 'zhulong', label: '烛龙', sub: '瞑晦永夜' },
  { id: 'zhurong', label: '祝融', sub: '南明离火' },
  { id: 'jumang', label: '句芒', sub: '乘龙踏春' },
  { id: 'jiuweihu', label: '九尾狐', sub: '九尾惑世' },
];

const CUTIN_MODES: { id: NonNullable<SaveData['settings']['ultCutinMode']>; label: string }[] = [
  { id: 'all', label: '全部展示' },
  { id: 'once', label: '每战首次' },
  { id: 'off', label: '关闭' },
];

export function SettingsModal() {
  const settingsOpen = useGameStore((s) => s.settingsOpen);
  const setSettingsOpen = useGameStore((s) => s.setSettingsOpen);
  const activeTab = useGameStore((s) => s.activeTab);
  const save = useGameStore((s) => s.save);
  const saveBackend = useGameStore((s) => s.saveBackend);
  const storagePersistStatus = useGameStore((s) => s.storagePersistStatus);
  const toggleMuted = useGameStore((s) => s.toggleMuted);
  const toggleBgmMuted = useGameStore((s) => s.toggleBgmMuted);
  const setBgmVolume = useGameStore((s) => s.setBgmVolume);
  const setSfxVolume = useGameStore((s) => s.setSfxVolume);
  const toggleVoiceEnabled = useGameStore((s) => s.toggleVoiceEnabled);
  const setVoiceVolume = useGameStore((s) => s.setVoiceVolume);
  const toggleMarqueeEnabled = useGameStore((s) => s.toggleMarqueeEnabled);
  const setUltCutinMode = useGameStore((s) => s.setUltCutinMode);
  const toggleGmMode = useGameStore((s) => s.toggleGmMode);
  const setGmRatePreset = useGameStore((s) => s.setGmRatePreset);
  const gmGrantPack = useGameStore((s) => s.gmGrantPack);
  const restoreFromCode = useGameStore((s) => s.restoreFromCode);
  const resetAllData = useGameStore((s) => s.resetAllData);
  const showToast = useGameStore((s) => s.showToast);

  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [versionTapCount, setVersionTapCount] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);
  const [previewScene, setPreviewScene] = useState<BgmScene | null>(null);
  const [activeSfxDemo, setActiveSfxDemo] = useState<string | null>(null);
  const [activeVoiceDemo, setActiveVoiceDemo] = useState<string | null>(null);
  const lastBgmVolRef = useRef(0.45);
  const lastSfxVolRef = useRef(0.85);
  const lastVoiceVolRef = useRef(0.9);

  if (!settingsOpen) return null;

  const masterMuted = save.settings.muted;
  const bgmMuted = save.settings.bgmMuted ?? false;
  const bgmVolume = save.settings.bgmVolume ?? 0.45;
  const sfxVolume = save.settings.sfxVolume ?? 0.85;
  const voiceEnabled = save.settings.voiceEnabled ?? true;
  const voiceVolume = save.settings.voiceVolume ?? 0.9;
  const marqueeEnabled = save.settings.marqueeEnabled ?? true;
  const ultCutinMode = save.settings.ultCutinMode ?? 'all';
  const defaultTabScene: BgmScene = activeTab === 'summon' ? 'summon' : 'main';
  const currentBgmChip: BgmScene = previewScene ?? defaultTabScene;

  const closeModal = () => {
    if (previewScene !== null) {
      setPreviewScene(null);
      setBgmScene(defaultTabScene);
    }
    setSettingsOpen(false);
  };

  const handleToggleMasterMute = () => {
    toggleMuted();
    syncBgmFromSettings();
  };

  const handleToggleBgm = () => {
    if (masterMuted) {
      // 若处于总静音下点开 BGM，一并解除总静音并确保 BGM 有音量且未静音
      toggleMuted();
      if (bgmMuted) toggleBgmMuted();
      if (bgmVolume <= 0.001) {
        setBgmVolume(lastBgmVolRef.current > 0.05 ? lastBgmVolRef.current : 0.45);
      }
      unlockBgm();
    } else if (bgmMuted || bgmVolume <= 0.001) {
      if (bgmMuted) toggleBgmMuted();
      if (bgmVolume <= 0.001) {
        setBgmVolume(lastBgmVolRef.current > 0.05 ? lastBgmVolRef.current : 0.45);
      }
      unlockBgm();
    } else {
      lastBgmVolRef.current = bgmVolume;
      toggleBgmMuted();
    }
    syncBgmFromSettings();
  };

  const handleBgmVolumeChange = (nextVal: number) => {
    if (nextVal > 0.05) lastBgmVolRef.current = nextVal;
    setBgmVolume(nextVal);
    if (nextVal > 0 && bgmMuted) {
      toggleBgmMuted();
    }
    unlockBgm();
    syncBgmFromSettings();
  };

  const handlePreviewBgm = (scene: BgmScene) => {
    if (masterMuted || bgmMuted || bgmVolume <= 0.001) {
      showToast(
        masterMuted
          ? '当前已总静音，请先解除静音再试听'
          : bgmMuted
            ? '背景音乐已静音，请先开启再试听'
            : '背景音乐音量为 0，请先调高音量再试听',
      );
      return;
    }
    setPreviewScene(scene);
    unlockBgm();
    setBgmScene(scene);
    const meta = BGM_SCENES.find((s) => s.id === scene);
    if (meta) {
      showToast(`正在试听：${meta.label}（${meta.tone}）`);
    }
  };

  const handleToggleSfx = () => {
    if (masterMuted) {
      toggleMuted();
      if (sfxVolume <= 0.001) {
        setSfxVolume(lastSfxVolRef.current > 0.05 ? lastSfxVolRef.current : 0.85);
      }
      unlockAudio();
      syncBgmFromSettings();
      return;
    }
    if (sfxVolume > 0.001) {
      lastSfxVolRef.current = sfxVolume;
      setSfxVolume(0);
    } else {
      const restore = lastSfxVolRef.current > 0.05 ? lastSfxVolRef.current : 0.85;
      setSfxVolume(restore);
      unlockAudio();
      playTap();
    }
  };

  const handleSfxVolumeChange = (nextVal: number) => {
    if (nextVal > 0.05) lastSfxVolRef.current = nextVal;
    setSfxVolume(nextVal);
  };

  const handleToggleVoice = () => {
    if (masterMuted) {
      toggleMuted();
      if (!voiceEnabled) toggleVoiceEnabled();
      if (voiceVolume <= 0.001) {
        setVoiceVolume(lastVoiceVolRef.current > 0.05 ? lastVoiceVolRef.current : 0.9);
      }
      syncBgmFromSettings();
      return;
    }
    if (!voiceEnabled || voiceVolume <= 0.001) {
      if (!voiceEnabled) toggleVoiceEnabled();
      if (voiceVolume <= 0.001) {
        setVoiceVolume(lastVoiceVolRef.current > 0.05 ? lastVoiceVolRef.current : 0.9);
      }
    } else {
      lastVoiceVolRef.current = voiceVolume;
      toggleVoiceEnabled();
    }
  };

  const handleVoiceVolumeChange = (nextVal: number) => {
    if (nextVal > 0.05) lastVoiceVolRef.current = nextVal;
    setVoiceVolume(nextVal);
    if (nextVal > 0 && !voiceEnabled) {
      toggleVoiceEnabled();
    }
  };

  const handleAuditionSfx = (demoId: string) => {
    if (masterMuted || sfxVolume <= 0.001) {
      showToast(masterMuted ? '当前已总静音，请先解除静音' : '音效音量为 0，请先调高音效');
      return;
    }
    const demo = SFX_DEMOS.find((d) => d.id === demoId);
    if (!demo) return;
    unlockAudio();
    setActiveSfxDemo(demo.id);
    demo.play();
    showToast(`正在试听：${demo.label}（${demo.sub}）`);
  };

  const handleAuditionVoice = (spiritId: string) => {
    if (masterMuted || !voiceEnabled || voiceVolume <= 0.001) {
      showToast(
        masterMuted
          ? '当前已总静音，请先解除静音'
          : !voiceEnabled
            ? '大招语音已关闭，请先开启'
            : '语音音量为 0，请先调高语音',
      );
      return;
    }
    const demo = VOICE_DEMOS.find((d) => d.id === spiritId);
    if (!demo) return;
    unlockAudio();
    unlockVoiceAudio();
    setActiveVoiceDemo(demo.id);
    playSpiritVoice(demo.id);
    const quote = getSpiritUltQuote(demo.id);
    showToast(
      quote ? `正在试听${demo.label}：「${quote}」` : `正在试听${demo.label}大招配音`,
    );
  };

  const handleCopyCode = async () => {
    const code = exportSaveCode(save);
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      showToast('已复制压缩存档码（SHYL1 Base64）');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setImportText(code);
      showToast('剪贴板受限，已填入下方文本框供手动复制');
    }
  };

  const handleImport = () => {
    const res = restoreFromCode(importText);
    if (res.ok) {
      setImportError(null);
      setImportText('');
      closeModal();
    } else {
      setImportError(res.error);
    }
  };

  const handleVersionTap = () => {
    const next = versionTapCount + 1;
    if (next >= 5) {
      setVersionTapCount(0);
      toggleGmMode();
    } else {
      setVersionTapCount(next);
    }
  };

  const persistLabel =
    storagePersistStatus === 'granted'
      ? '已获浏览器防清理授权'
      : storagePersistStatus === 'denied'
        ? '浏览器暂未授予持久锁（建议常备存档码）'
        : '环境不支持 persist()（建议常备存档码）';

  const isBgmEffectivelyMuted = masterMuted || bgmMuted || bgmVolume <= 0.001;
  const bgmBadgeText = masterMuted ? '总静音中' : bgmMuted || bgmVolume <= 0.001 ? '已静音' : '奏鸣中';
  const sfxBadgeText = masterMuted ? '总静音中' : sfxVolume <= 0.001 ? '已静音' : '开启';
  const isVoiceEffectivelyOff = masterMuted || !voiceEnabled || voiceVolume <= 0.001;
  const voiceBadgeText = masterMuted ? '总静音中' : !voiceEnabled || voiceVolume <= 0.001 ? '已关闭' : '开启';

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center p-3.5"
      style={{ backgroundColor: 'rgba(23, 22, 20, 0.68)' }}
      onClick={closeModal}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="设置与双保险存档"
        className="relative flex max-h-[86%] w-full flex-col overflow-hidden rounded-[14px] border-[1.5px] border-[#171614]/55 bg-[#FAF7F0] p-[5px]"
        style={{
          boxShadow:
            '0 18px 44px rgba(23, 22, 20, 0.34), 0 4px 12px rgba(23, 22, 20, 0.14)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[10px] border border-[#171614]/15 bg-[#FAF7F0]">
          {/* 头部 */}
          <div className="flex shrink-0 items-center justify-between border-b border-[#171614]/14 bg-[#EDE6D8] px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-[16px] font-bold tracking-[0.06em] text-[#171614]">
                设置与双保险存档
              </h2>
              <SealBadge tone="cinnabar">v2.5</SealBadge>
            </div>
            <button
              type="button"
              onClick={closeModal}
              aria-label="关闭设置"
              className="btn-chop-paper flex h-7 w-7 items-center justify-center rounded-[9px] text-[#171614]"
            >
              <IconClose className="h-4 w-4" />
            </button>
          </div>

          {/* 滚动内容 */}
          <div className="scroll-pane flex-1 space-y-3 p-3.5 text-[12px] text-[#171614]">
            {/* 存储状态 */}
            <div className="folio-well p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-bold text-[#171614]">
                  <IconDatabase className="h-3.5 w-3.5 text-[#171614]" />
                  自动存档引擎
                </span>
                <SealBadge tone="jade">
                  {saveBackend === 'idb' ? 'IndexedDB 双槽' : 'LocalStorage 兜底'}
                </SealBadge>
              </div>
              <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#4B453C]">
                <IconShield className="h-3.5 w-3.5 shrink-0 text-[#1C634D]" />
                <span>{persistLabel}</span>
              </p>
              <p className="tabular-nums mt-1 text-[10px] text-[#6A6256]">
                最近保存：{new Date(save.player.lastSavedAt).toLocaleString('zh-CN')}
              </p>
            </div>

            {/* 音律与音效双控面板 */}
            <div className="folio-box space-y-2.5 p-3">
              <div className="flex items-center justify-between gap-2 border-b border-[#171614]/10 pb-2">
                <span className="flex items-center gap-1.5 font-bold text-[#171614]">
                  {masterMuted ? (
                    <IconVolumeMute className="h-4 w-4 shrink-0 text-[#6A6256]" />
                  ) : (
                    <IconVolume className="h-4 w-4 shrink-0 text-[#B4251B]" />
                  )}
                  音律与音效
                </span>
                <button
                  type="button"
                  onClick={handleToggleMasterMute}
                  className={`rounded-[8px] border px-2 py-0.5 text-[10px] font-bold transition-transform duration-[110ms] active:translate-y-[1px] ${
                    masterMuted
                      ? 'border-[#8D1D15] bg-[#C62F24] text-[#FAF7F0]'
                      : 'border-[#171614]/22 bg-[#F5F1E8] text-[#4B453C]'
                  }`}
                >
                  {masterMuted ? '已总静音 · 点击恢复' : '一键总静音'}
                </button>
              </div>

              {/* 国风背景音乐（BGM） */}
              <div className="space-y-2 rounded-[9px] border border-[#171614]/12 bg-[#F5F1E8] p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#171614]">国风背景音乐（BGM）</span>
                  <button
                    type="button"
                    onClick={handleToggleBgm}
                    className="transition-transform duration-[110ms] active:scale-95"
                    aria-label="切换背景音乐静音"
                  >
                    <SealBadge tone={isBgmEffectivelyMuted ? 'ink' : 'jade'}>
                      {bgmBadgeText}
                    </SealBadge>
                  </button>
                </div>

                <div className="flex items-center gap-2.5">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(bgmVolume * 100)}
                    onChange={(e) => handleBgmVolumeChange(Number(e.target.value) / 100)}
                    aria-label="背景音乐音量"
                    className="h-1.5 flex-1 cursor-pointer rounded-full accent-[#C62F24]"
                  />
                  <span className="tabular-nums w-9 text-right text-[11px] font-semibold text-[#4B453C]">
                    {Math.round(bgmVolume * 100)}%
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                  {BGM_SCENES.map((scene) => {
                    const active = currentBgmChip === scene.id;
                    return (
                      <button
                        key={scene.id}
                        type="button"
                        onClick={() => handlePreviewBgm(scene.id)}
                        className={`flex flex-col items-center justify-center rounded-[8px] border px-1.5 py-1.5 leading-tight transition-colors ${
                          active
                            ? 'border-[#8D1D15]/70 bg-[#F5E0DC] text-[#B4251B]'
                            : 'border-[#171614]/18 bg-[#FAF7F0] text-[#4B453C]'
                        }`}
                      >
                        <span className="whitespace-nowrap text-[11px] font-bold">
                          {scene.label}
                        </span>
                        <span className="text-[9px] opacity-75">{scene.tone}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 游戏音效（SFX） */}
              <div className="space-y-2 rounded-[9px] border border-[#171614]/12 bg-[#F5F1E8] p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#171614]">游戏音效（SFX · CC0 真声）</span>
                  <button
                    type="button"
                    onClick={handleToggleSfx}
                    className="transition-transform duration-[110ms] active:scale-95"
                    aria-label="切换游戏音效静音"
                  >
                    <SealBadge tone={masterMuted || sfxVolume <= 0.001 ? 'ink' : 'cinnabar'}>
                      {sfxBadgeText}
                    </SealBadge>
                  </button>
                </div>

                <div className="flex items-center gap-2.5">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(sfxVolume * 100)}
                    onChange={(e) => handleSfxVolumeChange(Number(e.target.value) / 100)}
                    aria-label="游戏音效音量"
                    className="h-1.5 flex-1 cursor-pointer rounded-full accent-[#C62F24]"
                  />
                  <span className="tabular-nums w-9 text-right text-[11px] font-semibold text-[#4B453C]">
                    {Math.round(sfxVolume * 100)}%
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                  {SFX_DEMOS.map((demo) => {
                    const active = activeSfxDemo === demo.id;
                    return (
                      <button
                        key={demo.id}
                        type="button"
                        onClick={() => handleAuditionSfx(demo.id)}
                        className={`flex flex-col items-center justify-center rounded-[8px] border px-1 py-1.5 leading-tight transition-transform duration-[110ms] active:scale-95 ${
                          active
                            ? 'border-[#8D1D15]/70 bg-[#F5E0DC] text-[#B4251B]'
                            : 'border-[#171614]/18 bg-[#FAF7F0] text-[#4B453C]'
                        }`}
                      >
                        <span className="whitespace-nowrap text-[11px] font-bold">
                          {demo.label}
                        </span>
                        <span className="whitespace-nowrap text-[9px] opacity-75">
                          {demo.sub}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 大招古风语音 */}
              <div className="space-y-2 rounded-[9px] border border-[#171614]/12 bg-[#F5F1E8] p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#171614]">大招古风语音</span>
                  <button
                    type="button"
                    onClick={handleToggleVoice}
                    className="transition-transform duration-[110ms] active:scale-95"
                    aria-label="切换大招古风语音开关"
                  >
                    <SealBadge tone={isVoiceEffectivelyOff ? 'ink' : 'gold'}>
                      {voiceBadgeText}
                    </SealBadge>
                  </button>
                </div>

                <div className="flex items-center gap-2.5">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(voiceVolume * 100)}
                    onChange={(e) => handleVoiceVolumeChange(Number(e.target.value) / 100)}
                    aria-label="大招古风语音音量"
                    className="h-1.5 flex-1 cursor-pointer rounded-full accent-[#C62F24]"
                  />
                  <span className="tabular-nums w-9 text-right text-[11px] font-semibold text-[#4B453C]">
                    {Math.round(voiceVolume * 100)}%
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                  {VOICE_DEMOS.map((demo) => {
                    const active = activeVoiceDemo === demo.id;
                    return (
                      <button
                        key={demo.id}
                        type="button"
                        onClick={() => handleAuditionVoice(demo.id)}
                        className={`flex flex-col items-center justify-center rounded-[8px] border px-1 py-1.5 leading-tight transition-transform duration-[110ms] active:scale-95 ${
                          active
                            ? 'border-[#8A5C0C]/75 bg-[#F1E6CC] text-[#7D5710]'
                            : 'border-[#171614]/18 bg-[#FAF7F0] text-[#4B453C]'
                        }`}
                      >
                        <span className="whitespace-nowrap text-[11px] font-bold">
                          {demo.label}
                        </span>
                        <span className="whitespace-nowrap text-[9px] opacity-75">
                          {demo.sub}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <p className="text-[10px] leading-relaxed text-[#6A6256]">
                  已内置 11 尊 SSR/SP 专属古风大招配音（发声时自动压低 BGM）；如需自定义替换，放入 raw-assets/voice/ 并运行 npm run sync-voice
                </p>
              </div>

              {/* 战斗大招 45° 特写模式 */}
              <div className="space-y-1.5 rounded-[9px] border border-[#171614]/12 bg-[#F5F1E8] p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#171614]">战斗大招 45° 特写</span>
                  <SealBadge tone="gold">
                    {CUTIN_MODES.find((m) => m.id === ultCutinMode)?.label ?? '全部展示'}
                  </SealBadge>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {CUTIN_MODES.map((mode) => {
                    const active = ultCutinMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => {
                          setUltCutinMode(mode.id);
                          playTap();
                        }}
                        className={`rounded-[8px] border py-1.5 text-[11px] font-bold transition-colors ${
                          active
                            ? 'border-[#7D5710]/55 bg-[#F1E6CC] text-[#7D5710]'
                            : 'border-[#171614]/18 bg-[#FAF7F0] text-[#4B453C]'
                        }`}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 全服捷报走马灯 */}
              <div className="flex items-center justify-between gap-2 rounded-[9px] border border-[#171614]/12 bg-[#F5F1E8] px-2.5 py-2">
                <span className="font-semibold text-[#171614]">全服捷报走马灯</span>
                <button
                  type="button"
                  onClick={() => {
                    toggleMarqueeEnabled();
                    playTap();
                  }}
                  aria-label="切换全服捷报走马灯"
                  className="transition-transform duration-[110ms] active:scale-95"
                >
                  <SealBadge tone={marqueeEnabled ? 'jade' : 'ink'}>
                    {marqueeEnabled ? '开启' : '已关闭'}
                  </SealBadge>
                </button>
              </div>
            </div>

            {/* 存档码导出与导入 */}
            <div className="folio-box space-y-2.5 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="whitespace-nowrap font-bold text-[#171614]">
                  存档码防丢备份
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="btn-chop-ink flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[9px] px-2.5 py-1.5 text-[11px]"
                >
                  {copied ? (
                    <IconCheck className="h-3.5 w-3.5" />
                  ) : (
                    <IconCopy className="h-3.5 w-3.5" />
                  )}
                  {copied ? '已复制' : '复制存档码'}
                </button>
              </div>
              <textarea
                value={importText}
                onChange={(e) => {
                  setImportText(e.target.value);
                  if (importError) setImportError(null);
                }}
                placeholder="在此粘贴 SHYL1: 开头的存档码以恢复进度…"
                rows={3}
                className="w-full rounded-[9px] border border-[#171614]/22 bg-[#F5F1E8] p-2.5 font-mono text-[10px] text-[#171614] placeholder:text-[#6A6256] focus:border-[#C62F24]"
              />
              {importError ? (
                <p className="text-[11px] font-medium text-[#B4251B]">
                  {importError}
                </p>
              ) : null}
              <button
                type="button"
                onClick={handleImport}
                className="btn-chop-paper flex w-full items-center justify-center gap-1.5 rounded-[9px] py-2 text-[12px]"
              >
                <IconDownload className="h-3.5 w-3.5 text-[#171614]" />
                粘贴恢复存档
              </button>
            </div>

            {/* 隐藏 GM 开关 */}
            <div className="folio-well space-y-2 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-bold text-[#171614]">
                  <IconSpark className="h-3.5 w-3.5 text-[#B4251B]" />
                  天道神豪开关（GM）
                </span>
                <button
                  type="button"
                  onClick={toggleGmMode}
                  className={`rounded-[9px] border px-2.5 py-0.5 text-[10px] font-bold transition-transform duration-[110ms] active:translate-y-[1px] ${
                    save.settings.gmMode
                      ? 'border-[#8D1D15] bg-[#C62F24] text-[#FAF7F0]'
                      : 'border-[#171614]/24 bg-[#FAF7F0] text-[#4B453C]'
                  }`}
                >
                  {save.settings.gmMode ? '已开启' : '未开启'}
                </button>
              </div>
              {save.settings.gmMode ? (
                <div className="space-y-1.5 pt-1">
                  <p className="text-[10px] text-[#4B453C]">
                    开启后可切换抽卡爆率预设，并联动模拟无限 648：
                  </p>
                  <div className="grid grid-cols-1 gap-1.5">
                    {(['normal', 'lucky', 'emperor'] as const).map((preset) => {
                      const active = save.settings.gmRatePreset === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setGmRatePreset(preset)}
                          className={`rounded-[9px] border px-2.5 py-1.5 text-left text-[11px] transition-colors ${
                            active
                              ? 'border-[#B4251B]/45 bg-[#F5E0DC] font-bold text-[#B4251B]'
                              : 'border-[#171614]/18 bg-[#FAF7F0] font-medium text-[#4B453C]'
                          }`}
                        >
                          {GM_RATE_PRESETS[preset].label}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      gmGrantPack();
                      playPaymentDing();
                    }}
                    className="btn-chop-cinnabar mt-1 w-full rounded-[9px] py-2 text-[11px] font-bold"
                  >
                    一键领取神豪补给（仙玉+6.48万 / 符+100）
                  </button>
                </div>
              ) : (
                <p className="text-[10px] text-[#6A6256]">
                  默认采用「有节奏爽玩模式」保留成长乐趣；亦可随时开启释放神豪模式。
                </p>
              )}
            </div>

            {/* 重置存档 */}
            <div className="pt-0.5">
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-[9px] border border-[#B4251B]/45 bg-[#F5E0DC] py-2 text-[11px] font-semibold text-[#B4251B] transition-transform duration-[110ms] active:translate-y-[1px]"
                >
                  <IconReset className="h-3.5 w-3.5" />
                  重置本地存档为初始状态
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await resetAllData();
                      setConfirmReset(false);
                      closeModal();
                    }}
                    className="btn-chop-cinnabar flex-1 rounded-[9px] py-2 text-[11px]"
                  >
                    确认清空并重开
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="btn-chop-paper flex-1 rounded-[9px] py-2 text-[11px]"
                  >
                    取消
                  </button>
                </div>
              )}
            </div>

            {/* 隐藏彩蛋：连点版本 5 次亦可切换 GM */}
            <button
              type="button"
              onClick={handleVersionTap}
              className="tabular-nums block w-full py-1 text-center text-[10px] tracking-[0.04em] text-[#6A6256]"
            >
              山海异灵录 · 典藏卷 v2.5.0
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
