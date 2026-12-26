import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { STAR_META } from '@/data/factions';
import type { StarTier } from '@/types/game';

export interface SpDepthLiveCard25DProps {
  spiritId: 'zhurong' | 'jumang';
  mode?: 'compact' | 'showcase';
  altMode?: boolean;
  ultTriggerCount?: number;
  tiltOverride?: { x: number; y: number } | null;
  owned?: boolean;
  level?: number;
  starTier?: StarTier;
  className?: string;
  onClick?: () => void;
  onUltStateChange?: (active: boolean) => void;
}

const SPIRIT_META: Record<
  'zhurong' | 'jumang',
  {
    name: string;
    label: string;
    colorUrl: string;
    depthUrl: string;
    emissiveUrl: string;
    fallbackUrl: string;
    bgHex: string;
  }
> = {
  zhurong: {
    name: '祝融',
    label: '祝融 2.5D 典藏活卡',
    colorUrl: './assets/live25d/zhurong/color.webp',
    depthUrl: './assets/live25d/zhurong/depth.webp',
    emissiveUrl: './assets/live25d/zhurong/emissive.webp',
    fallbackUrl: './assets/spirits/zhurong.webp',
    bgHex: '#251713',
  },
  jumang: {
    name: '句芒',
    label: '句芒 2.5D 典藏活卡',
    colorUrl: './assets/live25d/jumang/color.webp',
    depthUrl: './assets/live25d/jumang/depth.webp',
    emissiveUrl: './assets/live25d/jumang/emissive.webp',
    fallbackUrl: './assets/spirits/jumang.webp',
    bgHex: '#152420',
  },
};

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

uniform sampler2D uColor;
uniform sampler2D uDepth;
uniform sampler2D uEmissive;

uniform float uTime;
uniform float uAspect;
uniform vec2 uTilt;
uniform float uIsJumang; // 0 = zhurong, 1 = jumang
uniform float uAlt;      // 0..1 smooth alternate state
uniform float uUltPhase; // -1 inactive, 0..1 active (2.4s)
uniform float uReducedMotion;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// Spec-safe descending smoothstep (avoids edge0 >= edge1 UB on strict GLSL ES 1.00 drivers)
float rSmooth(float hi, float lo, float x) {
  return 1.0 - smoothstep(lo, hi, x);
}

vec2 toCoverUv(vec2 screenUv, float canvasAspect) {
  float texAspect = 0.66667;
  vec2 uv = vec2(screenUv.x, 1.0 - screenUv.y);
  if (canvasAspect > texAspect) {
    float scaleY = texAspect / canvasAspect;
    uv.y = (uv.y - 0.36) * scaleY + 0.36;
  } else {
    float scaleX = canvasAspect / texAspect;
    uv.x = (uv.x - 0.5) * scaleX + 0.5;
  }
  return uv;
}

// 18 rising fiery ember particles for Zhurong
vec3 evalFireEmbers(vec2 uv, float t, vec2 tilt, float altMix, float burst) {
  vec3 acc = vec3(0.0);
  vec2 puv = uv - tilt * vec2(0.032, 0.022);
  for (int i = 0; i < 18; i++) {
    float fi = float(i);
    float seedX = hash21(vec2(fi, 2.3));
    float seedY = hash21(vec2(fi, 5.7));
    float speed = (0.09 + 0.09 * hash21(vec2(fi, 8.9))) * (1.0 + altMix * 0.45 + burst * 0.55);
    float py = fract(seedY - t * speed);
    float sway = sin(t * (1.6 + seedX * 1.4) + fi * 3.1) * (0.028 + 0.015 * altMix);
    float px = seedX * 0.92 + 0.04 + sway;
    vec2 diff = (puv - vec2(px, py)) * vec2(0.667, 1.0);
    float d = length(diff);
    float size = 0.0048 + 0.0052 * hash21(vec2(fi, 11.4));
    float core = rSmooth(size * 2.5, 0.0, d);
    float fade = smoothstep(0.02, 0.14, py) * rSmooth(0.98, 0.22, py);
    float flicker = 0.62 + 0.38 * sin(t * 6.5 + fi * 5.2);
    vec3 col = mix(vec3(1.0, 0.36, 0.10), vec3(1.0, 0.84, 0.34), hash21(vec2(fi, 13.7)));
    acc += col * core * fade * flicker * (0.68 + 0.55 * altMix + 0.65 * burst);
  }
  return acc;
}

// 18 drifting jade-gold spring petals & spirit fireflies for Jumang
vec3 evalSpringPetals(vec2 uv, float t, vec2 tilt, float altMix, float burst) {
  vec3 acc = vec3(0.0);
  vec2 puv = uv - tilt * vec2(0.028, 0.020);
  for (int i = 0; i < 18; i++) {
    float fi = float(i);
    float seedX = hash21(vec2(fi, 4.1));
    float seedY = hash21(vec2(fi, 7.3));
    float isPetal = step(0.45, hash21(vec2(fi, 9.7)));
    float speed = (0.042 + 0.046 * hash21(vec2(fi, 12.1))) * (1.0 + altMix * 0.38 + burst * 0.5);
    float py = fract(seedY + t * speed);
    float drift = sin(t * (1.1 + seedX) + fi * 2.7) * 0.042;
    float px = fract(seedX + 0.05 + t * 0.018 * (1.0 + isPetal * 0.8) + drift);
    vec2 diff = (puv - vec2(px, py)) * vec2(0.667, 1.0);
    // Slightly elongated petal shape vs round firefly
    float a = t * (1.2 + seedX) + fi * 1.9;
    float ca = cos(a);
    float sa = sin(a);
    vec2 rDiff = vec2(ca * diff.x - sa * diff.y, sa * diff.x + ca * diff.y);
    float d = isPetal > 0.5 ? length(vec2(rDiff.x * 1.75, rDiff.y)) : length(diff);
    float size = isPetal > 0.5 ? (0.0072 + 0.0038 * seedX) : (0.0052 + 0.0044 * seedX);
    float glow = rSmooth(size * (isPetal > 0.5 ? 1.55 : 2.6), 0.0, d);
    float fade = smoothstep(0.0, 0.14, py) * rSmooth(0.95, 0.65, py);
    float twinkle = 0.62 + 0.38 * sin(t * 2.8 + fi * 4.3);
    vec3 petalCol = mix(vec3(0.97, 0.95, 0.84), vec3(0.72, 0.96, 0.82), seedX);
    vec3 flyCol = mix(vec3(0.45, 0.94, 0.74), vec3(0.98, 0.88, 0.52), seedX);
    vec3 col = mix(flyCol, petalCol, isPetal);
    acc += col * glow * fade * twinkle * (0.58 + 0.42 * altMix + 0.55 * burst);
  }
  return acc;
}

void main() {
  float motion = 1.0 - uReducedMotion;
  vec2 baseUv = toCoverUv(vUv, uAspect);

  // Ultimate animation timeline (0..2.4s)
  float ultCharge = 0.0;
  float ultDark = 0.0;
  float ultBurst = 0.0;
  float ultSlash = 0.0;
  float ultZoom = 1.0;
  if (uUltPhase >= 0.0 && uUltPhase <= 1.0) {
    float p = uUltPhase;
    ultCharge = smoothstep(0.0, 0.24, p) * (1.0 - smoothstep(0.38, 0.50, p));
    ultDark = smoothstep(0.04, 0.30, p) * (1.0 - smoothstep(0.40, 0.58, p));
    ultBurst = smoothstep(0.40, 0.49, p) * (1.0 - smoothstep(0.58, 0.98, p));
    ultSlash = smoothstep(0.42, 0.47, p) * (1.0 - smoothstep(0.57, 0.85, p));
    ultZoom = 1.0 + 0.042 * sin(min(1.0, p / 0.50) * 3.14159) * (1.0 - smoothstep(0.46, 0.96, p));
  }

  vec2 focal = vec2(0.492, 0.39);
  vec2 zoomed = (baseUv - focal) / (1.068 * ultZoom) + focal;

  // 8-step iterative Displacement Parallax Mapping
  vec2 parallaxDir = uTilt * vec2(0.032, 0.022) * (1.0 + 0.22 * uAlt);
  vec2 curUv = zoomed;
  float sampledDepth = 0.5;
  for (int i = 0; i < 8; i++) {
    sampledDepth = texture2D(uDepth, clamp(curUv, 0.003, 0.997)).r;
    float shift = sampledDepth - 0.48;
    vec2 targetUv = zoomed - parallaxDir * shift;
    curUv = mix(curUv, targetUv, 0.52);
  }
  vec2 pUv = clamp(curUv, 0.003, 0.997);

  // Face protection mask (strictly keeps both deities' faces razor-sharp & undistorted)
  vec2 faceCenter = uIsJumang > 0.5 ? vec2(0.486, 0.292) : vec2(0.493, 0.306);
  float faceProtect = 1.0 - smoothstep(0.068, 0.125, length((pUv - faceCenter) * vec2(0.95, 0.72)));

  vec3 preEmis = texture2D(uEmissive, pUv).rgb;
  float emisLum = dot(preEmis, vec3(0.299, 0.587, 0.114));

  vec2 sampleUv = pUv;
  if (uIsJumang < 0.5) {
    // Zhurong: heat-wave air refraction shimmer ONLY on flame & background regions
    float bgWeight = 1.0 - smoothstep(0.55, 0.85, sampledDepth);
    float heatMask = (1.0 - faceProtect) * clamp(emisLum * 0.95 + bgWeight * 0.42, 0.0, 1.0);
    float hWaveX = sin(pUv.y * 34.0 - uTime * 5.2) * 0.0028;
    float hWaveY = cos(pUv.x * 26.0 - uTime * 3.8) * 0.0016;
    sampleUv += vec2(hWaveX, hWaveY) * heatMask * motion * (0.85 + 0.85 * uAlt + 0.9 * ultBurst);
  } else {
    // Jumang: subtle celestial wing-edge breathing sway (zero on face/torso)
    float wingY = smoothstep(0.09, 0.20, pUv.y) * (1.0 - smoothstep(0.41, 0.52, pUv.y));
    float wingX = smoothstep(0.14, 0.38, abs(pUv.x - 0.495));
    float wingWeight = wingY * wingX * (1.0 - faceProtect);
    float flap = sin(uTime * 1.45) * 0.0065 * wingWeight * motion;
    float tipRipple = sin(pUv.y * 16.0 - uTime * 2.1) * 0.0032 * wingWeight * motion;
    sampleUv.y += flap;
    sampleUv.x += tipRipple * sign(pUv.x - 0.495);
  }

  sampleUv = clamp(sampleUv, 0.003, 0.997);
  vec3 col = texture2D(uColor, sampleUv).rgb;
  vec3 emis = texture2D(uEmissive, sampleUv).rgb;

  // Ambient aura & breathing emissive glow
  float pulseSpeed = uIsJumang > 0.5 ? 1.8 : 3.2;
  float emisPulse = 0.72 + 0.28 * sin(uTime * pulseSpeed + sampleUv.y * 4.0) * motion;
  float altBoost = 1.0 + uAlt * 0.72 + ultCharge * 0.55 + ultBurst * 0.95;

  if (uIsJumang < 0.5) {
    // Zhurong: sunlit volcanic warmth + pulsing sun halo behind crown
    vec2 sunCenter = vec2(0.495, 0.275);
    float sunDist = length((sampleUv - sunCenter) * vec2(0.667, 1.0));
    float sunHalo = rSmooth(0.24, 0.055, sunDist) * (1.0 - faceProtect * 0.85);
    float sunFlicker = 0.82 + 0.18 * sin(uTime * 2.9) * motion;
    col = mix(col, col * vec3(1.09, 0.96, 0.86) + vec3(0.06, 0.015, 0.0), uAlt * 0.55);
    col += vec3(1.0, 0.62, 0.22) * sunHalo * sunFlicker * (0.24 + 0.28 * uAlt + 0.35 * ultCharge);
    col += emis * (0.48 * emisPulse * altBoost);

    // Subtle specular metallic sheen tracking tilt on armor
    float armorZone = smoothstep(0.50, 0.78, sampledDepth) * (1.0 - faceProtect * 0.8);
    float sheenLine = rSmooth(0.22, 0.0, abs((sampleUv.x * 0.8 + sampleUv.y * 0.4) - (0.56 + uTilt.x * 0.42)));
    col += vec3(1.0, 0.78, 0.40) * armorZone * sheenLine * 0.12;

    // 18 rising ember particles
    vec3 embers = evalFireEmbers(baseUv, uTime * motion + 1.2, uTilt, uAlt, ultBurst);
    col += embers * 0.78;

    // Ult「南明焚天」dark charge -> blazing ring + diagonal fire-blade slash
    if (ultDark > 0.001) {
      float vig = smoothstep(0.16, 0.76, length((baseUv - sunCenter) * vec2(0.72, 1.0)));
      col = mix(col, col * vec3(0.32, 0.18, 0.16), ultDark * (0.52 + 0.4 * vig));
    }
    if (ultBurst > 0.001) {
      float ringR = 0.05 + (uUltPhase - 0.40) * 1.18;
      float ring = rSmooth(0.062, 0.0, abs(sunDist - ringR));
      col += mix(vec3(1.0, 0.78, 0.30), vec3(0.98, 0.30, 0.12), 0.35) * ring * ultBurst * 0.92;
      col += vec3(1.0, 0.82, 0.42) * rSmooth(0.30, 0.0, sunDist) * ultBurst * 0.38;
    }
    if (ultSlash > 0.001) {
      float slashCoord = (baseUv.x - 0.5) * 1.05 - (baseUv.y - 0.42) * 0.82;
      float sweep = (uUltPhase - 0.51) * 2.35;
      float core = rSmooth(0.032, 0.0, abs(slashCoord - sweep));
      float haloLine = rSmooth(0.095, 0.0, abs(slashCoord - sweep));
      col += vec3(1.0, 0.42, 0.16) * haloLine * ultSlash * 0.52;
      col += vec3(1.0, 0.92, 0.68) * core * ultSlash * 0.96;
    }
  } else {
    // Jumang: serene jade sanctuary light + sacred halo pulse
    vec2 haloCenter = vec2(0.495, 0.268);
    float haloDist = length((sampleUv - haloCenter) * vec2(0.667, 1.0));
    float jadeHalo = rSmooth(0.28, 0.075, haloDist) * (1.0 - faceProtect * 0.88);
    float haloBreath = 0.80 + 0.20 * sin(uTime * 1.75) * motion;
    col = mix(col, col * vec3(0.95, 1.06, 1.01) + vec3(0.0, 0.035, 0.025), uAlt * 0.48);
    col += mix(vec3(0.44, 0.90, 0.72), vec3(0.94, 0.86, 0.54), 0.28) * jadeHalo * haloBreath * (0.20 + 0.24 * uAlt + 0.36 * ultCharge);
    col += emis * (0.44 * emisPulse * altBoost);

    // Subtle jade sheen on wing & halo tracking tilt
    float jadeSheen = rSmooth(0.24, 0.0, abs((sampleUv.x * 0.72 - sampleUv.y * 0.38) - (0.34 + uTilt.x * 0.38)));
    col += vec3(0.76, 0.98, 0.86) * smoothstep(0.32, 0.68, sampledDepth) * jadeSheen * 0.09 * (1.0 - faceProtect * 0.85);

    // 18 drifting spring petals & jade fireflies
    vec3 petals = evalSpringPetals(baseUv, uTime * motion + 2.1, uTilt, uAlt, ultBurst);
    col += petals * 0.72;

    // Ult「建木回春」emerald sanctuary charge -> concentric vitality ripples + shimmering woodlight
    if (ultDark > 0.001) {
      float vig = smoothstep(0.18, 0.78, length((baseUv - haloCenter) * vec2(0.72, 1.0)));
      col = mix(col, col * vec3(0.24, 0.40, 0.36), ultDark * (0.46 + 0.38 * vig));
    }
    if (ultBurst > 0.001) {
      float r1 = 0.04 + (uUltPhase - 0.40) * 1.15;
      float r2 = max(0.0, r1 - 0.14);
      float wave1 = rSmooth(0.052, 0.0, abs(haloDist - r1));
      float wave2 = rSmooth(0.042, 0.0, abs(haloDist - r2)) * step(0.14, r1);
      col += vec3(0.42, 0.96, 0.74) * wave1 * ultBurst * 0.86;
      col += vec3(0.98, 0.90, 0.56) * wave2 * ultBurst * 0.68;
      col += vec3(0.78, 1.0, 0.88) * rSmooth(0.30, 0.0, haloDist) * ultBurst * 0.34;
    }
    if (ultSlash > 0.001) {
      float rayCoord = (baseUv.x - 0.495) * 0.9 + (baseUv.y - 0.38) * 0.55;
      float sweep = (uUltPhase - 0.50) * 1.85;
      float rayBand = rSmooth(0.11, 0.0, abs(rayCoord - sweep));
      float rayCore = rSmooth(0.025, 0.0, abs(rayCoord - sweep));
      col += vec3(0.56, 0.98, 0.78) * rayBand * ultSlash * 0.34;
      col += vec3(1.0, 0.95, 0.74) * rayCore * ultSlash * 0.58;
    }
  }

  // Soft outer rim feather so extreme tilts stay warm and clean
  float edgeMask = smoothstep(0.0, 0.018, baseUv.x) * rSmooth(1.0, 0.982, baseUv.x)
                 * smoothstep(0.0, 0.018, baseUv.y) * rSmooth(1.0, 0.982, baseUv.y);
  vec3 edgeBase = uIsJumang > 0.5 ? vec3(0.08, 0.14, 0.12) : vec3(0.14, 0.09, 0.07);
  col = mix(edgeBase, col, 0.92 + 0.08 * edgeMask);

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.warn('[SpDepthLiveCard25D] shader compile error:', gl.getShaderInfoLog(sh));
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

export function SpDepthLiveCard25D({
  spiritId,
  mode = 'compact',
  altMode = false,
  ultTriggerCount = 0,
  tiltOverride = null,
  owned = true,
  level,
  starTier = 0,
  className = '',
  onClick,
  onUltStateChange,
}: SpDepthLiveCard25DProps) {
  const meta = SPIRIT_META[spiritId];
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [fallback2d, setFallback2d] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [shaking, setShaking] = useState(false);

  const propsRef = useRef({
    spiritId,
    altMode,
    tiltOverride,
    reducedMotion,
    onUltStateChange,
  });
  propsRef.current = { spiritId, altMode, tiltOverride, reducedMotion, onUltStateChange };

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
    ultStartRef.current = null;
    prevUltCountRef.current = ultTriggerCount;
    setShaking(false);
  }, [spiritId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (ultTriggerCount > prevUltCountRef.current) {
      prevUltCountRef.current = ultTriggerCount;
      ultStartRef.current = performance.now();
      propsRef.current.onUltStateChange?.(true);
      const tShake = window.setTimeout(() => setShaking(true), 980);
      const tStopShake = window.setTimeout(() => setShaking(false), 1460);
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
    const currentMeta = SPIRIT_META[spiritId];
    let disposed = false;
    let rafId = 0;
    setReady(false);

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
    });

    if (!gl) {
      setFallback2d(true);
      Promise.all([loadImage(currentMeta.colorUrl), loadImage(currentMeta.emissiveUrl)])
        .then(([colorImg, emisImg]) => {
          if (disposed) return;
          setReady(true);
          const ctx = canvas.getContext('2d');
          if (!ctx) return;

          const startMs = performance.now();
          const draw2d = (now: number) => {
            if (disposed) return;
            const rect = canvas.getBoundingClientRect();
            const dpr = Math.min(2, window.devicePixelRatio || 1);
            const cw = Math.max(1, Math.round(rect.width * dpr));
            const ch = Math.max(1, Math.round(rect.height * dpr));
            if (canvas.width !== cw || canvas.height !== ch) {
              canvas.width = cw;
              canvas.height = ch;
            }
            const t = (now - startMs) * 0.001;
            const { tiltOverride: ext, reducedMotion: rm, altMode: isAlt } = propsRef.current;
            const tx = rm
              ? 0
              : pointerRef.current.active
                ? pointerRef.current.x
                : ext
                  ? ext.x
                  : Math.sin(t * 0.55) * 0.24;
            const ty = rm
              ? 0
              : pointerRef.current.active
                ? pointerRef.current.y
                : ext
                  ? ext.y
                  : Math.sin(t * 1.1) * 0.12;

            ctx.clearRect(0, 0, cw, ch);
            const scale = 1.06;
            const dw = cw * scale;
            const dh = ch * scale;
            const dx = (cw - dw) * 0.5 + tx * cw * 0.018;
            const dy = (ch - dh) * 0.5 + ty * ch * 0.014;
            ctx.drawImage(colorImg, dx, dy, dw, dh);

            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = (isAlt ? 0.65 : 0.36) * (rm ? 0.85 : 0.82 + 0.18 * Math.sin(t * 2.2));
            ctx.drawImage(emisImg, dx, dy, dw, dh);
            ctx.restore();

            rafId = window.requestAnimationFrame(draw2d);
          };
          rafId = window.requestAnimationFrame(draw2d);
        })
        .catch(() => {
          // ignore unmount load errors
        });

      return () => {
        disposed = true;
        if (rafId) window.cancelAnimationFrame(rafId);
      };
    }

    setFallback2d(false);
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
      console.warn('[SpDepthLiveCard25D] link error:', gl.getProgramInfoLog(program));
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
      uColor: gl.getUniformLocation(program, 'uColor'),
      uDepth: gl.getUniformLocation(program, 'uDepth'),
      uEmissive: gl.getUniformLocation(program, 'uEmissive'),
      uTime: gl.getUniformLocation(program, 'uTime'),
      uAspect: gl.getUniformLocation(program, 'uAspect'),
      uTilt: gl.getUniformLocation(program, 'uTilt'),
      uIsJumang: gl.getUniformLocation(program, 'uIsJumang'),
      uAlt: gl.getUniformLocation(program, 'uAlt'),
      uUltPhase: gl.getUniformLocation(program, 'uUltPhase'),
      uReducedMotion: gl.getUniformLocation(program, 'uReducedMotion'),
    };

    const textures: (WebGLTexture | null)[] = [];

    Promise.all([
      loadImage(currentMeta.colorUrl),
      loadImage(currentMeta.depthUrl),
      loadImage(currentMeta.emissiveUrl),
    ])
      .then((imgs) => {
        if (disposed) return;
        const unitLocations = [uniforms.uColor, uniforms.uDepth, uniforms.uEmissive];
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
        let smoothAlt = propsRef.current.altMode ? 1 : 0;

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

          const { altMode: altBool, tiltOverride: extTilt, reducedMotion: rm } = propsRef.current;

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
              targetX = Math.sin(elapsed * 0.56) * 0.30;
              targetY = Math.sin(elapsed * 1.12) * 0.16;
            }
          }

          const lerpTilt = Math.min(1, dt * (pointerRef.current.active ? 14 : 5.5));
          smoothX += (targetX - smoothX) * lerpTilt;
          smoothY += (targetY - smoothY) * lerpTilt;

          const targetAlt = altBool ? 1 : 0;
          smoothAlt += (targetAlt - smoothAlt) * Math.min(1, dt * 4.2);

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
          gl.uniform1f(uniforms.uIsJumang, spiritId === 'jumang' ? 1 : 0);
          gl.uniform1f(uniforms.uAlt, smoothAlt);
          gl.uniform1f(uniforms.uUltPhase, ultPhase);
          gl.uniform1f(uniforms.uReducedMotion, rm ? 1 : 0);

          gl.drawArrays(gl.TRIANGLES, 0, 6);
          rafId = window.requestAnimationFrame(render);
        };

        rafId = window.requestAnimationFrame(render);
      })
      .catch((err) => {
        console.warn('[SpDepthLiveCard25D] texture load failed:', err);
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
  }, [spiritId]);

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
        aria-label={meta.label}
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
        style={{ backgroundColor: meta.bgHex }}
      >
        <canvas
          ref={canvasRef}
          className={`block h-full w-full transition-opacity duration-300 ${
            ready ? 'opacity-100' : 'opacity-0'
          }`}
          data-renderer={fallback2d ? 'canvas2d' : 'webgl'}
        />

        {!ready ? (
          <img
            src={meta.fallbackUrl}
            alt={meta.name}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-top"
          />
        ) : null}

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
                  {meta.name}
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
