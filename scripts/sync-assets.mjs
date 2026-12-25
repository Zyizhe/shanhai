import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const RAW_DIR = path.join(ROOT, 'raw-assets');
const PUBLIC_ICONS_DIR = path.join(ROOT, 'public/icons');
const PUBLIC_SCENES_DIR = path.join(ROOT, 'public/assets/scenes');
const PUBLIC_SPIRITS_DIR = path.join(ROOT, 'public/assets/spirits');

const EXT_CANDIDATES = ['.png', '.jpg', '.jpeg', '.webp'];

const SPIRIT_IDS = [
  'jiuweihu',
  'jumang',
  'dangkang',
  'chongming',
  'lushu',
  'zhurong',
  'bifang',
  'fenghuang',
  'xingxing',
  'jingwei',
  'luwu',
  'xingtian',
  'baize',
  'zouwu',
  'fuzhu',
  'zhulong',
  'kunpeng',
  'xiangliu',
  'yinglong',
  'xuangui',
];

const SCENES = [
  { id: 'campaign-qingqiu', width: 1080, quality: 85 },
  { id: 'summon-altar', width: 640, quality: 85 },
];

const ICON_SIZES = [
  { file: 'apple-touch-icon.png', size: 180 },
  { file: 'icon-192.png', size: 192 },
  { file: 'icon-512.png', size: 512 },
];

function findRawFile(baseName) {
  for (const ext of EXT_CANDIDATES) {
    const candidate = path.join(RAW_DIR, `${baseName}${ext}`);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function formatKb(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function main() {
  ensureDir(PUBLIC_ICONS_DIR);
  ensureDir(PUBLIC_SCENES_DIR);
  ensureDir(PUBLIC_SPIRITS_DIR);

  const hasRawDir = fs.existsSync(RAW_DIR);
  if (!hasRawDir) {
    console.log(`[提示] 未找到目录 ${RAW_DIR}，仅检查现有 public/ 资源。`);
  }

  let convertedCount = 0;
  let convertedBytes = 0;
  let keptCount = 0;
  const missing = [];

  // 1. App 图标 (sips -> PNG)
  const rawIcon = hasRawDir ? findRawFile('app-icon') : null;
  if (rawIcon) {
    for (const { file, size } of ICON_SIZES) {
      const dest = path.join(PUBLIC_ICONS_DIR, file);
      execFileSync('sips', ['-s', 'format', 'png', '-z', String(size), String(size), rawIcon, '--out', dest], {
        stdio: 'pipe',
      });
      const stat = fs.statSync(dest);
      convertedCount += 1;
      convertedBytes += stat.size;
      console.log(`[已转换] ${path.relative(ROOT, rawIcon)} -> public/icons/${file} (${formatKb(stat.size)})`);
    }
  } else {
    const allIconsExist = ICON_SIZES.every(({ file }) => fs.existsSync(path.join(PUBLIC_ICONS_DIR, file)));
    if (allIconsExist) {
      keptCount += ICON_SIZES.length;
      console.log('[保留已有] public/icons/{apple-touch-icon,icon-192,icon-512}.png');
    } else {
      missing.push('app-icon.{png,jpg,jpeg,webp}');
    }
  }

  // 2. 场景图 (cwebp -> WebP)
  for (const scene of SCENES) {
    const rawScene = hasRawDir ? findRawFile(scene.id) : null;
    const dest = path.join(PUBLIC_SCENES_DIR, `${scene.id}.webp`);
    if (rawScene) {
      execFileSync(
        'cwebp',
        ['-quiet', '-resize', String(scene.width), '0', '-q', String(scene.quality), rawScene, '-o', dest],
        { stdio: 'pipe' },
      );
      const stat = fs.statSync(dest);
      convertedCount += 1;
      convertedBytes += stat.size;
      console.log(
        `[已转换] ${path.relative(ROOT, rawScene)} -> public/assets/scenes/${scene.id}.webp (${formatKb(stat.size)})`,
      );
    } else if (fs.existsSync(dest)) {
      keptCount += 1;
      const stat = fs.statSync(dest);
      console.log(`[保留已有] public/assets/scenes/${scene.id}.webp (${formatKb(stat.size)})`);
    } else {
      missing.push(`${scene.id}.{png,jpg,jpeg,webp}`);
    }
  }

  // 3. 20 位神兽立绘 (cwebp -> WebP)
  for (const id of SPIRIT_IDS) {
    const rawSpirit = hasRawDir ? findRawFile(id) : null;
    const dest = path.join(PUBLIC_SPIRITS_DIR, `${id}.webp`);
    if (rawSpirit) {
      execFileSync('cwebp', ['-quiet', '-resize', '512', '0', '-q', '84', rawSpirit, '-o', dest], {
        stdio: 'pipe',
      });
      const stat = fs.statSync(dest);
      convertedCount += 1;
      convertedBytes += stat.size;
      console.log(
        `[已转换] ${path.relative(ROOT, rawSpirit)} -> public/assets/spirits/${id}.webp (${formatKb(stat.size)})`,
      );
    } else if (fs.existsSync(dest)) {
      keptCount += 1;
      const stat = fs.statSync(dest);
      console.log(`[保留已有] public/assets/spirits/${id}.webp (${formatKb(stat.size)})`);
    } else {
      missing.push(`${id}.{png,jpg,jpeg,webp}`);
    }
  }

  console.log('\n--- 同步汇总 ---');
  console.log(`已转换: ${convertedCount} 个文件（合计 ${formatKb(convertedBytes)}）`);
  console.log(`保留已有: ${keptCount} 个文件（raw-assets 未提供对应原图，未覆盖/未删除）`);
  if (missing.length > 0) {
    console.log(`待补充 (${missing.length}):`);
    for (const item of missing) {
      console.log(`  - raw-assets/${item}`);
    }
    console.log('提示：将上述原图放入 raw-assets/ 后，重新运行 npm run sync-assets 即可一键压制接入。');
  } else {
    console.log('全部美术资源均已就绪！');
  }
}

main();
