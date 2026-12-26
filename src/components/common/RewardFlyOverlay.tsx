import { useEffect, useRef } from 'react';
import {
  getResourceAnchor,
  subscribeRewardFly,
  triggerResourcePulse,
  type FlyRewardKind,
  type RewardFlyPayload,
} from '@/utils/rewardFlyer';
import { playCoinFlyDing } from '@/utils/sfx';

const STAGE1_END_MS = 180;
const STAGE2_END_MS = 280;
const STAGE3_BASE_MS = 480; // 280 -> 760ms
const MAX_ACTIVE_PARTICLES = 64;
const TRAIL_MAX_POINTS = 7;
const DING_THROTTLE_MS = 48;
const DING_MAX_PER_WAVE = 10;
const DING_WAVE_RESET_MS = 460;

interface TrailPoint {
  x: number;
  y: number;
}

interface FlyParticle {
  kind: FlyRewardKind;
  bornAt: number;
  staggerMs: number;
  stage3DurMs: number;
  startX: number;
  startY: number;
  burstVx: number;
  burstVy: number;
  burstX: number;
  burstY: number;
  burstReady: boolean;
  ctrlX: number;
  ctrlY: number;
  targetX: number;
  targetY: number;
  arcSign: number;
  arcStrength: number;
  size: number;
  spin: number;
  spinSpeed: number;
  x: number;
  y: number;
  trail: TrailPoint[];
  arrived: boolean;
}

interface OriginRing {
  x: number;
  y: number;
  bornAt: number;
  durMs: number;
  maxRadius: number;
  color: string;
}

interface SparkMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  bornAt: number;
  durMs: number;
  radius: number;
  color: string;
}

const KIND_STYLE: Record<
  FlyRewardKind,
  { glow: string; trail: string; ring: string }
> = {
  copper: {
    glow: 'rgba(216, 156, 36, 0.34)',
    trail: 'rgba(232, 184, 75, 0.62)',
    ring: 'rgba(216, 156, 36, 0.72)',
  },
  jade: {
    glow: 'rgba(63, 184, 150, 0.36)',
    trail: 'rgba(104, 214, 182, 0.62)',
    ring: 'rgba(63, 184, 150, 0.76)',
  },
  ticket: {
    glow: 'rgba(198, 47, 36, 0.32)',
    trail: 'rgba(229, 102, 86, 0.58)',
    ring: 'rgba(212, 168, 83, 0.78)',
  },
  artifact: {
    glow: 'rgba(168, 85, 247, 0.38)',
    trail: 'rgba(196, 139, 252, 0.62)',
    ring: 'rgba(168, 85, 247, 0.76)',
  },
};

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getFallbackTarget(
  kind: FlyRewardKind,
  width: number,
  height: number,
): { x: number; y: number } {
  switch (kind) {
    case 'copper':
      return { x: width * 0.56, y: 26 };
    case 'jade':
      return { x: width * 0.71, y: 26 };
    case 'ticket':
      return { x: width * 0.85, y: 26 };
    case 'artifact':
      return { x: width * 0.7, y: Math.max(36, height - 30) };
  }
}

function resolveTarget(
  kind: FlyRewardKind,
  canvasRect: DOMRect,
  width: number,
  height: number,
): { x: number; y: number } {
  const anchor = getResourceAnchor(kind);
  if (anchor) {
    const r = anchor.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      return {
        x: r.left + r.width / 2 - canvasRect.left,
        y: r.top + r.height / 2 - canvasRect.top,
      };
    }
  }
  return getFallbackTarget(kind, width, height);
}

function drawCopperCoin(
  ctx: CanvasRenderingContext2D,
  size: number,
  spin: number,
): void {
  const flipX = Math.max(0.32, Math.abs(Math.cos(spin * 0.85)));
  const r = size * 0.56;

  ctx.save();
  ctx.scale(flipX, 1);

  const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r);
  grad.addColorStop(0, '#FFF1B8');
  grad.addColorStop(0.42, '#EAB949');
  grad.addColorStop(0.85, '#C98916');
  grad.addColorStop(1, '#8F5C0A');

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#6E450A';
  ctx.stroke();

  // 内缘细圈
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.74, 0, Math.PI * 2);
  ctx.lineWidth = 0.7;
  ctx.strokeStyle = 'rgba(255, 241, 184, 0.55)';
  ctx.stroke();

  // 方孔
  const hole = r * 0.52;
  ctx.fillStyle = '#3C2708';
  ctx.fillRect(-hole / 2, -hole / 2, hole, hole);
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = '#F6CF70';
  ctx.strokeRect(-hole / 2, -hole / 2, hole, hole);

  // 高光点
  ctx.beginPath();
  ctx.arc(-r * 0.32, -r * 0.34, r * 0.14, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 252, 232, 0.82)';
  ctx.fill();

  ctx.restore();
}

function drawJadePrism(
  ctx: CanvasRenderingContext2D,
  size: number,
  spin: number,
): void {
  const rx = size * 0.44;
  const ry = size * 0.62;

  ctx.save();
  ctx.rotate(Math.sin(spin * 0.7) * 0.38);

  // 外轮廓菱晶
  ctx.beginPath();
  ctx.moveTo(0, -ry);
  ctx.lineTo(rx, -ry * 0.16);
  ctx.lineTo(rx * 0.72, ry * 0.66);
  ctx.lineTo(0, ry);
  ctx.lineTo(-rx * 0.72, ry * 0.66);
  ctx.lineTo(-rx, -ry * 0.16);
  ctx.closePath();

  const body = ctx.createLinearGradient(-rx, -ry, rx, ry);
  body.addColorStop(0, '#9BF0D5');
  body.addColorStop(0.42, '#3FB896');
  body.addColorStop(1, '#1C634D');
  ctx.fillStyle = body;
  ctx.fill();

  ctx.lineWidth = 1.05;
  ctx.strokeStyle = '#124334';
  ctx.stroke();

  // 亮面切面
  ctx.beginPath();
  ctx.moveTo(0, -ry);
  ctx.lineTo(rx * 0.38, -ry * 0.1);
  ctx.lineTo(0, ry * 0.3);
  ctx.lineTo(-rx * 0.45, -ry * 0.16);
  ctx.closePath();
  ctx.fillStyle = 'rgba(220, 252, 240, 0.68)';
  ctx.fill();

  // 棱线
  ctx.beginPath();
  ctx.moveTo(0, -ry);
  ctx.lineTo(0, ry);
  ctx.moveTo(-rx, -ry * 0.16);
  ctx.lineTo(rx, -ry * 0.16);
  ctx.lineWidth = 0.65;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.46)';
  ctx.stroke();

  ctx.restore();
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawTalismanTicket(
  ctx: CanvasRenderingContext2D,
  size: number,
  spin: number,
): void {
  const w = size * 0.8;
  const h = size * 1.14;
  const rad = 2.4;

  ctx.save();
  ctx.rotate(Math.sin(spin) * 0.42);

  // 宣纸细边
  traceRoundedRect(ctx, -w / 2 - 1, -h / 2 - 1, w + 2, h + 2, rad + 0.8);
  ctx.fillStyle = '#FAF7F0';
  ctx.fill();
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = '#7D1B14';
  ctx.stroke();

  // 朱砂符身
  const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  grad.addColorStop(0, '#DE4537');
  grad.addColorStop(0.55, '#C62F24');
  grad.addColorStop(1, '#982017');
  traceRoundedRect(ctx, -w / 2, -h / 2, w, h, rad);
  ctx.fillStyle = grad;
  ctx.fill();

  // 金色符纹竖笔与折印
  ctx.strokeStyle = '#F3CE74';
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.34);
  ctx.lineTo(0, h * 0.34);
  ctx.moveTo(-w * 0.25, -h * 0.18);
  ctx.lineTo(w * 0.25, -h * 0.18);
  ctx.moveTo(-w * 0.2, h * 0.08);
  ctx.lineTo(w * 0.2, h * 0.08);
  ctx.stroke();

  // 顶部小金珠
  ctx.beginPath();
  ctx.arc(0, -h * 0.34, 1.35, 0, Math.PI * 2);
  ctx.fillStyle = '#FFF0B8';
  ctx.fill();

  ctx.restore();
}

function drawArtifactOrb(
  ctx: CanvasRenderingContext2D,
  size: number,
  spin: number,
): void {
  const r = size * 0.48;

  ctx.save();

  // 斜置鎏金魂环
  ctx.save();
  ctx.rotate(-0.45 + Math.sin(spin * 0.5) * 0.15);
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.38, r * 0.52, 0, 0, Math.PI * 2);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#F2CA66';
  ctx.stroke();
  ctx.restore();

  // 紫金宝珠
  const grad = ctx.createRadialGradient(-r * 0.28, -r * 0.32, r * 0.08, 0, 0, r);
  grad.addColorStop(0, '#F5EBFF');
  grad.addColorStop(0.38, '#C084FC');
  grad.addColorStop(0.75, '#A855F7');
  grad.addColorStop(1, '#581C87');
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.lineWidth = 0.9;
  ctx.strokeStyle = '#3B0764';
  ctx.stroke();

  // 芯光
  ctx.beginPath();
  ctx.arc(-r * 0.26, -r * 0.28, r * 0.2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fill();

  ctx.restore();
}

function drawParticleShape(
  ctx: CanvasRenderingContext2D,
  kind: FlyRewardKind,
  size: number,
  spin: number,
): void {
  switch (kind) {
    case 'copper':
      drawCopperCoin(ctx, size, spin);
      break;
    case 'jade':
      drawJadePrism(ctx, size, spin);
      break;
    case 'ticket':
      drawTalismanTicket(ctx, size, spin);
      break;
    case 'artifact':
      drawArtifactOrb(ctx, size, spin);
      break;
  }
}

export function RewardFlyOverlay() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const particles: FlyParticle[] = [];
    const rings: OriginRing[] = [];
    const sparks: SparkMote[] = [];

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId: number | null = null;
    let lastDingAt = 0;
    let dingCountInWave = 0;
    let disposed = false;

    const syncCanvasSize = () => {
      const rect = canvas.getBoundingClientRect();
      const nextW = Math.max(1, Math.round(rect.width));
      const nextH = Math.max(1, Math.round(rect.height));
      const nextDpr = Math.min(2, window.devicePixelRatio || 1);
      if (nextW !== width || nextH !== height || nextDpr !== dpr) {
        width = nextW;
        height = nextH;
        dpr = nextDpr;
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      return rect;
    };

    const spawnArrivalFx = (
      x: number,
      y: number,
      kind: FlyRewardKind,
      now: number,
    ) => {
      const style = KIND_STYLE[kind];
      rings.push({
        x,
        y,
        bornAt: now,
        durMs: 210,
        maxRadius: 20,
        color: style.ring,
      });
      for (let i = 0; i < 3; i++) {
        const ang = (Math.PI * 2 * i) / 3 + Math.random() * 0.8;
        const spd = 48 + Math.random() * 52;
        sparks.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          bornAt: now,
          durMs: 210 + Math.random() * 90,
          radius: 1.5 + Math.random() * 1.4,
          color: kind === 'jade' ? '#8BE8CC' : kind === 'artifact' ? '#DFC2FF' : '#FBE08C',
        });
      }
    };

    const stopLoopIfIdle = () => {
      if (particles.length === 0 && rings.length === 0 && sparks.length === 0) {
        ctx.clearRect(0, 0, width, height);
        rafId = null;
        return true;
      }
      return false;
    };

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      ctx.clearRect(0, 0, width, height);
      const canvasRect = canvas.getBoundingClientRect();

      // 1. 发射与吸收光环
      for (let i = rings.length - 1; i >= 0; i--) {
        const ring = rings[i];
        const t = (now - ring.bornAt) / ring.durMs;
        if (t >= 1) {
          rings.splice(i, 1);
          continue;
        }
        const eased = 1 - Math.pow(1 - t, 3);
        const radius = 5 + eased * ring.maxRadius;
        ctx.save();
        ctx.globalAlpha = (1 - t) * 0.7;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = Math.max(0.8, 2.6 * (1 - t));
        ctx.stroke();
        ctx.restore();
      }

      // 2. 飞入粒子三段物理轨迹
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        const elapsed = now - p.bornAt;
        const style = KIND_STYLE[p.kind];
        let scale = 1;
        let alpha = 1;

        if (elapsed <= STAGE1_END_MS) {
          // 阶段 1：喷泉炸开（0–180ms）
          const safeElapsed = Math.max(0, elapsed);
          const s1 = safeElapsed / 1000;
          const drag = 1 - 0.35 * (safeElapsed / STAGE1_END_MS);
          p.x = p.startX + p.burstVx * s1 * drag;
          p.y = p.startY + p.burstVy * s1 * drag + 160 * s1 * s1;
          const popT = Math.min(1, safeElapsed / 95);
          scale = 0.45 + 0.63 * (1 - Math.pow(1 - popT, 3));
        } else if (elapsed <= STAGE2_END_MS + p.staggerMs) {
          // 阶段 2：悬停蓄势（180–280ms + 微错峰）
          if (!p.burstReady) {
            const s1 = STAGE1_END_MS / 1000;
            p.burstX = p.startX + p.burstVx * s1 * 0.65;
            p.burstY = p.startY + p.burstVy * s1 * 0.65 + 160 * s1 * s1;
            const liveTarget = resolveTarget(p.kind, canvasRect, width, height);
            p.targetX = liveTarget.x;
            p.targetY = liveTarget.y;

            const dx = p.targetX - p.burstX;
            const dy = p.targetY - p.burstY;
            const dist = Math.hypot(dx, dy) || 1;
            const nx = -dy / dist;
            const ny = dx / dist;
            const arcOffset = Math.min(145, Math.max(46, dist * 0.24)) * p.arcStrength;
            p.ctrlX = p.burstX + dx * 0.36 + nx * arcOffset * p.arcSign;
            p.ctrlY = p.burstY + dy * 0.36 + ny * arcOffset * p.arcSign;
            p.burstReady = true;
          }
          const hoverTotal = Math.max(1, STAGE2_END_MS + p.staggerMs - STAGE1_END_MS);
          const ht = Math.min(1, (elapsed - STAGE1_END_MS) / hoverTotal);
          p.x = p.burstX;
          p.y = p.burstY - Math.sin(ht * Math.PI) * 5;
          scale = 1.08 + Math.sin(ht * Math.PI) * 0.1;
        } else {
          // 阶段 3：二次贝塞尔吸星加速飞入顶栏
          const s3Elapsed = elapsed - (STAGE2_END_MS + p.staggerMs);
          const tRaw = s3Elapsed / p.stage3DurMs;
          if (tRaw >= 1) {
            p.arrived = true;
            const finalTarget = resolveTarget(p.kind, canvasRect, width, height);
            triggerResourcePulse(p.kind);
            spawnArrivalFx(finalTarget.x, finalTarget.y, p.kind, now);

            if (
              now - lastDingAt >= DING_THROTTLE_MS &&
              dingCountInWave < DING_MAX_PER_WAVE
            ) {
              playCoinFlyDing(dingCountInWave);
              dingCountInWave += 1;
              lastDingAt = now;
            }
            particles.splice(i, 1);
            continue;
          }

          // 动态微调终点，避免窗口滚动/变动产生偏移
          const liveTarget = resolveTarget(p.kind, canvasRect, width, height);
          p.targetX = liveTarget.x;
          p.targetY = liveTarget.y;

          // 加速缓动
          const u = tRaw * tRaw * (0.42 + 0.58 * tRaw);
          const inv = 1 - u;
          p.x =
            inv * inv * p.burstX +
            2 * inv * u * p.ctrlX +
            u * u * p.targetX;
          p.y =
            inv * inv * p.burstY +
            2 * inv * u * p.ctrlY +
            u * u * p.targetY;
          scale = 1.12 - 0.34 * u;
          alpha = tRaw > 0.88 ? Math.max(0.25, 1 - (tRaw - 0.88) / 0.14) : 1;
        }

        // 记录尾迹
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > TRAIL_MAX_POINTS) {
          p.trail.shift();
        }

        // 绘制柔和尾光
        if (p.trail.length >= 2) {
          ctx.save();
          ctx.lineCap = 'round';
          for (let j = 1; j < p.trail.length; j++) {
            const frac = j / p.trail.length;
            ctx.beginPath();
            ctx.moveTo(p.trail[j - 1].x, p.trail[j - 1].y);
            ctx.lineTo(p.trail[j].x, p.trail[j].y);
            ctx.strokeStyle = style.trail;
            ctx.globalAlpha = frac * 0.52 * alpha;
            ctx.lineWidth = Math.max(1, frac * p.size * 0.44 * scale);
            ctx.stroke();
          }
          ctx.restore();
        }

        // 柔和底光 + 国风颗粒主体
        p.spin += p.spinSpeed * 0.016;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(scale, scale);
        ctx.globalAlpha = alpha;

        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.82, 0, Math.PI * 2);
        ctx.fillStyle = style.glow;
        ctx.fill();

        drawParticleShape(ctx, p.kind, p.size, p.spin);
        ctx.restore();
      }

      // 3. 吸收碎星
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        const age = (now - s.bornAt) / s.durMs;
        if (age >= 1) {
          sparks.splice(i, 1);
          continue;
        }
        const dt = (now - s.bornAt) / 1000;
        const sx = s.x + s.vx * dt * (1 - 0.35 * age);
        const sy = s.y + s.vy * dt * (1 - 0.35 * age);
        ctx.save();
        ctx.globalAlpha = 1 - age;
        ctx.beginPath();
        ctx.arc(sx, sy, s.radius * (1 - age * 0.5), 0, Math.PI * 2);
        ctx.fillStyle = s.color;
        ctx.fill();
        ctx.restore();
      }

      if (!stopLoopIfIdle()) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const ensureLoop = () => {
      if (rafId !== null || disposed) return;
      rafId = window.requestAnimationFrame(tick);
    };

    const handleEmit = (payload: RewardFlyPayload) => {
      if (disposed) return;

      // 尊重系统减弱动效：跳过飞行粒子，仅触发顶栏微脉冲 + 单声轻音
      if (prefersReducedMotion()) {
        const seen = new Set<FlyRewardKind>();
        for (const item of payload.items) {
          if (!seen.has(item.kind)) {
            seen.add(item.kind);
            triggerResourcePulse(item.kind);
          }
        }
        playCoinFlyDing(2);
        return;
      }

      const rect = syncCanvasSize();
      const now = performance.now();
      if (now - lastDingAt > DING_WAVE_RESET_MS && particles.length === 0) {
        dingCountInWave = 0;
      }

      const originX =
        typeof payload.originX === 'number' && Number.isFinite(payload.originX)
          ? Math.max(18, Math.min(width - 18, payload.originX - rect.left))
          : width * 0.5;
      const originY =
        typeof payload.originY === 'number' && Number.isFinite(payload.originY)
          ? Math.max(28, Math.min(height - 28, payload.originY - rect.top))
          : height * 0.62;

      rings.push({
        x: originX,
        y: originY,
        bornAt: now,
        durMs: 240,
        maxRadius: 34,
        color: 'rgba(216, 156, 36, 0.72)',
      });

      const queueKinds: FlyRewardKind[] = [];
      for (const item of payload.items) {
        for (let k = 0; k < item.count; k++) {
          queueKinds.push(item.kind);
        }
      }

      // 交错洗牌避免全部同类挤在同一帧到达
      for (let i = queueKinds.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = queueKinds[i];
        queueKinds[i] = queueKinds[j];
        queueKinds[j] = tmp;
      }

      // 全局活粒子上限保护
      const room = Math.max(0, MAX_ACTIVE_PARTICLES - particles.length);
      const spawnList = queueKinds.slice(0, room);

      spawnList.forEach((kind, idx) => {
        const frac = spawnList.length > 1 ? idx / (spawnList.length - 1) : 0.5;
        // 喷泉上扇 + 少量侧翼散射，富有层次感
        const angle = -Math.PI / 2 + (frac - 0.5) * 2.45 + (Math.random() - 0.5) * 0.45;
        const speed = 260 + Math.random() * 240;
        const target = resolveTarget(kind, rect, width, height);
        const arcSign = idx % 2 === 0 ? 1 : -1;

        particles.push({
          kind,
          bornAt: now,
          staggerMs: (idx % 12) * 14 + Math.random() * 24,
          stage3DurMs: STAGE3_BASE_MS - 35 + Math.random() * 95,
          startX: originX + (Math.random() - 0.5) * 14,
          startY: originY + (Math.random() - 0.5) * 10,
          burstVx: Math.cos(angle) * speed,
          burstVy: Math.sin(angle) * speed - 40,
          burstX: originX,
          burstY: originY,
          burstReady: false,
          ctrlX: originX,
          ctrlY: originY,
          targetX: target.x,
          targetY: target.y,
          arcSign,
          arcStrength: 0.72 + Math.random() * 0.55,
          size: kind === 'ticket' ? 14.5 : kind === 'artifact' ? 14 : 15 + Math.random() * 2.5,
          spin: Math.random() * Math.PI * 2,
          spinSpeed: (idx % 2 === 0 ? 1 : -1) * (5.2 + Math.random() * 4.5),
          x: originX,
          y: originY,
          trail: [],
          arrived: false,
        });
      });

      ensureLoop();
    };

    syncCanvasSize();
    const unsub = subscribeRewardFly(handleEmit);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        syncCanvasSize();
      });
      ro.observe(canvas);
    }

    return () => {
      disposed = true;
      unsub();
      if (ro) ro.disconnect();
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[70] h-full w-full"
    />
  );
}
