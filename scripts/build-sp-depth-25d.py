"""Build smooth 2.5D depth & emissive WebP packs for SP Zhurong and Jumang.

Pure Python 3.12 + Pillow + /opt/homebrew/bin/cwebp (zero numpy / zero ffmpeg).
Outputs:
  public/assets/live25d/zhurong/{color,depth,emissive}.webp
  public/assets/live25d/jumang/{color,depth,emissive}.webp
  QA 3-up sheets -> scratch/zhurong_25d_qa.png & scratch/jumang_25d_qa.png
"""

import subprocess
import tempfile
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / 'raw-assets'
OUT_BASE = ROOT / 'public' / 'assets' / 'live25d'
QA_DIR = Path(
    '/Users/zhangyizhe/.gemini/antigravity/brain/de05219d-98f6-48bb-87e2-ab62b525b16d/scratch'
)

CWEBP_BIN = '/opt/homebrew/bin/cwebp' if Path('/opt/homebrew/bin/cwebp').exists() else 'cwebp'
TARGET_W, TARGET_H = 768, 1152
WORK_W, WORK_H = 384, 576  # half-res for smooth fast PIL painting


def px(nx: float, ny: float, w: int = WORK_W, h: int = WORK_H):
    return (int(round(nx * w)), int(round(ny * h)))


def ellipse_box(cx: float, cy: float, rx: float, ry: float, w: int = WORK_W, h: int = WORK_H):
    return (
        int(round((cx - rx) * w)),
        int(round((cy - ry) * h)),
        int(round((cx + rx) * w)),
        int(round((cy + ry) * h)),
    )


def clamp01(v: float) -> float:
    return 0.0 if v < 0.0 else (1.0 if v > 1.0 else v)


def smoothstep(e0: float, e1: float, x: float) -> float:
    t = clamp01((x - e0) / (e1 - e0))
    return t * t * (3.0 - 2.0 * t)


def paint_layer(base_val: int = 0) -> tuple[Image.Image, ImageDraw.ImageDraw]:
    im = Image.new('L', (WORK_W, WORK_H), base_val)
    return im, ImageDraw.Draw(im)


def raise_depth(canvas: Image.Image, mask_img: Image.Image, blur_r: float = 0.0) -> Image.Image:
    if blur_r > 0:
        mask_img = mask_img.filter(ImageFilter.GaussianBlur(radius=blur_r))
    return ImageChops.lighter(canvas, mask_img)


def stamp_depth(
    canvas: Image.Image,
    shape_fn,
    value: int,
    blur_r: float = 10.0,
) -> Image.Image:
    """Stamp a blurred foreground depth shape onto canvas using smooth screen/alpha blend."""
    alpha_im, ad = paint_layer(0)
    shape_fn(ad, 255)
    if blur_r > 0:
        alpha_im = alpha_im.filter(ImageFilter.GaussianBlur(radius=blur_r))
    solid = Image.new('L', (WORK_W, WORK_H), value)
    return Image.composite(solid, canvas, alpha_im)


def add_poly_blob(
    canvas: Image.Image,
    pts_norm: list[tuple[float, float]],
    value: int,
    blur_r: float = 11.0,
    mode: str = 'lighter',
) -> Image.Image:
    layer, d = paint_layer(0)
    pts = [px(x, y) for x, y in pts_norm]
    if mode == 'lighter':
        d.polygon(pts, fill=value)
        return raise_depth(canvas, layer, blur_r)
    d.polygon(pts, fill=255)
    if blur_r > 0:
        layer = layer.filter(ImageFilter.GaussianBlur(radius=blur_r))
    solid = Image.new('L', (WORK_W, WORK_H), value)
    return Image.composite(solid, canvas, layer)


def add_stroke_blob(
    canvas: Image.Image,
    pts_norm: list[tuple[float, float]],
    width_norm: float,
    value: int,
    blur_r: float = 10.0,
    mode: str = 'lighter',
) -> Image.Image:
    layer, d = paint_layer(0)
    pts = [px(x, y) for x, y in pts_norm]
    lw = max(2, int(round(width_norm * WORK_W)))
    if mode == 'lighter':
        d.line(pts, fill=value, width=lw, joint='curve')
        for x, y in pts:
            r = lw // 2
            d.ellipse((x - r, y - r, x + r, y + r), fill=value)
        return raise_depth(canvas, layer, blur_r)
    d.line(pts, fill=255, width=lw, joint='curve')
    for x, y in pts:
        r = lw // 2
        d.ellipse((x - r, y - r, x + r, y + r), fill=255)
    if blur_r > 0:
        layer = layer.filter(ImageFilter.GaussianBlur(radius=blur_r))
    solid = Image.new('L', (WORK_W, WORK_H), value)
    return Image.composite(solid, canvas, layer)


def add_ellipse_blob(
    canvas: Image.Image,
    cx: float,
    cy: float,
    rx: float,
    ry: float,
    value: int,
    blur_r: float = 12.0,
    mode: str = 'lighter',
) -> Image.Image:
    layer, d = paint_layer(0)
    box = ellipse_box(cx, cy, rx, ry)
    if mode == 'lighter':
        d.ellipse(box, fill=value)
        return raise_depth(canvas, layer, blur_r)
    d.ellipse(box, fill=255)
    if blur_r > 0:
        layer = layer.filter(ImageFilter.GaussianBlur(radius=blur_r))
    solid = Image.new('L', (WORK_W, WORK_H), value)
    return Image.composite(solid, canvas, layer)


def make_sky_gradient(top_val: int, mid_val: int, ground_val: int, paper_val: int) -> Image.Image:
    """Create smooth vertical base depth gradient for sky -> horizon -> paper edge."""
    im = Image.new('L', (WORK_W, WORK_H), top_val)
    pix = im.load()
    for y in range(WORK_H):
        ny = y / float(WORK_H - 1)
        if ny < 0.55:
            t = smoothstep(0.0, 0.55, ny)
            v = top_val + (mid_val - top_val) * t
        elif ny < 0.85:
            t = smoothstep(0.55, 0.85, ny)
            v = mid_val + (ground_val - mid_val) * t
        else:
            t = smoothstep(0.85, 1.0, ny)
            v = ground_val + (paper_val - ground_val) * t
        iv = int(round(v))
        for x in range(WORK_W):
            pix[x, y] = iv
    return im


def build_zhurong_depth() -> Image.Image:
    # Far ink clouds (26..62)
    d = make_sky_gradient(top_val=26, mid_val=48, ground_val=64, paper_val=48)

    # Lower dark rocky cliffs (mid-background ground anchor)
    d = add_poly_blob(
        d,
        [(0.0, 0.78), (0.28, 0.75), (0.58, 0.77), (0.85, 0.76), (1.0, 0.78), (1.0, 0.90), (0.0, 0.90)],
        104,
        blur_r=15,
    )

    # Sun halo wheel behind head
    d = add_ellipse_blob(d, 0.495, 0.275, 0.16, 0.115, 96, blur_r=14)

    # Upper dragon arcing left -> top -> upper-right behind sun & torch
    d = add_stroke_blob(
        d,
        [(0.18, 0.16), (0.14, 0.26), (0.22, 0.36), (0.40, 0.31), (0.68, 0.22), (0.83, 0.28), (0.76, 0.40)],
        0.13,
        132,
        blur_r=14,
    )
    # Upper-left dragon head & breath flame
    d = add_ellipse_blob(d, 0.21, 0.165, 0.13, 0.088, 144, blur_r=11)
    d = add_ellipse_blob(d, 0.38, 0.185, 0.07, 0.036, 134, blur_r=10)
    # Upper-left dragon claw
    d = add_ellipse_blob(d, 0.105, 0.375, 0.075, 0.06, 146, blur_r=10)

    # Lower-left dragon tail/coil behind Zhurong's boots
    d = add_stroke_blob(
        d,
        [(0.14, 0.47), (0.09, 0.56), (0.22, 0.62), (0.34, 0.58)],
        0.12,
        158,
        blur_r=13,
    )

    # Raised flaming torch blaze (upper-right)
    d = add_ellipse_blob(d, 0.68, 0.135, 0.115, 0.105, 168, blur_r=14)
    # Torch wooden shaft & raised left hand
    d = add_stroke_blob(d, [(0.69, 0.24), (0.79, 0.37), (0.87, 0.48)], 0.04, 196, blur_r=9)
    d = add_ellipse_blob(d, 0.68, 0.275, 0.055, 0.048, 210, blur_r=10)

    # Zhurong fluttering silk ribbons & flowing hair (behind face, ahead of sun)
    d = add_poly_blob(
        d,
        [(0.28, 0.24), (0.44, 0.22), (0.45, 0.39), (0.27, 0.39)],
        186,
        blur_r=12,
    )

    # Zhurong lower body / robe / armored legs & boots
    d = add_poly_blob(
        d,
        [(0.28, 0.52), (0.48, 0.52), (0.45, 0.72), (0.40, 0.84), (0.24, 0.83), (0.25, 0.66)],
        204,
        blur_r=11,
    )

    # Foreground riding dragon sweeping coils & claws
    d = add_stroke_blob(
        d,
        [(0.14, 0.78), (0.28, 0.74), (0.48, 0.76), (0.64, 0.72), (0.72, 0.62)],
        0.13,
        198,
        blur_r=13,
    )
    d = add_ellipse_blob(d, 0.20, 0.81, 0.095, 0.055, 210, blur_r=10)
    d = add_ellipse_blob(d, 0.64, 0.81, 0.12, 0.06, 212, blur_r=10)

    # Zhurong upper torso, dragon pauldrons, chest armor & arms (main hero foreground)
    d = add_poly_blob(
        d,
        [(0.31, 0.365), (0.58, 0.35), (0.69, 0.31), (0.63, 0.43), (0.54, 0.58), (0.31, 0.59), (0.26, 0.46)],
        222,
        blur_r=12,
    )
    # Right arm pulling reins
    d = add_stroke_blob(d, [(0.35, 0.48), (0.44, 0.53), (0.58, 0.57)], 0.055, 226, blur_r=9)

    # Foreground lower-right crimson dragon head & jaw (pops dramatically forward!)
    d = add_stroke_blob(
        d, [(0.59, 0.50), (0.71, 0.51), (0.81, 0.545)], 0.115, 224, blur_r=12, mode='lighter'
    )
    d = add_ellipse_blob(d, 0.72, 0.525, 0.115, 0.082, 232, blur_r=11, mode='lighter')
    d = add_ellipse_blob(d, 0.90, 0.57, 0.078, 0.040, 200, blur_r=11, mode='lighter')

    # Zhurong head + crown: smooth flat plateau so face & crown never shear under parallax
    d = add_ellipse_blob(d, 0.493, 0.282, 0.074, 0.112, 238, blur_r=14, mode='composite')
    d = add_ellipse_blob(d, 0.493, 0.298, 0.052, 0.074, 238, blur_r=5, mode='composite')

    # Final global silk smoothing + upscale to 768x1152
    d = d.filter(ImageFilter.GaussianBlur(radius=3.5))
    d = d.resize((TARGET_W, TARGET_H), Image.Resampling.BICUBIC)
    d = d.filter(ImageFilter.GaussianBlur(radius=2.0))
    return d


def build_jumang_depth() -> Image.Image:
    # Distant teal clouds and sky (30..62)
    d = make_sky_gradient(top_val=30, mid_val=48, ground_val=64, paper_val=48)

    # Corner pine & flowering branch frames
    d = add_poly_blob(
        d, [(0.0, 0.0), (0.34, 0.0), (0.28, 0.18), (0.0, 0.27)], 80, blur_r=14
    )
    d = add_poly_blob(
        d, [(0.78, 0.21), (1.0, 0.20), (1.0, 0.44), (0.76, 0.38)], 82, blur_r=14
    )

    # Sacred jade-and-flame halo centered behind Jumang
    d = add_ellipse_blob(d, 0.495, 0.270, 0.195, 0.145, 96, blur_r=14)

    # Massive celestial wings: shoulder closer (174), feather tips gently receding (118)
    d = add_poly_blob(
        d, [(0.03, 0.14), (0.28, 0.25), (0.43, 0.36), (0.36, 0.49), (0.14, 0.47)], 126, blur_r=15
    )
    d = add_poly_blob(
        d, [(0.94, 0.16), (0.68, 0.27), (0.56, 0.35), (0.61, 0.46), (0.86, 0.44)], 126, blur_r=15
    )
    d = add_ellipse_blob(d, 0.35, 0.37, 0.11, 0.09, 174, blur_r=14)
    d = add_ellipse_blob(d, 0.62, 0.36, 0.10, 0.08, 172, blur_r=14)

    # Sweeping lower-left phoenix/peacock tail feathers
    d = add_poly_blob(
        d, [(0.05, 0.56), (0.26, 0.45), (0.40, 0.52), (0.38, 0.80), (0.04, 0.78)], 156, blur_r=15
    )

    # Twin cyan dragon coiled body & claws (mid-foreground)
    d = add_stroke_blob(
        d,
        [(0.24, 0.74), (0.38, 0.70), (0.60, 0.71), (0.76, 0.65), (0.79, 0.55)],
        0.13,
        188,
        blur_r=14,
    )
    d = add_ellipse_blob(d, 0.30, 0.75, 0.08, 0.055, 198, blur_r=11)
    d = add_ellipse_blob(d, 0.61, 0.79, 0.10, 0.06, 204, blur_r=11)
    # Upper-right cyan dragon head
    d = add_ellipse_blob(d, 0.77, 0.465, 0.11, 0.08, 206, blur_r=12)

    # Fluttering white silk sashes sweeping left
    d = add_stroke_blob(d, [(0.36, 0.37), (0.24, 0.44), (0.12, 0.50)], 0.075, 192, blur_r=12)

    # Jumang sovereign torso, flowing pale-jade robes, red sash & claw foot
    d = add_poly_blob(
        d,
        [(0.34, 0.34), (0.56, 0.34), (0.60, 0.48), (0.55, 0.63), (0.44, 0.69), (0.30, 0.62), (0.29, 0.46)],
        218,
        blur_r=12,
    )

    # Spring flowering Jianmu branch (delicate airy depth matching hand & upper wing)
    d = add_stroke_blob(d, [(0.45, 0.53), (0.61, 0.39), (0.71, 0.24)], 0.036, 202, blur_r=11)
    d = add_ellipse_blob(d, 0.62, 0.38, 0.048, 0.045, 214, blur_r=10)
    d = add_ellipse_blob(d, 0.71, 0.24, 0.085, 0.09, 174, blur_r=14)

    # Foreground lower cyan dragon head closest to viewer
    d = add_ellipse_blob(d, 0.525, 0.565, 0.095, 0.065, 228, blur_r=11, mode='lighter')

    # Jumang head & jade crown: flat smooth high-depth plateau (238)
    d = add_ellipse_blob(d, 0.486, 0.278, 0.068, 0.102, 238, blur_r=14, mode='composite')
    d = add_ellipse_blob(d, 0.486, 0.292, 0.048, 0.068, 238, blur_r=5, mode='composite')

    d = d.filter(ImageFilter.GaussianBlur(radius=3.5))
    d = d.resize((TARGET_W, TARGET_H), Image.Resampling.BICUBIC)
    d = d.filter(ImageFilter.GaussianBlur(radius=2.0))
    return d


def build_zhurong_emissive(color_im: Image.Image) -> Image.Image:
    """Extract clean glowing fire, solar wheel, torch, dragon flame & gold armor trim."""
    small = color_im.resize((WORK_W, WORK_H), Image.Resampling.BILINEAR).convert('RGB')
    sp = small.load()

    # Region weights painted softly
    def region_mask(shapes):
        m, d = paint_layer(0)
        for kind, args in shapes:
            if kind == 'ellipse':
                d.ellipse(ellipse_box(*args), fill=255)
            elif kind == 'poly':
                d.polygon([px(x, y) for x, y in args], fill=255)
            elif kind == 'line':
                pts, lw = args
                lpx = max(2, int(round(lw * WORK_W)))
                p = [px(x, y) for x, y in pts]
                d.line(p, fill=255, width=lpx, joint='curve')
                for x, y in p:
                    rr = lpx // 2
                    d.ellipse((x - rr, y - rr, x + rr, y + rr), fill=255)
        return m.filter(ImageFilter.GaussianBlur(radius=7)).load()

    # Sun halo + flame rim (strictly exclude face center!)
    m_sun = region_mask([('ellipse', (0.495, 0.275, 0.165, 0.125))])
    m_face_cut = region_mask([('ellipse', (0.493, 0.312, 0.056, 0.068))])
    m_torch = region_mask([
        ('ellipse', (0.685, 0.13, 0.145, 0.13)),
        ('ellipse', (0.61, 0.18, 0.075, 0.065)),
    ])
    m_dragons_fire = region_mask([
        ('ellipse', (0.37, 0.185, 0.115, 0.065)),  # upper dragon breath
        ('ellipse', (0.91, 0.57, 0.11, 0.072)),    # lower dragon breath
        ('ellipse', (0.16, 0.14, 0.085, 0.055)),   # upper dragon crown flame
        ('ellipse', (0.58, 0.455, 0.11, 0.06)),    # lower dragon dorsal mane
        ('ellipse', (0.81, 0.65, 0.085, 0.055)),   # lower dragon belly flames
        ('ellipse', (0.09, 0.31, 0.06, 0.065)),    # upper dragon leg flame
        ('ellipse', (0.42, 0.72, 0.075, 0.06)),    # tail flame
        ('ellipse', (0.28, 0.62, 0.065, 0.055)),   # leg flame
    ])
    m_dragon_breath = region_mask([
        ('ellipse', (0.375, 0.185, 0.095, 0.048)),
        ('ellipse', (0.915, 0.57, 0.095, 0.056)),
    ])
    m_armor = region_mask([
        ('poly', [(0.34, 0.38), (0.56, 0.38), (0.53, 0.58), (0.33, 0.58)]),
        ('ellipse', (0.493, 0.215, 0.048, 0.036)),  # crown gold
    ])

    out = Image.new('RGB', (WORK_W, WORK_H), (0, 0, 0))
    op = out.load()

    for y in range(WORK_H):
        for x in range(WORK_W):
            r, g, b = sp[x, y]
            lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
            warm = (r - b) / 255.0
            rg = (r - g * 0.82) / 255.0

            face_keep = 1.0 - (m_face_cut[x, y] / 255.0)
            # 1. Sun halo radiance
            w_sun = (m_sun[x, y] / 255.0) * face_keep * smoothstep(0.42, 0.88, lum) * smoothstep(0.08, 0.36, warm)
            # 2. Torch roaring flames
            w_torch = (m_torch[x, y] / 255.0) * smoothstep(0.38, 0.86, lum) * smoothstep(0.12, 0.40, warm)
            # 3. Dragon fire tongues & bright roaring breath
            w_dfire = (m_dragons_fire[x, y] / 255.0) * smoothstep(0.44, 0.86, lum) * smoothstep(0.20, 0.48, warm) * (0.42 + 0.58 * smoothstep(0.12, 0.42, rg))
            w_breath = (m_dragon_breath[x, y] / 255.0) * smoothstep(0.40, 0.78, lum) * smoothstep(0.14, 0.38, warm) * 1.15
            # 4. Warm gold armor accents (subtle sheen only)
            w_armor = (m_armor[x, y] / 255.0) * face_keep * smoothstep(0.56, 0.90, lum) * smoothstep(0.16, 0.40, warm) * 0.40
            # 5. Scattered painted embers anywhere in dark storm sky
            w_ember = 0.0
            if y < WORK_H * 0.76 and lum > 0.68 and warm > 0.30 and face_keep > 0.5:
                w_ember = smoothstep(0.68, 0.95, lum) * smoothstep(0.30, 0.55, warm) * 0.85

            strength = clamp01(max(w_sun * 0.98, w_torch * 1.15, w_dfire * 1.05, w_breath, w_armor, w_ember))
            if strength <= 0.02:
                continue

            # Clean golden-vermilion emissive tint biased by source color
            tint_r = min(255, int(round((r * 0.72 + 255 * 0.28) * strength)))
            tint_g = min(255, int(round((g * 0.68 + 168 * 0.32) * strength)))
            tint_b = min(255, int(round((b * 0.35 + 48 * 0.22) * strength)))
            op[x, y] = (tint_r, tint_g, tint_b)

    bloom = out.filter(ImageFilter.GaussianBlur(radius=7.5))
    sharp = out.filter(ImageFilter.GaussianBlur(radius=1.2))
    combined = ImageChops.add(
        sharp.point(lambda p: min(255, int(p * 0.90))),
        bloom.point(lambda p: min(255, int(p * 0.58))),
    )
    return combined.resize((TARGET_W, TARGET_H), Image.Resampling.BICUBIC)


def build_jumang_emissive(color_im: Image.Image) -> Image.Image:
    """Extract clean jade sacred halo, spring blossoms, dragon eyes/mist & wingtip aura."""
    small = color_im.resize((WORK_W, WORK_H), Image.Resampling.BILINEAR).convert('RGB')
    sp = small.load()

    def region_mask(shapes):
        m, d = paint_layer(0)
        for kind, args in shapes:
            if kind == 'ellipse':
                d.ellipse(ellipse_box(*args), fill=255)
            elif kind == 'poly':
                d.polygon([px(x, y) for x, y in args], fill=255)
            elif kind == 'line':
                pts, lw = args
                lpx = max(2, int(round(lw * WORK_W)))
                p = [px(x, y) for x, y in pts]
                d.line(p, fill=255, width=lpx, joint='curve')
                for x, y in p:
                    rr = lpx // 2
                    d.ellipse((x - rr, y - rr, x + rr, y + rr), fill=255)
        return m.filter(ImageFilter.GaussianBlur(radius=8)).load()

    m_halo = region_mask([('ellipse', (0.495, 0.268, 0.195, 0.145))])
    m_face_cut = region_mask([
        ('ellipse', (0.486, 0.296, 0.062, 0.072)),
        ('poly', [(0.35, 0.36), (0.55, 0.36), (0.56, 0.54), (0.33, 0.54)]),  # keep white silk robe natural
    ])
    m_blossoms = region_mask([
        ('ellipse', (0.695, 0.235, 0.155, 0.155)),
        ('ellipse', (0.76, 0.34, 0.085, 0.065)),
    ])
    m_dragon_aura = region_mask([
        ('ellipse', (0.77, 0.455, 0.115, 0.08)),   # upper right dragon
        ('ellipse', (0.53, 0.56, 0.10, 0.06)),     # lower front dragon
        ('ellipse', (0.68, 0.70, 0.13, 0.075)),    # lower right coils
    ])
    m_wing_tips = region_mask([
        ('poly', [(0.02, 0.11), (0.24, 0.17), (0.18, 0.36), (0.04, 0.26)]),
        ('poly', [(0.74, 0.16), (0.96, 0.14), (0.94, 0.30), (0.78, 0.35)]),
    ])
    m_eyes = region_mask([
        ('ellipse', (0.745, 0.445, 0.028, 0.020)),  # upper dragon eye
        ('ellipse', (0.515, 0.560, 0.030, 0.020)),  # lower dragon eye
    ])

    out = Image.new('RGB', (WORK_W, WORK_H), (0, 0, 0))
    op = out.load()

    for y in range(WORK_H):
        for x in range(WORK_W):
            r, g, b = sp[x, y]
            lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
            jade_bias = (g - r * 0.78) / 255.0
            warm_bias = (r - b) / 255.0
            face_keep = 1.0 - (m_face_cut[x, y] / 255.0)

            # 1. Sacred jade/gold halo ring & inner aura
            w_halo = (m_halo[x, y] / 255.0) * face_keep * smoothstep(0.56, 0.94, lum) * 0.90
            # Outer halo flame warm tips
            w_hflame = (m_halo[x, y] / 255.0) * face_keep * smoothstep(0.46, 0.84, lum) * smoothstep(0.14, 0.38, warm_bias) * 0.76
            # 2. Spring blossoms & glowing jade sparkles around Jianmu branch
            w_blos = (m_blossoms[x, y] / 255.0) * smoothstep(0.56, 0.90, lum) * 1.15
            # 3. Dragon glowing mist & luminous scales (strictly cyan-saturated, not pale clouds)
            w_drag = (m_dragon_aura[x, y] / 255.0) * smoothstep(0.54, 0.86, lum) * smoothstep(0.06, 0.24, jade_bias) * 0.65
            # 4. Dragon bright eyes
            w_eye = (m_eyes[x, y] / 255.0) * smoothstep(0.62, 0.90, lum) * 1.05
            # 5. Wing tips jade shimmer
            w_wing = (m_wing_tips[x, y] / 255.0) * smoothstep(0.56, 0.86, lum) * smoothstep(0.04, 0.20, jade_bias) * 0.56
            # 6. Delicate painted fireflies scattered in upper teal clouds (never touch bottom white clouds)
            w_fly = 0.0
            if y < WORK_H * 0.56 and lum > 0.78 and jade_bias > 0.06 and face_keep > 0.6:
                w_fly = smoothstep(0.78, 0.96, lum) * 0.72

            strength = clamp01(max(w_halo, w_hflame, w_blos, w_drag, w_eye, w_wing, w_fly))
            if strength <= 0.02:
                continue

            # Blend pure jade-spring glow or warm halo flame glow
            if w_hflame > max(w_blos, w_drag, w_wing, w_eye) * 0.9:
                tr = min(255, int(round((r * 0.7 + 246 * 0.3) * strength)))
                tg = min(255, int(round((g * 0.7 + 206 * 0.3) * strength)))
                tb = min(255, int(round((b * 0.5 + 112 * 0.2) * strength)))
            else:
                tr = min(255, int(round((r * 0.52 + 128 * 0.48) * strength)))
                tg = min(255, int(round((g * 0.68 + 242 * 0.32) * strength)))
                tb = min(255, int(round((b * 0.58 + 188 * 0.42) * strength)))
            op[x, y] = (tr, tg, tb)

    bloom = out.filter(ImageFilter.GaussianBlur(radius=7.5))
    sharp = out.filter(ImageFilter.GaussianBlur(radius=1.2))
    combined = ImageChops.add(
        sharp.point(lambda p: min(255, int(p * 0.88))),
        bloom.point(lambda p: min(255, int(p * 0.56))),
    )
    return combined.resize((TARGET_W, TARGET_H), Image.Resampling.BICUBIC)


def encode_webp(im: Image.Image, out_path: Path, quality: int, tmp_dir: Path) -> int:
    png_path = tmp_dir / f'{out_path.parent.name}_{out_path.stem}.png'
    im.save(png_path, format='PNG')
    subprocess.run(
        [CWEBP_BIN, '-quiet', '-q', str(quality), str(png_path), '-o', str(out_path)],
        check=True,
    )
    return out_path.stat().st_size


def make_qa_sheet(title: str, color_im: Image.Image, depth_im: Image.Image, emis_im: Image.Image, out_path: Path):
    pw, ph = 384, 576
    pad = 14
    sheet = Image.new('RGB', (pw * 3 + pad * 4, ph + 50), (28, 25, 22))
    draw = ImageDraw.Draw(sheet)

    panels = [
        (f'{title} · COLOR (768x1152)', color_im.resize((pw, ph), Image.Resampling.LANCZOS)),
        (f'{title} · DEPTH (FACE FLAT 238)', depth_im.convert('RGB').resize((pw, ph), Image.Resampling.LANCZOS)),
        (f'{title} · EMISSIVE MASK', emis_im.resize((pw, ph), Image.Resampling.LANCZOS)),
    ]
    for i, (label, pim) in enumerate(panels):
        ox = pad + i * (pw + pad)
        sheet.paste(pim, (ox, 36))
        draw.text((ox, 12), label, fill=(245, 241, 232))

    # Subtle cyan face-protection crosshair on depth panel for visual QA
    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path, format='PNG')


def process_spirit(name: str, depth_fn, emis_fn, color_q: int, depth_q: int, emis_q: int, tmp_dir: Path) -> int:
    src = RAW_DIR / f'{name}.jpeg'
    out_dir = OUT_BASE / name
    out_dir.mkdir(parents=True, exist_ok=True)

    color_raw = Image.open(src).convert('RGB')
    color_im = color_raw.resize((TARGET_W, TARGET_H), Image.Resampling.LANCZOS)
    depth_im = depth_fn()
    emis_im = emis_fn(color_im)

    sc = encode_webp(color_im, out_dir / 'color.webp', quality=color_q, tmp_dir=tmp_dir)
    sd = encode_webp(depth_im, out_dir / 'depth.webp', quality=depth_q, tmp_dir=tmp_dir)
    se = encode_webp(emis_im, out_dir / 'emissive.webp', quality=emis_q, tmp_dir=tmp_dir)

    qa_path = QA_DIR / f'{name}_25d_qa.png'
    make_qa_sheet(name.upper(), color_im, depth_im, emis_im, qa_path)

    sub = sc + sd + se
    print(
        f'[OK] {name}: color={sc/1024:.1f}KB depth={sd/1024:.1f}KB emissive={se/1024:.1f}KB '
        f'| subtotal={sub/1024:.1f}KB | QA={qa_path}'
    )
    return sub


def main():
    QA_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as td:
        tmp_dir = Path(td)
        total = 0
        total += process_spirit('zhurong', build_zhurong_depth, build_zhurong_emissive, 86, 82, 80, tmp_dir)
        total += process_spirit('jumang', build_jumang_depth, build_jumang_emissive, 86, 82, 80, tmp_dir)
        print(f'[DONE] 6 WebP assets total = {total/1024:.1f} KB')


if __name__ == '__main__':
    main()
