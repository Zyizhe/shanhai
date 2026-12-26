import { useCallback, useEffect } from 'react';
import { RewardFlyOverlay } from '@/components/common/RewardFlyOverlay';
import { SettingsModal } from '@/components/common/SettingsModal';
import { WorldMarqueeBar } from '@/components/common/WorldMarqueeBar';
import { BottomTabBar } from '@/components/layout/BottomTabBar';
import { MobileViewportShell } from '@/components/layout/MobileViewportShell';
import { TopResourceBar } from '@/components/layout/TopResourceBar';
import { FlashDealModal } from '@/components/mall/FlashDealModal';
import { CampaignTab } from '@/components/tabs/CampaignTab';
import { MallTab } from '@/components/tabs/MallTab';
import { RealmTab } from '@/components/tabs/RealmTab';
import { SpiritsTab } from '@/components/tabs/SpiritsTab';
import { SummonTab } from '@/components/tabs/SummonTab';
import { useGameStore } from '@/store/useGameStore';
import { setBgmScene, syncBgmFromSettings, unlockBgm } from '@/utils/bgm';
import { emitRewardFly } from '@/utils/rewardFlyer';
import { unlockAudio } from '@/utils/sfx';
import { preloadVoiceManifest, unlockVoiceAudio } from '@/utils/voice';

export function App() {
  const hydrated = useGameStore((s) => s.hydrated);
  const activeTab = useGameStore((s) => s.activeTab);
  const toast = useGameStore((s) => s.toast);
  const muted = useGameStore((s) => s.save.settings.muted);
  const bgmMuted = useGameStore((s) => s.save.settings.bgmMuted);
  const bgmVolume = useGameStore((s) => s.save.settings.bgmVolume);
  const hydrate = useGameStore((s) => s.hydrate);
  const flushNow = useGameStore((s) => s.flushNow);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    const handleUnlock = () => {
      unlockAudio();
      unlockBgm();
      unlockVoiceAudio();
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('touchstart', handleUnlock);
    };
    window.addEventListener('pointerdown', handleUnlock, { once: true, passive: true });
    window.addEventListener('touchstart', handleUnlock, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('touchstart', handleUnlock);
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    setBgmScene(activeTab === 'summon' ? 'summon' : 'main');
  }, [hydrated, activeTab]);

  useEffect(() => {
    if (!hydrated) return;
    syncBgmFromSettings();
  }, [hydrated, muted, bgmMuted, bgmVolume]);

  useEffect(() => {
    if (!hydrated) return;
    void preloadVoiceManifest();
  }, [hydrated]);

  const handleFlashDealClaimed = useCallback(() => {
    emitRewardFly({
      items: [
        { kind: 'jade', count: 12 },
        { kind: 'ticket', count: 6 },
        { kind: 'copper', count: 8 },
      ],
    });
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void flushNow();
      }
    };
    const onPageHide = () => {
      void flushNow();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [flushNow]);

  const renderTab = () => {
    switch (activeTab) {
      case 'campaign':
        return <CampaignTab />;
      case 'spirits':
        return <SpiritsTab />;
      case 'summon':
        return <SummonTab />;
      case 'realm':
        return <RealmTab />;
      case 'mall':
        return <MallTab />;
    }
  };

  return (
    <MobileViewportShell>
      {!hydrated ? (
        <div className="flex h-full items-center justify-center bg-[#F5F1E8] p-6">
          <div className="folio-frame flex flex-col items-center gap-3 px-8 py-7 text-center">
            <div className="font-display flex h-10 w-10 items-center justify-center rounded-[9px] border border-[#8D1D15]/70 bg-gradient-to-b from-[#D53A2E] to-[#B7261C] text-[20px] font-bold leading-none text-[#FAF7F0] shadow-[0_4px_12px_rgba(198,47,36,0.28)]">
              灵
            </div>
            <div className="font-display text-[22px] font-bold tracking-[0.14em] text-[#171614]">
              山海异灵录
            </div>
            <div className="text-[11px] tracking-[0.08em] text-[#4B453C]">
              正在展卷太古灵脉…
            </div>
          </div>
        </div>
      ) : (
        <>
          <TopResourceBar />
          <WorldMarqueeBar />
          <main className="relative flex-1 overflow-hidden bg-[#F5F1E8]">
            <div key={activeTab} className="folio-leaf-enter h-full w-full">
              {renderTab()}
            </div>
          </main>
          <BottomTabBar />
          <SettingsModal />
          <FlashDealModal onClaimed={handleFlashDealClaimed} />
          <RewardFlyOverlay />

          {/* 轻量墨签 Toast 提示 */}
          {toast ? (
            <div
              className="pointer-events-none absolute left-1/2 z-[60] w-max max-w-[92%] -translate-x-1/2"
              style={{ top: 'calc(max(8px, var(--sat)) + 54px)' }}
            >
              <div className="flex items-center gap-1.5 rounded-[10px] border border-[#FAF7F0]/22 bg-[#171614]/96 px-3.5 py-2 text-[11px] font-medium leading-snug text-[#FAF7F0] shadow-[0_8px_22px_rgba(23,22,20,0.28)]">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#C62F24]"
                />
                <span className="flex min-w-0 flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 break-keep text-center">
                  {toast.text.split(' ').map((part, idx) => (
                    <span
                      key={idx}
                      className={part.length <= 16 ? 'whitespace-nowrap' : 'break-keep'}
                    >
                      {part}
                    </span>
                  ))}
                </span>
              </div>
            </div>
          ) : null}
        </>
      )}
    </MobileViewportShell>
  );
}

export default App;
