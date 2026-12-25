import { useState, type ReactNode } from 'react';
import { IconPhone } from '@/components/common/WoodcutIcons';

interface MobileViewportShellProps {
  children: ReactNode;
}

export function MobileViewportShell({ children }: MobileViewportShellProps) {
  const [simSafeArea, setSimSafeArea] = useState(false);

  return (
    <div className="desktop-backdrop relative flex h-[var(--app-height)] w-full items-center justify-center overflow-hidden">
      {/* 仅宽屏桌面预览时展示的温润素签辅助胶囊 */}
      <div className="hidden lg:flex fixed right-5 bottom-4 z-40 items-center gap-2 rounded-full border border-[#4B453C]/55 bg-[#FAF7F0] px-3.5 py-1.5 text-[11px] text-[#171614] shadow-[0_6px_18px_rgba(0,0,0,0.28)]">
        <IconPhone className="h-3.5 w-3.5 text-[#171614]" />
        <span className="tabular-nums font-medium">9:19.5 竖屏预览</span>
        <span aria-hidden="true" className="text-[#6A6256]/70">
          |
        </span>
        <button
          type="button"
          onClick={() => setSimSafeArea((v) => !v)}
          className={`font-medium transition-colors ${
            simSafeArea ? 'font-bold text-[#B4251B]' : 'text-[#4B453C] hover:text-[#171614]'
          }`}
        >
          {simSafeArea ? '已开灵动岛安全区' : '模拟灵动岛安全区'}
        </button>
      </div>

      {/* 核心竖屏书匣舞台 */}
      <div
        className="phone-frame"
        data-sim-safe={simSafeArea ? 'true' : 'false'}
      >
        {/* 桌面端模拟灵动岛视觉标尺（严格使用 absolute，防止 520-639px 逃框） */}
        {simSafeArea ? (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-2.5 left-1/2 z-50 h-[26px] w-[108px] -translate-x-1/2 rounded-full border border-[#4B453C]/65 bg-[#171614]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-2 left-1/2 z-50 h-[4px] w-[124px] -translate-x-1/2 rounded-full bg-[#171614]/45"
            />
          </>
        ) : null}

        {children}
      </div>
    </div>
  );
}
