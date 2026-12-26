import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { STAR_META } from '@/data/factions';
import type { StarTier } from '@/types/game';

export interface ZhulongLiveCard25DProps {
  mode?: 'compact' | 'showcase';
  nightMode?: boolean;
  ultTriggerCount?: number;
  tiltOverride?: { x: number; y: number } | null;
  owned?: boolean;
  level?: number;
  starTier?: StarTier;
  className?: string;
  onClick?: () => void;
  onUltStateChange?: (active: boolean) => void;
}

const ASSET_URLS = {
  bg: './assets/live25d/zhulong/bg.webp',
  wheel: './assets/live25d/zhulong/wheel.webp',
  dragon: './assets/live25d/zhulong/dragon.webp',
  charOpen: './assets/live25d/zhulong/character-open.webp',
  charClosed: './assets/live25d/zhulong/character-closed.webp',
} as const;

const WHEEL_CX = 0.4985;
const WHEEL_CY = 0.289;
const WHEEL_W = 0.37931;
const WHEEL_H = 0.25281;
const ULT_DURATION = 2.4;

const VERTEX_SHADER = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision highp float;

varying vec2 vUv;

uniform sampler2D uBg;
uniform sampler2D uWheel;
uniform sampler2D uDragon;
uniform sampler2D uCharOpen;
uniform sampler2D uCharClosed;

uniform float uTime;
uniform float uAspect;
uniform vec2 uTilt;
uniform float uNight;
uniform float uWheelAngle;
uniform float uBlink;
uniform float uUltPhase; // -1 = inactive, 0..1 = active (2.4s)
uniform float uReducedMotion;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec2 toCoverUv(vec2 screenUv, float canvasAspect) {
  float texAspect = 0.66667;
  vec2 uv = vec2(screenUv.x, 1.0 - screenUv.y);
  if (canvasAspect > texAspect) {
    float scaleY = texAspect / canvasAspect;
    uv.y = (uv.y - 0.38) * scaleY + 0.38;
  } else {
    float scaleX = canvasAspect / texAspect;
    uv.x = (uv.x - 0.5) * scaleX + 0.5;
  }
  return uv;
}

vec4 sampleClamped(sampler2D tex, vec2 uv) {
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    return vec4(0.0);
  }
  return texture2D(tex, uv);
}

vec2 rotate2d(vec2 p, float a) {
  float s = sin(a);
  float c = cos(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

// 程序化夹层空间粒子（赤龙前、神君后）
vec4 evalMidParticles(vec2 uv, float t, vec2 tilt, float nightMix) {
  vec3 acc = vec3(0.0);
  float alpha = 0.0;
  vec2 puv = uv - tilt * vec2(0.036, 0.024);
  for (int i = 0; i < 18; i++) {
    float fi = float(i);
    float seedX = hash21(vec2(fi, 1.7));
    float seedY = hash21(vec2(fi, 3.3));
    float speed = 0.045 + 0.055 * hash21(vec2(fi, 5.1));
    float py = fract(seedY - t * speed);
    float sway = sin(t * (0.9 + seedX) + fi * 2.3) * 0.032;
    float px = seedX * 0.88 + 0.06 + sway;
    vec2 diff = (puv - vec2(px, py)) * vec2(0.667, 1.0);
    float d = length(diff);
    float size = 0.0055 + 0.006 * hash21(vec2(fi, 7.9));
    float glow = smoothstep(size * 2.8, 0.0, d);
    float fade = smoothstep(0.0, 0.14, py) * smoothstep(1.0, 0.68, py);
    float twinkle = 0.62 + 0.38 * sin(t * 3.1 + fi * 4.7);
    vec3 dayCol = mix(vec3(1.0, 0.72, 0.30), vec3(0.96, 0.38, 0.22), seedX);
    vec3 nightCol = mix(vec3(0.55, 0.88, 0.96), vec3(0.95, 0.92, 0.78), seedX);
    vec3 col = mix(dayCol, nightCol, nightMix);
    float w = glow * fade * twinkle * (0.55 + 0.3 * nightMix);
    acc += col * w;
    alpha = max(alpha, w * 0.85);
  }
  return vec4(acc, min(1.0, alpha));
}

void main() {
  vec2 baseUv = toCoverUv(vUv, uAspect);
  float motion = 1.0 - uReducedMotion;

  // 大招「昼夜轮转」阶段曲线（0..2.4s）
  float ultFreeze = 0.0;
  float ultDark = 0.0;
  float ultBurst = 0.0;
  float ultSlash = 0.0;
  float ultZoom = 1.0;
  float extraWheelSpin = 0.0;
  if (uUltPhase >= 0.0 && uUltPhase <= 1.0) {
    float p = uUltPhase;
    ultFreeze = smoothstep(0.0, 0.16, p) * (1.0 - smoothstep(0.38, 0.48, p));
    ultDark = smoothstep(0.05, 0.34, p) * (1.0 - smoothstep(0.42, 0.56, p));
    ultBurst = smoothstep(0.42, 0.50, p) * (1.0 - smoothstep(0.60, 0.98, p));
    ultSlash = smoothstep(0.43, 0.48, p) * (1.0 - smoothstep(0.58, 0.86, p));
    ultZoom = 1.0 + 0.048 * sin(min(1.0, p / 0.52) * 3.14159) * (1.0 - smoothstep(0.48, 0.98, p));
    extraWheelSpin = smoothstep(0.0, 0.55, p) * 6.28318;
  }

  float effectiveNight = clamp(mix(uNight, 1.0, ultFreeze), 0.0, 1.0);
  float effectiveClose = clamp(max(uBlink, mix(effectiveNight, 1.0, ultFreeze)), 0.0, 1.0);

  vec2 centered = (baseUv - vec2(0.5, 0.42)) / ultZoom + vec2(0.5, 0.42);
  vec2 bgTilt = uTilt * vec2(-0.022, -0.015);
  vec2 wheelTilt = uTilt * vec2(-0.008, -0.006);
  vec2 dragonTilt = uTilt * vec2(0.024, 0.017);
  vec2 charTilt = uTilt * vec2(0.046, 0.030);

  // L0: 墨云背景
  vec2 bgUv = (centered - 0.5) / 1.09 + 0.5 + bgTilt;
  bgUv += vec2(sin(uTime * 0.22) * 0.004, cos(uTime * 0.17) * 0.003) * motion;
  vec3 bgCol = texture2D(uBg, clamp(bgUv, 0.002, 0.998)).rgb;

  // 昼夜色温变换（保持底部宣纸温润感）
  float cloudMask = smoothstep(0.84, 0.46, baseUv.y);
  vec3 dayTint = mix(vec3(1.0), vec3(1.03, 0.99, 0.94), cloudMask * 0.55);
  vec3 nightTint = mix(vec3(0.62, 0.66, 0.74), vec3(0.28, 0.36, 0.54), cloudMask);
  bgCol *= mix(dayTint, nightTint, effectiveNight);

  // 夜空微星闪烁（仅在云海深色区域显现）
  if (effectiveNight > 0.02) {
    vec2 starGrid = floor(bgUv * vec2(38.0, 56.0));
    vec2 starF = fract(bgUv * vec2(38.0, 56.0)) - 0.5;
    float sRnd = hash21(starGrid);
    if (sRnd > 0.945) {
      float sDot = smoothstep(0.18, 0.02, length(starF));
      float sTwinkle = 0.5 + 0.5 * sin(uTime * 2.6 + sRnd * 50.0);
      bgCol += vec3(0.75, 0.88, 1.0) * sDot * sTwinkle * cloudMask * effectiveNight * 0.75;
    }
  }

  vec3 color = bgCol;

  // L1 后方日轮/月轮呼吸光晕
  vec2 wheelCenter = vec2(0.4985, 0.289);
  vec2 wcUv = centered - wheelTilt - wheelCenter;
  vec2 wcAspect = wcUv * vec2(0.66667, 1.0);
  float wcDist = length(wcAspect);
  float auraPulse = 0.85 + 0.15 * sin(uTime * 1.45) * motion;
  float halo = smoothstep(0.27, 0.06, wcDist) * auraPulse;
  vec3 dayHalo = vec3(0.98, 0.72, 0.32) * 0.38;
  vec3 nightHalo = vec3(0.42, 0.72, 0.96) * 0.44;
  color += mix(dayHalo, nightHalo, effectiveNight) * halo;

  // L1: 日月星纹轮盘独立自转 + 昼夜180°翻转
  vec2 wheelLocal = vec2(wcUv.x / 0.37931, wcUv.y / 0.25281);
  wheelLocal = rotate2d(wheelLocal, uWheelAngle + extraWheelSpin);
  vec4 wheelTex = sampleClamped(uWheel, wheelLocal + 0.5);
  // 轮盘暖金/冷银色温
  wheelTex.rgb *= mix(vec3(1.03, 1.0, 0.95), vec3(0.84, 0.92, 1.06), effectiveNight);
  float wheelSheen = smoothstep(0.32, 0.0, abs((wheelLocal.x + wheelLocal.y * 0.6) - (uTilt.x * 0.45 + 0.08 * sin(uTime * 0.7))));
  wheelTex.rgb += mix(vec3(1.0, 0.86, 0.52), vec3(0.68, 0.88, 1.0), effectiveNight) * wheelSheen * 0.22 * wheelTex.a;
  color = mix(color, wheelTex.rgb, wheelTex.a);

  // L2: 完整盘绕赤龙（S型游动呼吸 + 赤鳞金属流光）
  vec2 dUv = centered - dragonTilt;
  float dHeadProtect = smoothstep(0.18, 0.34, length((dUv - vec2(0.23, 0.23)) * vec2(0.8, 1.0)));
  float dWave = sin(dUv.y * 8.5 - uTime * 1.4) * 0.0048 * motion * dHeadProtect;
  float dBreathe = cos(dUv.x * 6.0 + uTime * 1.05) * 0.0032 * motion * dHeadProtect;
  vec4 dragonTex = sampleClamped(uDragon, dUv + vec2(dWave, dBreathe));
  // 赤鳞高饱和区域定向金属扫光
  float redMask = smoothstep(0.12, 0.32, dragonTex.r - max(dragonTex.g, dragonTex.b));
  float dSweepPos = (dUv.x * 0.75 + dUv.y * 0.45) - (0.52 + uTilt.x * 0.38);
  float dSweep = smoothstep(0.24, 0.0, abs(dSweepPos));
  dragonTex.rgb += vec3(1.0, 0.74, 0.42) * dSweep * redMask * 0.24 * (1.0 - effectiveNight * 0.45);
  dragonTex.rgb *= mix(vec3(1.0), vec3(0.76, 0.78, 0.88), effectiveNight * 0.65);
  color = mix(color, dragonTex.rgb, dragonTex.a);

  // L3: 夹层空间粒子（赤龙前、神君后）
  vec4 midParticles = evalMidParticles(centered, uTime * motion + 1.0, uTilt, effectiveNight);
  color += midParticles.rgb * (0.85 + 0.55 * ultBurst);

  // L4 后方柔和墨影（投射在赤龙与轮盘上）
  vec2 shadowUv = centered - (charTilt + vec2(-0.011, 0.014));
  float shadowA = sampleClamped(uCharOpen, shadowUv).a;
  color = mix(color, color * vec3(0.42, 0.40, 0.46), shadowA * (0.34 + 0.14 * effectiveNight));

  // L4: 神君主体（呼吸起伏 + 披帛广袖微摆 + 稳定面部双手 + 睁/闭眼融合）
  vec2 cUv = centered - charTilt;
  // 轻缓呼吸（以腰腹下方为锚点）
  float breathScale = 1.0 + sin(uTime * 1.55) * 0.0045 * motion;
  cUv = (cUv - vec2(0.505, 0.72)) / vec2(1.0, breathScale) + vec2(0.505, 0.72);
  // 保护面部与结印双手（x∈[0.39,0.61], y∈[0.24,0.55]），外侧披帛广袖轻风摆动
  float faceMask = (1.0 - smoothstep(0.085, 0.145, abs(cUv.x - 0.505))) *
                   (1.0 - smoothstep(0.14, 0.21, abs(cUv.y - 0.395)));
  float swayWeight = (1.0 - faceMask) * smoothstep(0.28, 0.58, abs(cUv.x - 0.505) * 2.1 + smoothstep(0.55, 0.78, cUv.y) * 0.65);
  float ribbonWave = sin(cUv.y * 14.0 - uTime * 2.1 + cUv.x * 5.0) * 0.0052 * swayWeight * motion;
  cUv.x += ribbonWave;

  vec4 openTex = sampleClamped(uCharOpen, cUv);
  vec4 closedTex = sampleClamped(uCharClosed, cUv);
  vec4 charTex = mix(openTex, closedTex, effectiveClose);

  // 星宿金线随倾斜反光（深蓝袍子上的暖金线条）
  float isRobe = smoothstep(0.42, 0.66, cUv.y);
  float goldLine = smoothstep(0.14, 0.32, (charTex.r + charTex.g) * 0.5 - charTex.b * 0.85) * isRobe;
  float cSweep = smoothstep(0.22, 0.0, abs((cUv.x * 0.8 + cUv.y * 0.35) - (0.55 + uTilt.x * 0.42)));
  charTex.rgb += vec3(1.0, 0.84, 0.48) * goldLine * (0.18 + 0.38 * cSweep);

  // 额间朱砂烛印呼吸自发光
  float markDist = length((cUv - vec2(0.505, 0.332)) * vec2(0.667, 1.0));
  float markGlow = smoothstep(0.026, 0.0, markDist) * (0.55 + 0.45 * sin(uTime * 2.8) * motion);
  charTex.rgb += mix(vec3(1.0, 0.36, 0.20), vec3(0.55, 0.90, 1.0), effectiveNight) * markGlow * (0.45 + 0.75 * ultBurst) * charTex.a;

  // 昼夜主体受光统一
  charTex.rgb *= mix(vec3(1.01, 1.0, 0.98), vec3(0.82, 0.88, 0.99), effectiveNight * 0.78);
  color = mix(color, charTex.rgb, charTex.a);

  // L5: 底部前景极淡宣纸流雾（柔化下摆边界）
  float mist = smoothstep(0.70, 0.96, baseUv.y);
  float mistWave = 0.04 * sin(baseUv.x * 5.0 + uTime * 0.55) * motion;
  vec3 mistCol = mix(vec3(0.96, 0.945, 0.91), vec3(0.11, 0.14, 0.22), effectiveNight);
  color = mix(color, mistCol, clamp((mist - 0.1 + mistWave) * 0.72, 0.0, 0.82));

  // L5: 大招「昼夜轮转」暗场冻结 + 朱金/极光斜裂屏爆发
  if (ultDark > 0.001) {
    float vignette = smoothstep(0.18, 0.78, length((baseUv - wheelCenter) * vec2(0.72, 1.0)));
    color = mix(color, color * vec3(0.24, 0.30, 0.48), ultDark * (0.55 + 0.4 * vignette));
  }
  if (ultBurst > 0.001) {
    float ringDist = abs(wcDist - (0.04 + (uUltPhase - 0.42) * 1.15));
    float shockRing = smoothstep(0.055, 0.0, ringDist);
    color += mix(vec3(1.0, 0.82, 0.44), vec3(0.46, 0.86, 1.0), 0.35) * shockRing * ultBurst * 0.85;
    color += vec3(1.0, 0.90, 0.68) * smoothstep(0.32, 0.0, wcDist) * ultBurst * 0.42;
  }
  if (ultSlash > 0.001) {
    float slashCoord = (baseUv.x - 0.5) * 1.15 + (baseUv.y - 0.42) * 0.75;
    float slashCore = smoothstep(0.035, 0.0, abs(slashCoord - (uUltPhase - 0.52) * 2.2));
    vec3 slashCol = mix(vec3(1.0, 0.85, 0.50), vec3(0.95, 0.36, 0.26), smoothstep(-0.3, 0.3, baseUv.x - 0.5));
    color += slashCol * slashCore * ultSlash * 0.95;
  }

  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.warn('[ZhulongLiveCard25D] shader compile error:', gl.getShaderInfoLog(sh));
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

function createTexture(gl: WebGLRenderingContext, img: HTMLImageElement): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  return tex;
}

export function ZhulongLiveCard25D({
  mode = 'compact',
  nightMode = false,
  ultTriggerCount = 0,
  tiltOverride = null,
  owned = true,
  level,
  starTier = 0,
  className = '',
  onClick,
  onUltStateChange,
}: ZhulongLiveCard25DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [fallback2d, setFallback2d] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [shaking, setShaking] = useState(false);

  const propsRef = useRef({
    nightMode,
    tiltOverride,
    reducedMotion,
    onUltStateChange,
  });
  propsRef.current = { nightMode, tiltOverride, reducedMotion, onUltStateChange };

  const pointerRef = useRef({ active: false, x: 0, y: 0 });
  const ultStartRef = useRef<number | null>(null);
  const prevUltCountRef = useRef(ultTriggerCount);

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
    if (ultTriggerCount > prevUltCountRef.current) {
      prevUltCountRef.current = ultTriggerCount;
      ultStartRef.current = performance.now();
      propsRef.current.onUltStateChange?.(true);
      const tShake = window.setTimeout(() => setShaking(true), 1020);
      const tStopShake = window.setTimeout(() => setShaking(false), 1480);
      return () => {
        window.clearTimeout(tShake);
        window.clearTimeout(tStopShake);
      };
    }
    prevUltCountRef.current = ultTriggerCount;
  }, [ultTriggerCount]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    let rafId = 0;

    // 尝试初始化 WebGL1，若不支持则平滑降级至 Canvas2D
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
    });

    if (!gl) {
      setFallback2d(true);
      let images: Record<keyof typeof ASSET_URLS, HTMLImageElement> | null = null;
      Promise.all([
        loadImage(ASSET_URLS.bg),
        loadImage(ASSET_URLS.wheel),
        loadImage(ASSET_URLS.dragon),
        loadImage(ASSET_URLS.charOpen),
        loadImage(ASSET_URLS.charClosed),
      ])
        .then(([bg, wheel, dragon, charOpen, charClosed]) => {
          if (disposed) return;
          images = { bg, wheel, dragon, charOpen, charClosed };
          setReady(true);
          const ctx = canvas.getContext('2d');
          if (!ctx) return;

          const startMs = performance.now();
          const draw2d = (now: number) => {
            if (disposed || !images) return;
            const rect = canvas.getBoundingClientRect();
            const dpr = Math.min(2, window.devicePixelRatio || 1);
            const cw = Math.max(1, Math.round(rect.width * dpr));
            const ch = Math.max(1, Math.round(rect.height * dpr));
            if (canvas.width !== cw || canvas.height !== ch) {
              canvas.width = cw;
              canvas.height = ch;
            }
            const t = (now - startMs) * 0.001;
            const ext = propsRef.current.tiltOverride;
            const tx = pointerRef.current.active
              ? pointerRef.current.x
              : ext
                ? ext.x
                : Math.sin(t * 0.55) * 0.25;
            const ty = pointerRef.current.active
              ? pointerRef.current.y
              : ext
                ? ext.y
                : Math.cos(t * 0.42) * 0.18;

            ctx.clearRect(0, 0, cw, ch);
            ctx.drawImage(images.bg, -tx * cw * 0.02, -ty * ch * 0.015, cw * 1.04, ch * 1.03);
            ctx.save();
            ctx.translate(cw * (WHEEL_CX - tx * 0.008), ch * (WHEEL_CY - ty * 0.006));
            ctx.rotate(t * 0.08 + (propsRef.current.nightMode ? Math.PI : 0));
            const ww = cw * WHEEL_W;
            const wh = ch * WHEEL_H;
            ctx.drawImage(images.wheel, -ww / 2, -wh / 2, ww, wh);
            ctx.restore();
            ctx.drawImage(images.dragon, tx * cw * 0.022, ty * ch * 0.016, cw, ch);
            const chImg = propsRef.current.nightMode ? images.charClosed : images.charOpen;
            ctx.drawImage(chImg, tx * cw * 0.042, ty * ch * 0.026, cw, ch);
            rafId = window.requestAnimationFrame(draw2d);
          };
          rafId = window.requestAnimationFrame(draw2d);
        })
        .catch(() => {
          // Ignore load errors on unmount
        });

      return () => {
        disposed = true;
        if (rafId) window.cancelAnimationFrame(rafId);
      };
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) {
      setFallback2d(true);
      return;
    }
    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn('[ZhulongLiveCard25D] link error:', gl.getProgramInfoLog(program));
      setFallback2d(true);
      return;
    }
    gl.useProgram(program);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const aPos = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uniforms = {
      uBg: gl.getUniformLocation(program, 'uBg'),
      uWheel: gl.getUniformLocation(program, 'uWheel'),
      uDragon: gl.getUniformLocation(program, 'uDragon'),
      uCharOpen: gl.getUniformLocation(program, 'uCharOpen'),
      uCharClosed: gl.getUniformLocation(program, 'uCharClosed'),
      uTime: gl.getUniformLocation(program, 'uTime'),
      uAspect: gl.getUniformLocation(program, 'uAspect'),
      uTilt: gl.getUniformLocation(program, 'uTilt'),
      uNight: gl.getUniformLocation(program, 'uNight'),
      uWheelAngle: gl.getUniformLocation(program, 'uWheelAngle'),
      uBlink: gl.getUniformLocation(program, 'uBlink'),
      uUltPhase: gl.getUniformLocation(program, 'uUltPhase'),
      uReducedMotion: gl.getUniformLocation(program, 'uReducedMotion'),
    };

    const textures: (WebGLTexture | null)[] = [];

    Promise.all([
      loadImage(ASSET_URLS.bg),
      loadImage(ASSET_URLS.wheel),
      loadImage(ASSET_URLS.dragon),
      loadImage(ASSET_URLS.charOpen),
      loadImage(ASSET_URLS.charClosed),
    ])
      .then((imgs) => {
        if (disposed) return;
        const unitLocations = [
          uniforms.uBg,
          uniforms.uWheel,
          uniforms.uDragon,
          uniforms.uCharOpen,
          uniforms.uCharClosed,
        ];
        imgs.forEach((img, idx) => {
          gl.activeTexture(gl.TEXTURE0 + idx);
          const tex = createTexture(gl, img);
          textures.push(tex);
          gl.uniform1i(unitLocations[idx], idx);
        });
        setReady(true);

        const startMs = performance.now();
        let lastMs = startMs;
        let smoothX = 0;
        let smoothY = 0;
        let smoothNight = propsRef.current.nightMode ? 1 : 0;
        let wheelAngle = propsRef.current.nightMode ? Math.PI : 0;
        let smoothFlip = propsRef.current.nightMode ? Math.PI : 0;

        const render = (now: number) => {
          if (disposed) return;
          const dt = Math.min(0.05, Math.max(0.001, (now - lastMs) * 0.001));
          lastMs = now;
          const elapsed = (now - startMs) * 0.001;

          const rect = canvas.getBoundingClientRect();
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          const cw = Math.max(1, Math.round(rect.width * dpr));
          const ch = Math.max(1, Math.round(rect.height * dpr));
          if (canvas.width !== cw || canvas.height !== ch) {
            canvas.width = cw;
            canvas.height = ch;
          }
          gl.viewport(0, 0, cw, ch);

          const { nightMode: targetNightBool, tiltOverride: extTilt, reducedMotion: rm } =
            propsRef.current;

          // 目标倾斜（触控拖拽 > 外部陀螺仪 > 无人触碰轻缓 8 字微漂）
          let targetX = 0;
          let targetY = 0;
          if (!rm) {
            if (pointerRef.current.active) {
              targetX = pointerRef.current.x;
              targetY = pointerRef.current.y;
            } else if (extTilt) {
              targetX = extTilt.x;
              targetY = extTilt.y;
            } else {
              targetX = Math.sin(elapsed * 0.58) * 0.28;
              targetY = Math.sin(elapsed * 1.16) * 0.14;
            }
          }

          const lerpTilt = Math.min(1, dt * (pointerRef.current.active ? 14 : 5.5));
          smoothX += (targetX - smoothX) * lerpTilt;
          smoothY += (targetY - smoothY) * lerpTilt;

          const targetNight = targetNightBool ? 1 : 0;
          smoothNight += (targetNight - smoothNight) * Math.min(1, dt * 4.5);

          const targetFlip = targetNightBool ? Math.PI : 0;
          smoothFlip += (targetFlip - smoothFlip) * Math.min(1, dt * 4.2);
          if (!rm) {
            wheelAngle += dt * 0.095;
          }

          // 昼态每 4.6 秒自然眨眼一次（0.22s）
          let blinkAmt = 0;
          if (!rm && smoothNight < 0.85) {
            const cycle = elapsed % 4.6;
            if (cycle > 4.38) {
              const bt = (cycle - 4.38) / 0.22;
              blinkAmt = Math.sin(bt * Math.PI);
            }
          }

          // 大招时间轴
          let ultPhase = -1;
          if (ultStartRef.current !== null) {
            const p = (now - ultStartRef.current) / (ULT_DURATION * 1000);
            if (p >= 1) {
              ultStartRef.current = null;
              ultPhase = -1;
              propsRef.current.onUltStateChange?.(false);
            } else {
              ultPhase = Math.max(0, p);
            }
          }

          gl.uniform1f(uniforms.uTime, elapsed);
          gl.uniform1f(uniforms.uAspect, cw / ch);
          gl.uniform2f(uniforms.uTilt, smoothX, smoothY);
          gl.uniform1f(uniforms.uNight, smoothNight);
          gl.uniform1f(uniforms.uWheelAngle, wheelAngle + smoothFlip);
          gl.uniform1f(uniforms.uBlink, blinkAmt);
          gl.uniform1f(uniforms.uUltPhase, ultPhase);
          gl.uniform1f(uniforms.uReducedMotion, rm ? 1 : 0);

          gl.drawArrays(gl.TRIANGLES, 0, 6);
          rafId = window.requestAnimationFrame(render);
        };

        rafId = window.requestAnimationFrame(render);
      })
      .catch((err) => {
        console.warn('[ZhulongLiveCard25D] texture load failed:', err);
        if (!disposed) setFallback2d(true);
      });

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      textures.forEach((tex) => {
        if (tex) gl.deleteTexture(tex);
      });
      gl.deleteBuffer(buf);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  const updatePointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (reducedMotion || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));
    pointerRef.current = { active: true, x: nx, y: ny };
  };

  const handleRelease = () => {
    pointerRef.current = { active: false, x: 0, y: 0 };
  };

  const isCompact = mode === 'compact';
  const starMeta = STAR_META[starTier];

  return (
    <div className={`flex flex-col items-center ${className}`}>
      <div
        ref={containerRef}
        role={onClick ? 'button' : 'img'}
        tabIndex={onClick ? 0 : undefined}
        aria-label="烛龙 2.5D 典藏活卡"
        onClick={onClick}
        onKeyDown={
          onClick
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onClick();
                }
              }
            : undefined
        }
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse') {
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
          }
          updatePointer(e);
        }}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse' || e.buttons > 0 || pointerRef.current.active) {
            updatePointer(e);
          }
        }}
        onPointerUp={handleRelease}
        onPointerCancel={handleRelease}
        onPointerLeave={handleRelease}
        className={`relative overflow-hidden select-none touch-none ${
          isCompact
            ? 'h-[200px] w-[144px] rounded-[11px] border-[1.5px] border-[#A22219]/70 shadow-[0_6px_18px_rgba(198,47,36,0.24),0_2px_6px_rgba(23,22,20,0.1)]'
            : 'aspect-[2/3] w-full rounded-[14px] border-[1.5px] border-[#D4A853]/60 shadow-[0_14px_38px_rgba(0,0,0,0.42),0_0_0_1px_rgba(250,247,240,0.14)]'
        } ${shaking ? 'screen-shake-lg' : ''} ${onClick ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'}`}
        style={{ backgroundColor: '#1E252D' }}
      >
        <canvas
          ref={canvasRef}
          className={`h-full w-full block transition-opacity duration-300 ${
            ready ? 'opacity-100' : 'opacity-0'
          }`}
          data-renderer={fallback2d ? 'canvas2d' : 'webgl'}
        />

        {/* 初始加载占位图（无缝衔接原画，无闪烁） */}
        {!ready ? (
          <img
            src="./assets/spirits/zhulong.webp"
            alt="烛龙"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-top"
          />
        ) : null}

        {/* compact 模式：保留与全站一致的明刊 SP 角标与底部姓名栏 */}
        {isCompact ? (
          <>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-[3px] z-20 rounded-[8px] border border-[#FAF7F0]/35"
            />
            <div className="pointer-events-none absolute top-[5px] right-[5px] left-[5px] z-20 flex items-start justify-between">
              <span className="rounded-[5px] border border-[#8D1D15]/72 bg-[#C62F24] px-1.5 py-[1px] text-[9px] font-bold leading-none tracking-[0.04em] text-[#FAF7F0] shadow-[0_1px_3px_rgba(34,27,19,0.12)]">
                SP
              </span>
              <span className="rounded-[5px] border border-[#D4A853]/70 bg-[#171614]/88 px-1.5 py-[1px] text-[8.5px] font-bold leading-none tracking-[0.04em] text-[#F6DF9A]">
                2.5D
              </span>
            </div>

            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 z-10 px-2 pt-7 pb-1.5 text-[#FAF7F0]"
              style={{
                background:
                  'linear-gradient(180deg, rgba(23,22,20,0) 0%, rgba(23,22,20,0.68) 46%, rgba(23,22,20,0.92) 100%)',
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-display truncate text-[12px] font-bold leading-tight">
                  烛龙
                </span>
                {owned && level !== undefined ? (
                  <span className="tabular-nums shrink-0 text-[10px] font-semibold text-[#F5E0DC]">
                    {level}级
                  </span>
                ) : null}
              </div>
              <div className="mt-0.5 flex items-center justify-between gap-1">
                {owned ? (
                  <span className="truncate text-[9px] font-medium leading-none text-[#EDE6D8]">
                    {starMeta.name}
                  </span>
                ) : (
                  <span className="text-[9px] font-medium leading-none text-[#F6DF9A]">
                    典藏预览 · 未入册
                  </span>
                )}
              </div>
            </div>
          </>
        ) : (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-[5px] z-20 rounded-[10px] border border-[#FAF7F0]/22"
          />
        )}
      </div>
    </div>
  );
}
