import type { ReactNode } from 'react';

interface GildedPanelProps {
  children: ReactNode;
  className?: string;
  strong?: boolean;
  corners?: boolean;
}

export function GildedPanel({
  children,
  className = '',
  strong = false,
  corners = false,
}: GildedPanelProps) {
  const offset = strong ? '9px' : '6px';

  return (
    <div className={`${strong ? 'folio-frame' : 'folio-box'} ${className}`}>
      {corners ? (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute h-2.5 w-2.5 rounded-tl-[4px] border-t border-l border-[#171614]/28"
            style={{ top: offset, left: offset }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute h-2.5 w-2.5 rounded-tr-[4px] border-t border-r border-[#171614]/28"
            style={{ top: offset, right: offset }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute h-2.5 w-2.5 rounded-bl-[4px] border-b border-l border-[#171614]/28"
            style={{ bottom: offset, left: offset }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute h-2.5 w-2.5 rounded-br-[4px] border-b border-r border-[#171614]/28"
            style={{ bottom: offset, right: offset }}
          />
        </>
      ) : null}
      {children}
    </div>
  );
}
