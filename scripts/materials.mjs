import { createHash } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, unlink, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const folders = {
  logo: 'Logo',
  hero: '情境美照',
  about: '診所成立宗旨',
  space: '診所意境照',
  doctors: '醫師簡介',
  certificates: '診所證書',
  devices: '儀器介紹',
  cases: '治療案例',
  stories: 'KOL 美麗如初見證',
  journal: '微整衛教文章',
  visit: '地址和交通、Ａ棟',
  links: '官方外部連結',
};
const fields = ['title', 'subtitle', 'description', 'body', 'image', 'alt', 'url'];
const generatedFile = new RegExp(`^ru-(${Object.keys(folders).join('|')})-[a-f0-9]{16}\\.(jpe?g|png|gif|webp|avif)$`);

// Check each path component, including the manifest and the output directories.
async function checkPath(path, directory = false, optional = false) {
  const stat = await lstat(path).catch(error => {
    if (!optional || error.code !== 'ENOENT') throw error;
  });
  if (!stat) return false;
  if (directory ? !stat.isDirectory() : !stat.isFile()) {
    throw new Error(`${path} 必須是一般${directory ? '資料夾' : '檔案'}，不可使用符號連結`);
  }
  return true;
}

function safeURL(value) {
  if (/^https:\/\//i.test(value) && !/[\s\\\x00-\x1f\x7f]/.test(value) && URL.canParse(value)) {
    const url = new URL(value);
    if (url.hostname && !url.username && !url.password) return url.href;
  }
  if (/^tel:\+?[0-9][0-9.() -]*[0-9](;ext=[0-9]+)?$/i.test(value)) return value.replaceAll(' ', '');
  if (/^mailto:[\w.+-]+@[\w-]+(\.[\w-]+)+$/i.test(value)) return value;
  throw new Error('url 請填完整的 https:// 網址、tel: 電話或 mailto: 信箱');
}

function matchesImage(data, type) {
  const header = data.toString('latin1', 0, 12);
  switch (type) {
    case 'jpg':
    case 'jpeg': return header.startsWith('\xff\xd8\xff');
    case 'png': return header.startsWith('\x89PNG\r\n\x1a\n');
    case 'gif': return /^GIF8[79]a/.test(header);
    case 'webp': return header.startsWith('RIFF') && header.slice(8) === 'WEBP';
    case 'avif': return /^ftypavi[fs]$/.test(header.slice(4));
    default: return false;
  }
}

async function stageImage(dir, id, relativePath, stage, files) {
  const parts = relativePath.split('/');
  if (parts.some(part => !part || part.startsWith('.') || /[\\:\x00-\x1f]/.test(part))) {
    throw new Error('image 請使用區塊資料夾內的相對路徑');
  }
  let path = dir;
  for (const [i, part] of parts.entries()) {
    path = join(path, part);
    await checkPath(path, i < parts.length - 1);
  }
  const ext = extname(path).slice(1).toLowerCase();
  const data = await readFile(path);
  if (!matchesImage(data, ext)) throw new Error(`${relativePath} 格式不符，請用 JPG、PNG、GIF、WebP 或 AVIF`);
  const hash = createHash('sha256').update(data).digest('hex').slice(0, 16);
  const name = `ru-${id}-${hash}.${ext}`;
  if (!files.has(name)) await writeFile(join(stage, name), data);
  files.add(name);
  return `media/${name}`;
}

async function loadSection(dir, id, stage, files) {
  const path = join(dir, 'section.json');
  if (!await checkPath(dir, true, true) || !await checkPath(path, false, true)) return [];
  const input = await readFile(path, 'utf8');
  let manifest;
  try {
    manifest = JSON.parse(input.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error(`${path} 並非有效的 JSON`);
  }
  if (!Array.isArray(manifest?.items)) throw new Error(`${path} 必須包含 items 陣列`);

  const items = [];
  for (const [i, raw] of manifest.items.entries()) {
    try {
      const item = {};
      for (const [key, value] of Object.entries(raw ?? {})) {
        if (!fields.includes(key) || typeof value !== 'string') throw new Error(`無效欄位或格式 ${key}`);
        if (value.trim()) item[key] = value.trim();
      }
      if (!item.title) throw new Error('缺少 title');
      if (['logo', 'hero', 'space'].includes(id) && !item.image) throw new Error('缺少 image');
      if (id === 'links' && !item.url) throw new Error('缺少 url');
      if (item.url) item.url = safeURL(item.url);
      if (item.image) item.image = await stageImage(dir, id, item.image, stage, files);
      items.push(item);
    } catch (error) {
      throw new Error(`${path} 第 ${i + 1} 筆，${error.message}`);
    }
  }
  return items;
}

export async function buildMaterials(root = fileURLToPath(new URL('../', import.meta.url))) {
  const bundle = join(root, '如初本然 官網製作素材包');
  const site = join(root, 'site');
  const media = join(site, 'media');
  await checkPath(bundle, true, true);
  const stage = await mkdtemp(join(root, '.ru-materials-'));
  const sections = {};
  const files = new Set();
  try {
    for (const [id, name] of Object.entries(folders)) {
      sections[id] = await loadSection(join(bundle, name), id, stage, files);
    }
    // Publish only after all 12 manifests and their referenced images pass validation.
    const json = JSON.stringify(sections, null, 2).replaceAll('<', '\\u003c');
    await writeFile(join(stage, 'materials.js'), `window.RUCHU = ${json};\n`);
    for (const dir of [site, media]) {
      if (!await checkPath(dir, true, true)) await mkdir(dir);
    }
    await checkPath(join(site, 'materials.js'), false, true);
    for (const name of files) await rename(join(stage, name), join(media, name));
    await rename(join(stage, 'materials.js'), join(site, 'materials.js'));
    for (const entry of await readdir(media, { withFileTypes: true })) {
      if (entry.isFile() && generatedFile.test(entry.name) && !files.has(entry.name)) {
        await unlink(join(media, entry.name));
      }
    }
    return sections;
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const sections = await buildMaterials();
    console.log(`已整理 ${Object.keys(sections).length} 個區塊，共 ${Object.values(sections).flat().length} 筆素材。`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
