import json
import os
import subprocess
import tempfile
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / 'raw-assets' / 'zhulong-25d'
OUT_DIR = ROOT / 'public' / 'assets' / 'live25d' / 'zhulong'
QA_PATH = Path(
    '/Users/zhangyizhe/.gemini/antigravity/brain/de05219d-98f6-48bb-87e2-ab62b525b16d/scratch/zhulong_25d_qa_sheet.png'
)

TARGET_W, TARGET_H = 768, 1152
WHEEL_SIZE = 512

SRC_BG = RAW_DIR / 'inpainted_ink_cloud_sea_refined_1798212555470.jpg'
SRC_WHEEL = RAW_DIR / 'sun_moon_wheel_greenscreen.png'
SRC_DRAGON = RAW_DIR / 'crimson_dragon_chromakey_refined_1798212827538.jpg'
SRC_CHAR_OPEN = RAW_DIR / 'deity_foreground_chromakey_final.png'
SRC_CHAR_CLOSED = RAW_DIR / 'deity_closed_eyes_chromakey.png'


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def chroma_key_image(
    im: Image.Image,
    low_ge: float,
    high_ge: float,
    is_jpeg: bool = False,
    soften_bottom_px: int = 0,
) -> Image.Image:
    rgb = im.convert('RGB')
    w, h = rgb.size
    pix = rgb.load()
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    opix = out.load()

    max_y_opaque = 0
    for y in range(h):
        for x in range(w):
            r, g, b = pix[x, y]
            max_rb = r if r >= b else b
            ge = g - max_rb

            if ge <= low_ge:
                a = 255
                nr, ng, nb = r, g, b
                if ge > 10:
                    ng = min(g, max_rb + (0 if is_jpeg else 2))
            elif ge >= high_ge:
                a = 0
                nr, ng, nb = 0, 0, 0
            else:
                t = smoothstep(low_ge, high_ge, ge)
                a = int(round((1.0 - t) * 255.0))
                if a <= 4:
                    a = 0
                    nr, ng, nb = 0, 0, 0
                else:
                    # 去除边缘绿色渗光（Despill），并将高亮残绿收暗为柔和墨边
                    ng = min(g, max_rb + (0 if is_jpeg else 2))
                    nr = r
                    nb = b
                    if is_jpeg and a < 220:
                        # 进一步抑制 JPEG 绿幕边缘亮噪点
                        avg_rb = (r + b) * 0.5
                        darken = 1.0 - 0.35 * (1.0 - a / 220.0)
                        nr = int(round(nr * darken))
                        nb = int(round(nb * darken))
                        ng = int(round(min(ng, avg_rb) * darken))
                    elif not is_jpeg and ge > 28 and a < 215:
                        darken = 1.0 - 0.25 * (1.0 - a / 215.0)
                        nr = int(round(nr * darken))
                        ng = int(round(ng * darken))
                        nb = int(round(nb * darken))

            if a > 30 and y > max_y_opaque:
                max_y_opaque = y
            opix[x, y] = (nr, ng, nb, a)

    # 清除极孤立 1px 绿幕 JPEG 噪点
    if is_jpeg:
        src_alpha = out.split()[3]
        ap = src_alpha.load()
        cleaned = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        cp = cleaned.load()
        for y in range(h):
            for x in range(w):
                r, g, b, a = opix[x, y]
                if a > 0 and a < 120:
                    neighbors = 0
                    for dy in (-1, 0, 1):
                        ny = y + dy
                        if ny < 0 or ny >= h:
                            continue
                        for dx in (-1, 0, 1):
                            nx = x + dx
                            if nx < 0 or nx >= w or (dx == 0 and dy == 0):
                                continue
                            if ap[nx, ny] > 60:
                                neighbors += 1
                    if neighbors <= 1:
                        a = 0
                cp[x, y] = (r, g, b, a)
        out = cleaned

    # 底部衣摆极柔和雾化羽化，融入宣纸
    if soften_bottom_px > 0 and max_y_opaque > soften_bottom_px:
        opix = out.load()
        fade_start = max_y_opaque - soften_bottom_px
        for y in range(fade_start, h):
            factor = 1.0 - smoothstep(fade_start, max_y_opaque + 2, y)
            for x in range(w):
                r, g, b, a = opix[x, y]
                if a > 0:
                    opix[x, y] = (r, g, b, int(round(a * factor)))

    return out


def despill_with_shared_alpha(im: Image.Image, shared_rgba: Image.Image, low_ge: float = 16.0) -> Image.Image:
    rgb = im.convert('RGB')
    w, h = rgb.size
    pix = rgb.load()
    spix = shared_rgba.load()
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    opix = out.load()
    for y in range(h):
        for x in range(w):
            _, _, _, a = spix[x, y]
            if a == 0:
                opix[x, y] = (0, 0, 0, 0)
                continue
            r, g, b = pix[x, y]
            max_rb = r if r >= b else b
            ge = g - max_rb
            nr, ng, nb = r, g, b
            if ge > 10:
                ng = min(g, max_rb + 2)
            if ge > 28 and a < 215:
                darken = 1.0 - 0.25 * (1.0 - a / 215.0)
                nr = int(round(nr * darken))
                ng = int(round(ng * darken))
                nb = int(round(nb * darken))
            opix[x, y] = (nr, ng, nb, a)
    return out


def alpha_bbox(im: Image.Image, thresh: int = 24):
    w, h = im.size
    ap = im.split()[3].load()
    minx, miny, maxx, maxy = w, h, 0, 0
    for y in range(h):
        for x in range(w):
            if ap[x, y] > thresh:
                if x < minx:
                    minx = x
                if x > maxx:
                    maxx = x
                if y < miny:
                    miny = y
                if y > maxy:
                    maxy = y
    return minx, miny, maxx, maxy


def encode_webp(im: Image.Image, out_path: Path, quality: int = 88, alpha_q: int = 95, tmp_dir: Path = None):
    png_path = tmp_dir / f'{out_path.stem}.png'
    im.save(png_path, format='PNG')
    cmd = ['cwebp', '-quiet', '-q', str(quality)]
    if im.mode == 'RGBA':
        cmd += ['-alpha_q', str(alpha_q)]
    cmd += [str(png_path), '-o', str(out_path)]
    subprocess.run(cmd, check=True)
    return out_path.stat().st_size


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    QA_PATH.parent.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory() as td:
        tmp_dir = Path(td)

        # 1. 背景层 bg.webp
        bg_raw = Image.open(SRC_BG).convert('RGB')
        bg_resized = bg_raw.resize((TARGET_W, TARGET_H), Image.Resampling.LANCZOS)
        bg_size = encode_webp(bg_resized, OUT_DIR / 'bg.webp', quality=86, tmp_dir=tmp_dir)
        print(f'[OK] bg.webp ({TARGET_W}x{TARGET_H}) -> {bg_size/1024:.1f} KB')

        # 2. 日月星纹轮盘 wheel.webp（居中正方形裁剪）
        wheel_raw = Image.open(SRC_WHEEL)
        wheel_rgba = chroma_key_image(wheel_raw, low_ge=16.0, high_ge=175.0, is_jpeg=False)
        ww, wh = wheel_rgba.size
        minx, miny, maxx, maxy = alpha_bbox(wheel_rgba, thresh=32)
        bw = maxx - minx + 1
        bh = maxy - miny + 1
        cx = (minx + maxx) / 2.0
        cy = (miny + maxy) / 2.0
        side = max(bw, bh) * 1.06

        # 以精确圆心裁剪成正方形画布（允许安全贴边填充透明像素）
        crop_side = int(round(side))
        canvas = Image.new('RGBA', (crop_side, crop_side), (0, 0, 0, 0))
        paste_x = int(round(crop_side / 2.0 - cx))
        paste_y = int(round(crop_side / 2.0 - cy))
        canvas.paste(wheel_rgba, (paste_x, paste_y))
        wheel_final = canvas.resize((WHEEL_SIZE, WHEEL_SIZE), Image.Resampling.LANCZOS)
        wheel_size = encode_webp(wheel_final, OUT_DIR / 'wheel.webp', quality=88, alpha_q=95, tmp_dir=tmp_dir)

        wheel_meta = {
            'cx': round(cx / ww, 5),
            'cy': round(cy / wh, 5),
            'widthNorm': round(side / ww, 5),
            'heightNorm': round(side / wh, 5),
            'canvasPx': WHEEL_SIZE,
            'rawSize': [ww, wh],
            'bbox': [minx, miny, maxx, maxy],
        }
        print(f'[OK] wheel.webp ({WHEEL_SIZE}x{WHEEL_SIZE}) -> {wheel_size/1024:.1f} KB | meta={wheel_meta}')

        # 3. 完整盘绕赤龙 dragon.webp
        dragon_raw = Image.open(SRC_DRAGON)
        dragon_rgba = chroma_key_image(dragon_raw, low_ge=18.0, high_ge=145.0, is_jpeg=True)
        dragon_final = dragon_rgba.resize((TARGET_W, TARGET_H), Image.Resampling.LANCZOS)
        dragon_size = encode_webp(dragon_final, OUT_DIR / 'dragon.webp', quality=88, alpha_q=95, tmp_dir=tmp_dir)
        print(f'[OK] dragon.webp ({TARGET_W}x{TARGET_H}) -> {dragon_size/1024:.1f} KB')

        # 4. 前景神君（睁眼） character-open.webp
        char_open_raw = Image.open(SRC_CHAR_OPEN)
        char_open_rgba = chroma_key_image(
            char_open_raw, low_ge=16.0, high_ge=175.0, is_jpeg=False, soften_bottom_px=26
        )
        char_open_final = char_open_rgba.resize((TARGET_W, TARGET_H), Image.Resampling.LANCZOS)
        char_open_size = encode_webp(
            char_open_final, OUT_DIR / 'character-open.webp', quality=88, alpha_q=95, tmp_dir=tmp_dir
        )
        print(f'[OK] character-open.webp ({TARGET_W}x{TARGET_H}) -> {char_open_size/1024:.1f} KB')

        # 5. 前景神君（闭眼差分）严格复用 character-open 的 Alpha 通道
        char_closed_raw = Image.open(SRC_CHAR_CLOSED)
        char_closed_rgba = despill_with_shared_alpha(char_closed_raw, char_open_rgba, low_ge=16.0)
        char_closed_final = char_closed_rgba.resize((TARGET_W, TARGET_H), Image.Resampling.LANCZOS)
        char_closed_size = encode_webp(
            char_closed_final, OUT_DIR / 'character-closed.webp', quality=88, alpha_q=95, tmp_dir=tmp_dir
        )
        print(f'[OK] character-closed.webp ({TARGET_W}x{TARGET_H}) -> {char_closed_size/1024:.1f} KB')

        # 计算神君 bbox 供着色器稳定面部区域参考
        char_bb = alpha_bbox(char_open_final, thresh=32)

        layers_json = {
            'id': 'zhulong',
            'canvas': {'width': TARGET_W, 'height': TARGET_H, 'aspect': round(TARGET_W / TARGET_H, 5)},
            'wheel': wheel_meta,
            'characterBboxNorm': [
                round(char_bb[0] / TARGET_W, 4),
                round(char_bb[1] / TARGET_H, 4),
                round(char_bb[2] / TARGET_W, 4),
                round(char_bb[3] / TARGET_H, 4),
            ],
            'files': {
                'bg': './assets/live25d/zhulong/bg.webp',
                'wheel': './assets/live25d/zhulong/wheel.webp',
                'dragon': './assets/live25d/zhulong/dragon.webp',
                'characterOpen': './assets/live25d/zhulong/character-open.webp',
                'characterClosed': './assets/live25d/zhulong/character-closed.webp',
            },
            'sizesBytes': {
                'bg': bg_size,
                'wheel': wheel_size,
                'dragon': dragon_size,
                'characterOpen': char_open_size,
                'characterClosed': char_closed_size,
            },
        }
        (OUT_DIR / 'layers.json').write_text(
            json.dumps(layers_json, ensure_ascii=False, indent=2) + '\n', encoding='utf-8'
        )
        total_kb = (bg_size + wheel_size + dragon_size + char_open_size + char_closed_size) / 1024.0
        print(f'[OK] layers.json written | total assets: {total_kb:.1f} KB')

        # 生成三联质检图（左：完整 4 层叠加；中：深黑底检绿边；右：宣纸亮底检轮廓）
        pw, ph = 420, 630
        pad = 16
        sheet = Image.new('RGB', (pw * 3 + pad * 4, ph + 52), (31, 28, 24))
        draw = ImageDraw.Draw(sheet)

        bg_p = bg_resized.convert('RGBA').resize((pw, ph), Image.Resampling.LANCZOS)
        wheel_p_size = (int(round(wheel_meta['widthNorm'] * pw)), int(round(wheel_meta['heightNorm'] * ph)))
        wheel_p = wheel_final.resize(wheel_p_size, Image.Resampling.LANCZOS)
        wheel_pos = (
            int(round(wheel_meta['cx'] * pw - wheel_p_size[0] / 2)),
            int(round(wheel_meta['cy'] * ph - wheel_p_size[1] / 2)),
        )
        dragon_p = dragon_final.resize((pw, ph), Image.Resampling.LANCZOS)
        open_p = char_open_final.resize((pw, ph), Image.Resampling.LANCZOS)
        closed_p = char_closed_final.resize((pw, ph), Image.Resampling.LANCZOS)

        # Panel 1: 完整 4 层叠加
        p1 = bg_p.copy()
        p1.alpha_composite(wheel_p, wheel_pos)
        p1.alpha_composite(dragon_p, (0, 0))
        p1.alpha_composite(open_p, (0, 0))
        sheet.paste(p1.convert('RGB'), (pad, 36))
        draw.text((pad, 12), '1. FULL 4-LAYER COMPOSITE (OPEN)', fill=(245, 241, 232))

        # Panel 2: 赤龙 + 睁目神君 @ 深黑底 #171614（检绿边/噪点）
        p2 = Image.new('RGBA', (pw, ph), (23, 22, 20, 255))
        p2.alpha_composite(dragon_p, (0, 0))
        p2.alpha_composite(open_p, (0, 0))
        sheet.paste(p2.convert('RGB'), (pad * 2 + pw, 36))
        draw.text((pad * 2 + pw, 12), '2. DRAGON + CHAR @ #171614 (DESPILL)', fill=(245, 241, 232))

        # Panel 3: 日月轮 + 闭目神君 @ 宣纸底 #FAF7F0（检轮廓/闭眼）
        p3 = Image.new('RGBA', (pw, ph), (250, 247, 240, 255))
        p3.alpha_composite(wheel_p, wheel_pos)
        p3.alpha_composite(closed_p, (0, 0))
        sheet.paste(p3.convert('RGB'), (pad * 3 + pw * 2, 36))
        draw.text((pad * 3 + pw * 2, 12), '3. WHEEL + CLOSED @ #FAF7F0 (OUTLINE)', fill=(245, 241, 232))

        sheet.save(QA_PATH, format='PNG')
        print(f'[OK] QA sheet saved -> {QA_PATH}')


if __name__ == '__main__':
    main()
