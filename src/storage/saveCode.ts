import { compressToBase64, decompressFromBase64 } from 'lz-string';
import type { SaveData } from '@/types/game';
import { isValidSaveData } from './idb';

const PREFIX = 'SHYL1';

function fnv1aHex(str: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function exportSaveCode(data: SaveData): string {
  const json = JSON.stringify(data);
  const checksum = fnv1aHex(json);
  const compressed = compressToBase64(json);
  return `${PREFIX}:${checksum}:${compressed}`;
}

export function importSaveCode(
  rawCode: string,
): { ok: true; data: SaveData } | { ok: false; error: string } {
  const trimmed = rawCode.trim();
  if (!trimmed) {
    return { ok: false, error: '存档码不能为空' };
  }

  const parts = trimmed.split(':');
  if (parts.length !== 3 || parts[0] !== PREFIX) {
    return { ok: false, error: '存档码格式不正确（应以 SHYL1: 开头）' };
  }

  const [, expectedChecksum, payload] = parts;
  if (!expectedChecksum || !payload) {
    return { ok: false, error: '存档码内容不完整' };
  }

  const json = decompressFromBase64(payload);
  if (!json) {
    return { ok: false, error: '存档码解压失败，请确认是否完整复制' };
  }

  if (fnv1aHex(json) !== expectedChecksum) {
    return { ok: false, error: '存档码校验未通过，内容可能已损坏或被修改' };
  }

  try {
    const parsed = JSON.parse(json) as unknown;
    if (!isValidSaveData(parsed)) {
      return { ok: false, error: '存档结构与当前版本不兼容' };
    }
    return { ok: true, data: parsed };
  } catch {
    return { ok: false, error: '存档 JSON 解析失败' };
  }
}
