import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const RAW_VOICE_DIR = path.join(ROOT, 'raw-assets', 'voice');
const OUT_VOICE_DIR = path.join(ROOT, 'public', 'audio', 'voice');
const MANIFEST_PATH = path.join(OUT_VOICE_DIR, 'manifest.json');
const SPIRITS_FILE = path.join(ROOT, 'src', 'data', 'spirits.ts');
const AFCONVERT_BIN = '/usr/bin/afconvert';

// 同名多格式优先级：无损优先
const FORMAT_PRIORITY = ['.wav', '.aiff', '.m4a', '.mp3'];

function loadKnownSpiritIds() {
  const src = fs.readFileSync(SPIRITS_FILE, 'utf8');
  const matches = [...src.matchAll(/^ {4}id:\s*'([a-z0-9_]+)'/gm)];
  const ids = [...new Set(matches.map((m) => m[1]))];
  if (ids.length === 0) {
    throw new Error(`未能从 ${SPIRITS_FILE} 解析出任何神兽 ID`);
  }
  return new Set(ids);
}

function collectValidOutputVoices(knownIds) {
  if (!fs.existsSync(OUT_VOICE_DIR)) return [];
  const voices = [];
  for (const entry of fs.readdirSync(OUT_VOICE_DIR, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.m4a')) continue;
    const stem = path.basename(entry.name, '.m4a');
    if (knownIds.has(stem)) {
      voices.push(stem);
    }
  }
  return [...new Set(voices)].sort();
}

function writeManifest(voices) {
  const payload = { version: 1, voices };
  fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
}

function main() {
  const knownIds = loadKnownSpiritIds();
  fs.mkdirSync(OUT_VOICE_DIR, { recursive: true });

  if (!fs.existsSync(RAW_VOICE_DIR)) {
    const existing = collectValidOutputVoices(knownIds);
    writeManifest(existing);
    console.log(
      `[sync-voice] 未找到源目录 ${path.relative(ROOT, RAW_VOICE_DIR)}/。\n` +
        `  投放配音说明：创建 raw-assets/voice/ 并放入以神兽 ID 命名的 .wav/.aiff/.m4a/.mp3 文件（如 zhulong.mp3、zhurong.wav、jumang.m4a），再运行 node scripts/sync-voice.mjs。\n` +
        `  已更新 manifest.json（当前收录 ${existing.length} 条）。`,
    );
    return;
  }

  const candidates = new Map();
  const unmatched = [];

  for (const entry of fs.readdirSync(RAW_VOICE_DIR, { withFileTypes: true })) {
    if (!entry.isFile() || entry.name.startsWith('.')) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (!FORMAT_PRIORITY.includes(ext)) continue;

    const stem = path.basename(entry.name, path.extname(entry.name)).trim().toLowerCase();
    if (!knownIds.has(stem)) {
      unmatched.push(entry.name);
      continue;
    }

    const rank = FORMAT_PRIORITY.indexOf(ext);
    const prev = candidates.get(stem);
    if (!prev || rank < prev.rank) {
      candidates.set(stem, {
        spiritId: stem,
        srcPath: path.join(RAW_VOICE_DIR, entry.name),
        ext,
        rank,
      });
    }
  }

  if (candidates.size === 0) {
    const existing = collectValidOutputVoices(knownIds);
    writeManifest(existing);
    console.log(
      `[sync-voice] ${path.relative(ROOT, RAW_VOICE_DIR)}/ 中暂无匹配神兽 ID 的音频文件（支持 .wav/.aiff/.m4a/.mp3）。\n` +
        `  已知神兽 ID（${knownIds.size}）：${[...knownIds].sort().join(', ')}\n` +
        `  已更新 manifest.json（当前收录 ${existing.length} 条）。`,
    );
    if (unmatched.length > 0) {
      console.log(`  忽略未匹配文件：${unmatched.join(', ')}`);
    }
    return;
  }

  if (!fs.existsSync(AFCONVERT_BIN)) {
    throw new Error(`未找到 macOS 转码器 ${AFCONVERT_BIN}`);
  }

  let converted = 0;
  for (const { spiritId, srcPath } of [...candidates.values()].sort((a, b) =>
    a.spiritId.localeCompare(b.spiritId),
  )) {
    const outPath = path.join(OUT_VOICE_DIR, `${spiritId}.m4a`);
    execFileSync(
      AFCONVERT_BIN,
      ['-f', 'm4af', '-d', 'aac', '-b', '96000', srcPath, outPath],
      { stdio: 'pipe' },
    );
    const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
    console.log(`[sync-voice] OK  ${path.relative(ROOT, srcPath)} -> ${path.relative(ROOT, outPath)} (${kb} KB)`);
    converted += 1;
  }

  const finalVoices = collectValidOutputVoices(knownIds);
  writeManifest(finalVoices);

  console.log(
    `[sync-voice] 完成：转码 ${converted} 条，manifest.json 共收录 ${finalVoices.length} 条。`,
  );
  if (unmatched.length > 0) {
    console.log(`[sync-voice] 跳过未匹配文件：${unmatched.join(', ')}`);
  }
}

main();
