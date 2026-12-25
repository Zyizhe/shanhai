import type { SVGProps } from 'react';

export type WoodcutIconProps = SVGProps<SVGSVGElement>;

function BaseIcon({
  className = 'h-4 w-4',
  children,
  ...props
}: WoodcutIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
      {...props}
    >
      {children}
    </svg>
  );
}

export function IconCompass(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <rect x="3.5" y="3.5" width="17" height="17" />
      <path d="M12 6.5 L14.5 12 L12 17.5 L9.5 12 Z" />
      <path d="M3.5 12 H6 M18 12 H20.5" />
    </BaseIcon>
  );
}

export function IconBestiary(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M4 5 H20 V19 H4 Z" />
      <path d="M12 5 V19" />
      <rect x="6.5" y="8.5" width="3" height="3" />
      <path d="M6.5 15 H9.5 M14.5 9 H17.5 M14.5 12 H17.5 M14.5 15 H17.5" />
    </BaseIcon>
  );
}

export function IconTalisman(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M7 3 H17 V21 L12 18 L7 21 Z" />
      <path d="M10 7 H14 M12 7 V14 M9.5 10.5 H14.5 M10 14 H14" />
    </BaseIcon>
  );
}

export function IconRelic(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M8.5 3.5 H15.5 L20.5 8.5 V15.5 L15.5 20.5 H8.5 L3.5 15.5 V8.5 Z" />
      <rect x="9.5" y="9.5" width="5" height="5" />
    </BaseIcon>
  );
}

export function IconTreasury(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M3 9 L12 4 L21 9" />
      <path d="M5 9 H19 V20 H5 Z" />
      <path d="M9.5 13 H14.5 V20 H9.5 Z" />
      <path d="M3 20 H21" />
    </BaseIcon>
  );
}

export function IconCoin(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <circle cx="12" cy="12" r="8.25" />
      <rect x="9.5" y="9.5" width="5" height="5" />
    </BaseIcon>
  );
}

export function IconJade(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M8 4 H16 L20 10 L12 20 L4 10 Z" />
      <path d="M4 10 H20 M12 4 L9.5 10 L12 20 L14.5 10 Z" />
    </BaseIcon>
  );
}

export function IconScroll(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <rect x="6" y="5" width="12" height="14" />
      <path d="M4 5 H20 M4 19 H20" />
      <path d="M9.5 9.5 H14.5 M9.5 12.5 H14.5 M9.5 15.5 H12.5" />
    </BaseIcon>
  );
}

export function IconSword(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M19 5 L9 15" />
      <path d="M15 5 H19 V9" />
      <path d="M6.5 12.5 L11.5 17.5" />
      <path d="M9 15 L5 19" />
    </BaseIcon>
  );
}

export function IconShield(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M12 3.5 L19 6.5 V12.5 C19 16.5 15.8 19.3 12 20.8 C8.2 19.3 5 16.5 5 12.5 V6.5 Z" />
      <path d="M12 7 V16.5" />
    </BaseIcon>
  );
}

export function IconGear(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M9 3.5 H15 L16 6.5 L19 7.5 L20.5 12 L19 16.5 L16 17.5 L15 20.5 H9 L8 17.5 L5 16.5 L3.5 12 L5 7.5 L8 6.5 Z" />
      <rect x="9.75" y="9.75" width="4.5" height="4.5" />
    </BaseIcon>
  );
}

export function IconClose(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M6 6 L18 18 M18 6 L6 18" />
    </BaseIcon>
  );
}

export function IconVolume(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M4.5 9 H8.5 L13.5 5 V19 L8.5 15 H4.5 Z" />
      <path d="M17 8.5 V15.5 M20 6.5 V17.5" />
    </BaseIcon>
  );
}

export function IconVolumeMute(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M4.5 9 H8.5 L13.5 5 V19 L8.5 15 H4.5 Z" />
      <path d="M16.5 9.5 L20.5 14.5 M20.5 9.5 L16.5 14.5" />
    </BaseIcon>
  );
}

export function IconCopy(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <rect x="8" y="8" width="11.5" height="12" />
      <path d="M16 8 V4.5 H4.5 V16.5 H8" />
    </BaseIcon>
  );
}

export function IconCheck(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M4.5 12.5 L9.5 17.5 L19.5 6.5" />
    </BaseIcon>
  );
}

export function IconDownload(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M12 4.5 V15" />
      <path d="M8 11 L12 15 L16 11" />
      <path d="M4.5 16 V19.5 H19.5 V16" />
    </BaseIcon>
  );
}

export function IconDatabase(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <rect x="4.5" y="4" width="15" height="4.5" />
      <rect x="4.5" y="9.75" width="15" height="4.5" />
      <rect x="4.5" y="15.5" width="15" height="4.5" />
    </BaseIcon>
  );
}

export function IconReset(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M5 10 V5 H10" />
      <path d="M5 5 L8.5 8.5 H19 V19 H5 V13" />
    </BaseIcon>
  );
}

export function IconTower(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M9 5 H15 L13.5 9 H10.5 Z" />
      <path d="M7.5 9 H16.5 L15.5 14 H8.5 Z" />
      <path d="M5.5 14 H18.5 V20 H5.5 Z" />
      <path d="M10.5 20 V17 H13.5 V20" />
    </BaseIcon>
  );
}

export function IconChest(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <rect x="3.5" y="7" width="17" height="12.5" />
      <path d="M3.5 11.5 H20.5" />
      <rect x="10.25" y="10" width="3.5" height="4" />
    </BaseIcon>
  );
}

export function IconCrown(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M3.5 8 H20.5 V10.5 H3.5 Z" />
      <path d="M6.5 10.5 L7.5 18 H16.5 L17.5 10.5" />
      <path d="M4.5 10.5 V14.5 M19.5 10.5 V14.5" />
    </BaseIcon>
  );
}

export function IconSpark(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M12 3.5 L14.5 9.5 L20.5 12 L14.5 14.5 L12 20.5 L9.5 14.5 L3.5 12 L9.5 9.5 Z" />
      <rect x="10.75" y="10.75" width="2.5" height="2.5" />
    </BaseIcon>
  );
}

export function IconBook(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <rect x="5" y="3.5" width="14" height="17" />
      <path d="M8.5 3.5 V20.5" />
      <path d="M5 7.5 H8.5 M5 12 H8.5 M5 16.5 H8.5" />
      <rect x="11.5" y="7.5" width="4.5" height="7" />
    </BaseIcon>
  );
}

export function IconClock(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <rect x="4" y="4" width="16" height="16" />
      <path d="M12 7.5 V12.5 L15.5 14.5" />
    </BaseIcon>
  );
}

export function IconPhone(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <rect x="6.5" y="2.75" width="11" height="18.5" />
      <path d="M10 5.5 H14 M11 18.25 H13" />
    </BaseIcon>
  );
}

export function IconMountain(props: WoodcutIconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M2.5 18.5 L8.5 8 L13 15 L15.5 11.5 L21.5 18.5 Z" />
    </BaseIcon>
  );
}
