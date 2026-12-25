import type { ReactNode } from 'react';

interface SealBadgeProps {
  children: ReactNode;
  tone?: 'cinnabar' | 'gold' | 'jade' | 'ink';
  className?: string;
}

const TONE_MAP = {
  cinnabar: 'bg-[#C62F24] text-[#FAF7F0] border border-[#8D1D15]/70',
  gold: 'bg-[#F1E6CC] text-[#7D5710] border border-[#7D5710]/36',
  jade: 'bg-[#DCECE5] text-[#1C634D] border border-[#1C634D]/34',
  ink: 'bg-[#FAF7F0] text-[#171614] border border-[#171614]/26',
} as const;

export function SealBadge({
  children,
  tone = 'ink',
  className = '',
}: SealBadgeProps) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-[5px] px-1.5 py-[1.5px] text-[10px] font-semibold leading-tight tracking-[0.03em] whitespace-nowrap ${TONE_MAP[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
