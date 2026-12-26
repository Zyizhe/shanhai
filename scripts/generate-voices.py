#!/usr/bin/env python3
"""
Generate mastered classical-Chinese ultimate voice lines (.m4a) for all 11 SSR/SP spirits
using Microsoft Neural voices via `uvx --from edge-tts edge-tts` and pure Python stdlib DSP.

Outputs:
  - public/audio/voice/<spiritId>.m4a
  - public/audio/voice/manifest.json
"""

from __future__ import annotations

import array
import json
import math
import subprocess
import sys
import tempfile
import wave
from pathlib import Path
from typing import Dict, List, TypedDict

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / 'public' / 'audio' / 'voice'
MANIFEST_PATH = OUT_DIR / 'manifest.json'
SAMPLE_RATE = 44100
AFCONVERT = '/usr/bin/afconvert'


class VoiceSpec(TypedDict):
    spirit_id: str
    voice: str
    pitch: str
    rate: str
    text: str
    dsp: str


class DspPreset(TypedDict):
    wet: float
    decay: float
    drive: float
    damp: float
    tail_sec: float


DSP_PRESETS: Dict[str, DspPreset] = {
    'cosmic': {
        'wet': 0.32,
        'decay': 0.44,
        'drive': 1.50,
        'damp': 0.38,
        'tail_sec': 0.55,
    },
    'ethereal': {
        'wet': 0.28,
        'decay': 0.38,
        'drive': 1.35,
        'damp': 0.30,
        'tail_sec': 0.55,
    },
    'fierce': {
        'wet': 0.22,
        'decay': 0.30,
        'drive': 1.65,
        'damp': 0.34,
        'tail_sec': 0.55,
    },
}

VOICE_SPECS: List[VoiceSpec] = [
    {
        'spirit_id': 'zhulong',
        'voice': 'zh-CN-YunyangNeural',
        'pitch': '-16Hz',
        'rate': '-12%',
        'text': '瞑为永夜，视为极光裂苍穹！',
        'dsp': 'cosmic',
    },
    {
        'spirit_id': 'zhurong',
        'voice': 'zh-CN-YunjianNeural',
        'pitch': '-6Hz',
        'rate': '+8%',
        'text': '南明离火，焚尽八荒妖氛！',
        'dsp': 'fierce',
    },
    {
        'spirit_id': 'jumang',
        'voice': 'zh-CN-YunxiNeural',
        'pitch': '+2Hz',
        'rate': '-6%',
        'text': '乘龙踏春，建木枯荣万灵生！',
        'dsp': 'ethereal',
    },
    {
        'spirit_id': 'jiuweihu',
        'voice': 'zh-CN-XiaoxiaoNeural',
        'pitch': '+4Hz',
        'rate': '-8%',
        'text': '九尾曳烟，惑心一念引业火！',
        'dsp': 'ethereal',
    },
    {
        'spirit_id': 'bifang',
        'voice': 'zh-CN-XiaoyiNeural',
        'pitch': '+2Hz',
        'rate': '+8%',
        'text': '独足白喙，赤纹讹火燎原野！',
        'dsp': 'fierce',
    },
    {
        'spirit_id': 'fenghuang',
        'voice': 'zh-CN-XiaoxiaoNeural',
        'pitch': '-3Hz',
        'rate': '+0%',
        'text': '丹穴五彩，浴火涅槃破九天！',
        'dsp': 'ethereal',
    },
    {
        'spirit_id': 'luwu',
        'voice': 'zh-CN-YunjianNeural',
        'pitch': '-10Hz',
        'rate': '-4%',
        'text': '昆仑九部，虎爪镇岳护帝都！',
        'dsp': 'fierce',
    },
    {
        'spirit_id': 'xingtian',
        'voice': 'zh-CN-YunjianNeural',
        'pitch': '-14Hz',
        'rate': '+6%',
        'text': '断首犹战，干戚常在破九霄！',
        'dsp': 'fierce',
    },
    {
        'spirit_id': 'baize',
        'voice': 'zh-CN-YunyangNeural',
        'pitch': '-4Hz',
        'rate': '-6%',
        'text': '灵卷展开，万妖破绽尽无遁！',
        'dsp': 'ethereal',
    },
    {
        'spirit_id': 'kunpeng',
        'voice': 'zh-CN-YunjianNeural',
        'pitch': '-12Hz',
        'rate': '-6%',
        'text': '北冥怒起，垂天巨翼震八溟！',
        'dsp': 'cosmic',
    },
    {
        'spirit_id': 'xiangliu',
        'voice': 'zh-CN-YunyangNeural',
        'pitch': '-18Hz',
        'rate': '-10%',
        'text': '九首吞岳，幽冥毒泽蚀山河！',
        'dsp': 'cosmic',
    },
]


def read_mono_wav(wav_path: Path) -> List[float]:
    with wave.open(str(wav_path), 'rb') as wf:
        if wf.getnchannels() != 1 or wf.getsampwidth() != 2:
            raise ValueError(f'Expected mono 16-bit WAV: {wav_path}')
        frames = wf.readframes(wf.getnframes())
    pcm = array.array('h')
    pcm.frombytes(frames)
    if sys.byteorder != 'little':
        pcm.byteswap()
    inv = 1.0 / 32768.0
    return [s * inv for s in pcm]


def trim_silence(samples: List[float], sr: int, threshold: float = 0.012) -> List[float]:
    n = len(samples)
    if n == 0:
        return samples
    start = 0
    while start < n and abs(samples[start]) < threshold:
        start += 1
    end = n - 1
    while end > start and abs(samples[end]) < threshold:
        end -= 1
    if start >= end:
        return samples

    lead = int(0.015 * sr)
    tail = int(0.060 * sr)
    start = max(0, start - lead)
    end = min(n, end + tail)
    trimmed = samples[start:end]

    # Short anti-click fades
    fi = min(int(0.004 * sr), len(trimmed) // 4)
    fo = min(int(0.016 * sr), len(trimmed) // 4)
    for i in range(fi):
        trimmed[i] *= i / max(1, fi)
    for i in range(fo):
        trimmed[-1 - i] *= i / max(1, fo)
    return trimmed


def highpass_and_compress(samples: List[float], sr: int, drive: float) -> List[float]:
    # 1st-order ~85Hz high-pass filter to reduce muddiness
    rc = 1.0 / (2.0 * math.pi * 85.0)
    dt = 1.0 / sr
    alpha = rc / (rc + dt)

    hp = [0.0] * len(samples)
    prev_x = 0.0
    prev_y = 0.0
    peak = 0.0
    for i, x in enumerate(samples):
        y = alpha * (prev_y + x - prev_x)
        prev_x = x
        prev_y = y
        hp[i] = y
        ay = abs(y)
        if ay > peak:
            peak = ay

    if peak < 1e-6:
        return hp

    # Normalize to 0.85 before soft-knee tanh compression
    pre_gain = 0.85 / peak
    norm_tanh = math.tanh(drive)
    out = [math.tanh(y * pre_gain * drive) / norm_tanh for y in hp]
    return out


def comb_filter(
    inp: List[float],
    delay_samples: int,
    feedback: float,
    damp: float,
) -> List[float]:
    n = len(inp)
    out = [0.0] * n
    buf = [0.0] * delay_samples
    idx = 0
    store = 0.0
    one_minus_damp = 1.0 - damp
    for i in range(n):
        delayed = buf[idx]
        store = delayed * one_minus_damp + store * damp
        buf[idx] = inp[i] + store * feedback
        out[i] = delayed
        idx += 1
        if idx >= delay_samples:
            idx = 0
    return out


def allpass_filter(inp: List[float], delay_samples: int, gain: float) -> List[float]:
    n = len(inp)
    out = [0.0] * n
    buf = [0.0] * delay_samples
    idx = 0
    for i in range(n):
        x = inp[i]
        delayed = buf[idx]
        y = -gain * x + delayed
        buf[idx] = x + delayed * gain
        out[i] = y
        idx += 1
        if idx >= delay_samples:
            idx = 0
    return out


def apply_stereo_temple_reverb(
    dry_core: List[float],
    sr: int,
    preset: DspPreset,
) -> tuple[List[float], List[float]]:
    tail_len = int(preset['tail_sec'] * sr)
    pre_delay = int(0.024 * sr)
    dry = dry_core + ([0.0] * tail_len)
    n = len(dry)

    # Pre-delayed excitation for reverb tank
    reverb_in = ([0.0] * pre_delay) + dry[: max(0, n - pre_delay)]

    base_combs = [0.0297, 0.0371, 0.0411, 0.0437]
    r_offset = 0.0017

    decay = preset['decay']
    damp = preset['damp']
    wet = preset['wet']

    def run_channel(comb_delays_sec: List[float], ap_delays_sec: List[float]) -> List[float]:
        acc = [0.0] * n
        for dsec in comb_delays_sec:
            c = comb_filter(reverb_in, max(16, int(dsec * sr)), decay, damp)
            for i in range(n):
                acc[i] += c[i]
        inv_c = 0.25
        for i in range(n):
            acc[i] *= inv_c
        for ap_sec in ap_delays_sec:
            acc = allpass_filter(acc, max(8, int(ap_sec * sr)), 0.5)
        return acc

    wet_l = run_channel(base_combs, [0.0050, 0.0017])
    wet_r = run_channel([d + r_offset for d in base_combs], [0.0056, 0.0021])

    dry_mix = 1.0 - wet * 0.28
    left = [dry[i] * dry_mix + wet_l[i] * wet for i in range(n)]
    right = [dry[i] * dry_mix + wet_r[i] * wet for i in range(n)]

    # Smooth tail fade-out over last 180ms
    fade_len = min(int(0.18 * sr), n // 3)
    for i in range(fade_len):
        w = i / max(1, fade_len)
        s = w * w * (3.0 - 2.0 * w)
        left[-1 - i] *= s
        right[-1 - i] *= s

    # Linked stereo peak normalize to -1.2 dBFS (0.87)
    peak = 0.0
    for i in range(n):
        al = abs(left[i])
        ar = abs(right[i])
        if al > peak:
            peak = al
        if ar > peak:
            peak = ar

    if peak > 1e-6:
        gain = 0.87 / peak
        for i in range(n):
            left[i] *= gain
            right[i] *= gain

    return left, right


def write_stereo_wav(wav_path: Path, left: List[float], right: List[float], sr: int) -> None:
    n = len(left)
    pcm = array.array('h', [0] * (n * 2))
    for i in range(n):
        lv = max(-32767, min(32767, int(round(left[i] * 32767.0))))
        rv = max(-32767, min(32767, int(round(right[i] * 32767.0))))
        pcm[i * 2] = lv
        pcm[i * 2 + 1] = rv
    if sys.byteorder != 'little':
        pcm.byteswap()
    with wave.open(str(wav_path), 'wb') as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def generate_one(spec: VoiceSpec, tmp_dir: Path) -> Path:
    sid = spec['spirit_id']
    raw_mp3 = tmp_dir / f'{sid}.mp3'
    raw_wav = tmp_dir / f'{sid}_raw.wav'
    master_wav = tmp_dir / f'{sid}_master.wav'
    out_m4a = OUT_DIR / f'{sid}.m4a'

    tts_cmd = [
        'uvx',
        '--from',
        'edge-tts',
        'edge-tts',
        '--voice',
        spec['voice'],
        f'--pitch={spec["pitch"]}',
        f'--rate={spec["rate"]}',
        '--text',
        spec['text'],
        '--write-media',
        str(raw_mp3),
    ]
    subprocess.run(tts_cmd, check=True)

    subprocess.run(
        [AFCONVERT, '-f', 'WAVE', '-d', f'LEI16@{SAMPLE_RATE}', '-c', '1', str(raw_mp3), str(raw_wav)],
        check=True,
    )

    samples = read_mono_wav(raw_wav)
    preset = DSP_PRESETS[spec['dsp']]
    trimmed = trim_silence(samples, SAMPLE_RATE, threshold=0.012)
    shaped = highpass_and_compress(trimmed, SAMPLE_RATE, preset['drive'])
    left, right = apply_stereo_temple_reverb(shaped, SAMPLE_RATE, preset)
    write_stereo_wav(master_wav, left, right, SAMPLE_RATE)

    subprocess.run(
        [AFCONVERT, '-f', 'm4af', '-d', 'aac', '-b', '96000', str(master_wav), str(out_m4a)],
        check=True,
    )

    dur_sec = len(left) / SAMPLE_RATE
    size_kb = out_m4a.stat().st_size / 1024.0
    print(f'[ok] {sid:<10} {spec["voice"]:<22} {spec["dsp"]:<8} {dur_sec:.2f}s  {size_kb:.1f} KB')
    return out_m4a


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    only_ids = set(sys.argv[1:])
    specs = [s for s in VOICE_SPECS if not only_ids or s['spirit_id'] in only_ids]
    if not specs:
        print(f'No matching spirit IDs for: {sorted(only_ids)}', file=sys.stderr)
        return 1

    with tempfile.TemporaryDirectory(prefix='shanhai_voices_') as td:
        tmp_dir = Path(td)
        for spec in specs:
            generate_one(spec, tmp_dir)

    all_ids = sorted(p.stem for p in OUT_DIR.glob('*.m4a'))
    MANIFEST_PATH.write_text(
        json.dumps({'version': 1, 'voices': all_ids}, ensure_ascii=False, indent=2) + '\n',
        encoding='utf-8',
    )
    total_bytes = sum(p.stat().st_size for p in OUT_DIR.glob('*.m4a'))
    print(f'Done: {len(all_ids)} voices, total {total_bytes / 1024.0:.1f} KB -> {MANIFEST_PATH}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
