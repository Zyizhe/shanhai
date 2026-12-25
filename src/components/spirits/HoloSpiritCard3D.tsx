import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { SpiritCardThumb } from '@/components/common/SpiritCardThumb';
import type { SpiritDef, StarTier } from '@/types/game';

interface HoloSpiritCard3DProps {
  spirit: SpiritDef;
  owned?: boolean;
  level?: number;
  starTier?: StarTier;
  className?: string;
}

const MAX_TILT_DEG = 13;
const MAX_GYRO_TILT_DEG = 10;

interface TiltState {
  rx: number;
  ry: number;
  px: number; // -1..1
  py: number; // -1..1
  active: boolean;
}

const IDLE_TILT: TiltState = {
  rx: 0,
  ry: 0,
  px: 0,
  py: 0,
  active: false,
};

export function HoloSpiritCard3D({
  spirit,
  owned = true,
  level,
  starTier = 0,
  className = '',
}: HoloSpiritCard3DProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const pointerActiveRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const [tilt, setTilt] = useState<TiltState>(IDLE_TILT);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    mq.addListener(sync);
    return () => mq.removeListener(sync);
  }, []);

  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      return;
    }

    const onOrientation = (e: DeviceOrientationEvent) => {
      if (pointerActiveRef.current) return;
      if (e.gamma == null || e.beta == null) return;
      const nx = Math.max(-1, Math.min(1, e.gamma / 30));
      const ny = Math.max(-1, Math.min(1, (e.beta - 45) / 30));

      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        if (pointerActiveRef.current) return;
        setTilt({
          rx: Number((-ny * MAX_GYRO_TILT_DEG).toFixed(2)),
          ry: Number((nx * MAX_GYRO_TILT_DEG).toFixed(2)),
          px: nx,
          py: ny,
          active: true,
        });
      });
    };

    window.addEventListener('deviceorientation', onOrientation, { passive: true });
    return () => {
      window.removeEventListener('deviceorientation', onOrientation);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [reducedMotion]);

  const updateFromClient = (clientX: number, clientY: number) => {
    if (reducedMotion || !frameRef.current) return;
    const rect = frameRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((clientY - rect.top) / rect.height) * 2 - 1));
    setTilt({
      rx: Number((-ny * MAX_TILT_DEG).toFixed(2)),
      ry: Number((nx * MAX_TILT_DEG).toFixed(2)),
      px: nx,
      py: ny,
      active: true,
    });
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (reducedMotion) return;
    pointerActiveRef.current = true;
    if (e.pointerType !== 'mouse') {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failures on synthetic events
      }
    }
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (reducedMotion) return;
    if (e.pointerType === 'mouse' || e.buttons > 0 || pointerActiveRef.current) {
      pointerActiveRef.current = true;
      updateFromClient(e.clientX, e.clientY);
    }
  };

  const handleRelease = (e: ReactPointerEvent<HTMLDivElement>) => {
    pointerActiveRef.current = false;
    if (e.pointerType !== 'mouse' && e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore release errors
      }
    }
    setTilt(IDLE_TILT);
  };

  const effectiveActive = !reducedMotion && tilt.active;
  const intensity = effectiveActive
    ? Math.min(1, Math.hypot(tilt.px, tilt.py))
    : 0;
  const lightX = effectiveActive ? 50 + tilt.px * 44 : 28;
  const lightY = effectiveActive ? 50 + tilt.py * 44 : 22;
  const sweepPos = effectiveActive ? 50 + (tilt.px * 0.72 + tilt.py * 0.45) * 42 : 24;

  const isSp = spirit.rarity === 'SP';
  const isSsr = spirit.rarity === 'SSR';

  // 温润鎏金珠光斜扫（克制典雅，杜绝廉价彩虹糊脸）
  const radialSheen = isSp
    ? `radial-gradient(circle at ${lightX}% ${lightY}%, rgba(255, 244, 214, 0.88) 0%, rgba(235, 190, 128, 0.44) 30%, rgba(198, 72, 58, 0.14) 56%, rgba(255, 244, 214, 0) 76%)`
    : isSsr
      ? `radial-gradient(circle at ${lightX}% ${lightY}%, rgba(255, 248, 224, 0.86) 0%, rgba(226, 184, 96, 0.42) 34%, rgba(255, 248, 224, 0) 72%)`
      : `radial-gradient(circle at ${lightX}% ${lightY}%, rgba(255, 251, 238, 0.76) 0%, rgba(224, 206, 168, 0.3) 36%, rgba(255, 251, 238, 0) 72%)`;

  const diagonalBand = `linear-gradient(122deg, transparent ${sweepPos - 26}%, rgba(255, 246, 220, 0.18) ${sweepPos - 11}%, rgba(244, 215, 148, 0.66) ${sweepPos}%, rgba(255, 250, 238, 0.34) ${sweepPos + 9}%, transparent ${sweepPos + 24}%)`;

  const rimColor = isSp
    ? 'rgba(246, 205, 134, 0.58)'
    : isSsr
      ? 'rgba(232, 190, 102, 0.52)'
      : 'rgba(255, 248, 228, 0.42)';

  const outerShadow = effectiveActive
    ? `${(-tilt.px * 8).toFixed(1)}px ${(10 + tilt.py * 4).toFixed(1)}px 24px rgba(23, 22, 20, 0.24), 0 2px 6px rgba(23, 22, 20, 0.08)`
    : isSp
      ? '0 7px 18px rgba(198, 47, 36, 0.22), 0 2px 5px rgba(23, 22, 20, 0.08)'
      : '0 6px 16px rgba(34, 27, 19, 0.14), 0 1px 3px rgba(34, 27, 19, 0.06)';

  const transformValue = reducedMotion
    ? 'none'
    : `perspective(760px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`;

  return (
    <div className={`flex flex-col items-center ${className}`}>
      <div
        ref={frameRef}
        role="img"
        aria-label={`${spirit.name} 3D 灵光闪卡`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handleRelease}
        onPointerCancel={handleRelease}
        onPointerLeave={handleRelease}
        className={`relative h-[200px] w-[144px] rounded-[11px] select-none ${
          reducedMotion ? '' : 'cursor-grab touch-none active:cursor-grabbing'
        }`}
        style={{
          transform: transformValue,
          transformStyle: 'preserve-3d',
          boxShadow: outerShadow,
          transition: effectiveActive
            ? 'transform 75ms ease-out, box-shadow 120ms ease-out'
            : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 420ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <div className="relative h-full w-full overflow-hidden rounded-[11px]">
          <SpiritCardThumb
            spirit={spirit}
            owned={owned}
            level={level}
            starTier={starTier}
            size="lg"
          />

          {/* 温润鎏金珠光斜扫高光层 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-30 rounded-[11px]"
            style={{
              backgroundImage: `${radialSheen}, ${diagonalBand}`,
              mixBlendMode: 'soft-light',
              opacity: owned
                ? effectiveActive
                  ? 0.65 + intensity * 0.32
                  : 0.36
                : effectiveActive
                  ? 0.28 + intensity * 0.2
                  : 0.12,
              transition: effectiveActive ? 'opacity 90ms ease' : 'opacity 360ms ease',
            }}
          />

          {/* 细腻珠光边缘折影 */}
          {!reducedMotion ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-30 rounded-[11px] border"
              style={{
                borderColor: rimColor,
                opacity: owned
                  ? effectiveActive
                    ? 0.35 + intensity * 0.55
                    : 0.18
                  : 0.08,
                boxShadow: effectiveActive
                  ? `inset ${(tilt.px * 4).toFixed(1)}px ${(tilt.py * 4).toFixed(1)}px 16px rgba(255, 246, 224, ${owned ? 0.26 : 0.12})`
                  : 'none',
                transition: effectiveActive ? 'opacity 90ms ease' : 'opacity 360ms ease',
              }}
            />
          ) : null}
        </div>
      </div>

      <p className="mt-1.5 text-center text-[9px] tracking-[0.12em] text-[#6A6256] select-none">
        {reducedMotion ? '静赏原典灵光' : '轻滑赏 3D 灵光'}
      </p>
    </div>
  );
}
