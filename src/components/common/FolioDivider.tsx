import type { ReactNode } from 'react';

interface FolioDividerProps {
  title: string;
  right?: ReactNode;
  className?: string;
}

function FishtailGlyph({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      width="10"
      height="8"
      viewBox="0 0 10 8"
      aria-hidden="true"
      className={`shrink-0 ${flip ? 'scale-x-[-1]' : ''}`}
    >
      <path
        d="M0.8 0.8 H9.2 L6.8 4 L9.2 7.2 H0.8 L3.2 4 Z"
        fill="#C62F24"
        stroke="#C62F24"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FolioDivider({
  title,
  right,
  className = '',
}: FolioDividerProps) {
  return (
    <div className={`fishtail-divider ${className}`}>
      <div className="flex min-w-0 items-center gap-1.5">
        <FishtailGlyph />
        <span className="font-display truncate text-[12px] font-bold tracking-[0.08em] text-[#F5F1E8]">
          {title}
        </span>
        <FishtailGlyph flip />
      </div>
      {right !== undefined ? (
        <div className="tabular-nums shrink-0 text-[10px] font-medium tracking-[0.04em] text-[#D8CEBC]">
          {right}
        </div>
      ) : null}
    </div>
  );
}
