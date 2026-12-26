export type FlyRewardKind = 'copper' | 'jade' | 'ticket' | 'artifact';

export interface FlyRewardItem {
  kind: FlyRewardKind;
  count: number; // 建议传粒子个数 4..16，内部自动封顶防卡顿（单次总粒子 <= 32）
}

export interface RewardFlyPayload {
  originX?: number; // 视口 clientX（缺省则从 .phone-frame 中下偏中发射）
  originY?: number; // 视口 clientY
  items: FlyRewardItem[];
}

const MAX_PARTICLES_PER_ITEM = 16;
const MAX_PARTICLES_PER_EMIT = 32;

const anchorRegistry = new Map<FlyRewardKind, HTMLElement>();
const flyListeners = new Set<(payload: RewardFlyPayload) => void>();
const pulseListeners = new Set<(kind: FlyRewardKind) => void>();

function normalizeItems(items: FlyRewardItem[]): FlyRewardItem[] {
  const valid = items
    .map((item) => ({
      kind: item.kind,
      count: Number.isFinite(item.count)
        ? Math.min(MAX_PARTICLES_PER_ITEM, Math.max(0, Math.floor(item.count)))
        : 0,
    }))
    .filter((item) => item.count > 0);

  if (valid.length === 0) return [];

  const total = valid.reduce((sum, item) => sum + item.count, 0);
  if (total <= MAX_PARTICLES_PER_EMIT) return valid;

  // 若总粒子超过 32，按比例缩放并尽量为每类保留至少 1 颗
  const scaled = valid.map((item) => ({
    kind: item.kind,
    count: Math.max(1, Math.floor((item.count / total) * MAX_PARTICLES_PER_EMIT)),
  }));

  let scaledTotal = scaled.reduce((sum, item) => sum + item.count, 0);
  while (scaledTotal > MAX_PARTICLES_PER_EMIT) {
    let maxIdx = 0;
    for (let i = 1; i < scaled.length; i++) {
      if (scaled[i].count > scaled[maxIdx].count) maxIdx = i;
    }
    if (scaled[maxIdx].count <= 1) {
      scaled.splice(maxIdx, 1);
    } else {
      scaled[maxIdx].count -= 1;
    }
    scaledTotal -= 1;
  }

  return scaled;
}

export function registerResourceAnchor(
  kind: FlyRewardKind,
  el: HTMLElement | null,
): void {
  if (el) {
    anchorRegistry.set(kind, el);
  } else {
    anchorRegistry.delete(kind);
  }
}

export function getResourceAnchor(kind: FlyRewardKind): HTMLElement | null {
  const el = anchorRegistry.get(kind);
  if (!el || !el.isConnected) return null;
  return el;
}

export function emitRewardFly(payload: RewardFlyPayload): void {
  const normalized = normalizeItems(payload.items);
  if (normalized.length === 0 || flyListeners.size === 0) return;

  const event: RewardFlyPayload = {
    originX: payload.originX,
    originY: payload.originY,
    items: normalized,
  };

  for (const fn of Array.from(flyListeners)) {
    fn(event);
  }
}

export function subscribeRewardFly(
  fn: (payload: RewardFlyPayload) => void,
): () => void {
  flyListeners.add(fn);
  return () => {
    flyListeners.delete(fn);
  };
}

export function subscribeResourcePulse(
  fn: (kind: FlyRewardKind) => void,
): () => void {
  pulseListeners.add(fn);
  return () => {
    pulseListeners.delete(fn);
  };
}

export function triggerResourcePulse(kind: FlyRewardKind): void {
  for (const fn of Array.from(pulseListeners)) {
    fn(kind);
  }
}
