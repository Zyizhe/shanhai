import { useState } from 'react';
import { GM_RATE_PRESETS } from '@/data/gacha';
import { exportSaveCode } from '@/storage/saveCode';
import { useGameStore } from '@/store/useGameStore';
import { playPaymentDing } from '@/utils/sfx';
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

export function SettingsModal() {
  const settingsOpen = useGameStore((s) => s.settingsOpen);
  const setSettingsOpen = useGameStore((s) => s.setSettingsOpen);
  const save = useGameStore((s) => s.save);
  const saveBackend = useGameStore((s) => s.saveBackend);
  const storagePersistStatus = useGameStore((s) => s.storagePersistStatus);
  const toggleMuted = useGameStore((s) => s.toggleMuted);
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

  if (!settingsOpen) return null;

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
      setSettingsOpen(false);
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

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center p-3.5"
      style={{ backgroundColor: 'rgba(23, 22, 20, 0.68)' }}
      onClick={() => setSettingsOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="设置与双保险存档"
        className="relative flex max-h-[85%] w-full flex-col overflow-hidden rounded-[14px] border-[1.5px] border-[#171614]/55 bg-[#FAF7F0] p-[5px]"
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
              <SealBadge tone="ink">v1.0</SealBadge>
            </div>
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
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

            {/* 音效设置 */}
            <div className="flex items-stretch gap-2">
              <button
                type="button"
                onClick={toggleMuted}
                className="btn-chop-paper flex min-w-0 flex-1 items-center justify-between gap-2 rounded-[9px] px-3 py-2.5 text-left"
              >
                <span className="flex min-w-0 items-center gap-2 text-[#171614]">
                  {save.settings.muted ? (
                    <IconVolumeMute className="h-4 w-4 shrink-0 text-[#6A6256]" />
                  ) : (
                    <IconVolume className="h-4 w-4 shrink-0 text-[#B4251B]" />
                  )}
                  <span className="truncate font-medium">音效开关（合成木鱼 / 编钟 / 到账叮咚）</span>
                </span>
                <SealBadge tone={save.settings.muted ? 'ink' : 'cinnabar'}>
                  {save.settings.muted ? '已静音' : '开启'}
                </SealBadge>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (save.settings.muted) {
                    showToast('当前已静音，请先开启音效');
                    return;
                  }
                  playPaymentDing();
                  showToast('已试听合成编钟到账音效');
                }}
                className="btn-chop-ink shrink-0 whitespace-nowrap rounded-[9px] px-3 py-2.5 text-[11px] font-bold"
              >
                试听
              </button>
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
                      setSettingsOpen(false);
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
              山海异灵录 · 典藏卷 v1.0.0
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
