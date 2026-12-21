import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { buildMaterials } from '../scripts/materials.mjs';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const names = {
  logo: 'Logo', hero: '情境美照', about: '診所成立宗旨', space: '診所意境照',
  doctors: '醫師簡介', certificates: '診所證書', devices: '儀器介紹', cases: '治療案例',
  stories: 'KOL 美麗如初見證', journal: '微整衛教文章', visit: '地址和交通、Ａ棟', links: '官方外部連結',
};

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'ru-materials-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = id => join(root, '如初本然 官網製作素材包', names[id]);
  for (const id of Object.keys(names)) await mkdir(dir(id), { recursive: true });
  const save = (id, ...items) => writeFile(join(dir(id), 'section.json'), JSON.stringify({ items }));
  const site = join(root, 'site');
  const script = () => readFile(join(site, 'materials.js'), 'utf8');
  const build = () => buildMaterials(root);
  return { dir, site, save, script, build };
}

test('空資料夾和未列入清單的檔案都不會公開', async t => {
  const { build, dir, site, script } = await fixture(t);
  await writeFile(join(dir('cases'), '私人照片.png'), png);
  const result = await build();
  assert.deepEqual(result, Object.fromEntries(Object.keys(names).map(id => [id, []])));
  assert.equal(await script(), `window.RUCHU = ${JSON.stringify(result, null, 2)};\n`);
  assert.deepEqual(await readdir(join(site, 'media')), []);
});

test('正確對應 12 個區塊並維持順序，圖檔換名複製，文字保留換行', async t => {
  const { build, dir, save, site, script } = await fixture(t);
  for (const [id, name] of Object.entries(names)) {
    await mkdir(join(dir(id), '相片'));
    await writeFile(join(dir(id), '相片', '圖 一.PNG'), png);
    await save(id, { title: name, image: '相片/圖 一.PNG', alt: '替代文字' });
  }
  await save('links',
    { title: names.links, url: 'https://example.org/book' },
    { title: '電話', url: 'tel:+886 2 0000 0000' },
    { title: '信箱', url: 'mailto:clinic@example.org' });
  await save('journal', { title: names.journal, body: '首段\n</script>' });
  const result = await build();
  for (const [id, name] of Object.entries(names)) {
    const item = result[id][0];
    assert.equal(item.title, name);
    if (['links', 'journal'].includes(id)) continue;
    assert.ok(item.image.startsWith(`media/ru-${id}-`));
    assert.deepEqual(await readFile(join(site, item.image)), png);
    assert.equal(item.alt, '替代文字');
  }
  assert.deepEqual(result.links.map(item => item.url), ['https://example.org/book', 'tel:+886200000000', 'mailto:clinic@example.org']);
  const data = await script();
  assert.doesNotMatch(data, /圖 一|<\/script>/);
  assert.deepEqual(JSON.parse(data.slice('window.RUCHU = '.length, -2)), result);
});

test('清單錯誤不影響前次輸出，撤下後只清理過期的產物', async t => {
  const { build, dir, save, site, script } = await fixture(t);
  await writeFile(join(dir('cases'), '案例.png'), png);
  await save('cases', { title: '範例', image: '案例.png' });
  const result = await build();
  await writeFile(join(site, 'media', 'keep.png'), png);
  const previous = await script();
  await save('cases');
  await save('links', { title: '錯誤網址', url: 'javascript:alert(1)' });
  await assert.rejects(build(), /官方外部連結.*第 1 筆.*url/);
  assert.equal(await script(), previous);
  assert.deepEqual(await readFile(join(site, result.cases[0].image)), png);
  await save('links');
  await build();
  assert.deepEqual(await readdir(join(site, 'media')), ['keep.png']);
  assert.deepEqual(await readFile(join(dir('cases'), '案例.png')), png);
});

test('拒絕無效的清單、欄位、網址和偽裝的圖片', async t => {
  const { build, dir, save } = await fixture(t);
  await writeFile(join(dir('about'), 'section.json'), '[]');
  await assert.rejects(build(), /items/);
  for (const item of [{ title: ' ' }, { title: '名稱', body: 42 }, { title: '名稱', typo: 'x' }]) {
    await save('about', item);
    await assert.rejects(build(), /第 1 筆/);
  }
  await save('about');
  for (const url of ['', 'file:///etc/', 'data:text/html,hi', '//example.org', 'http://example.org', 'https://a@b.org', 'mailto:x@y.z?bcc=a@b.c', 'tel:0123\n456']) {
    await save('links', { title: '測試', url });
    await assert.rejects(build(), /url/);
  }
  await save('links');
  await save('hero', { title: '主圖' });
  await assert.rejects(build(), /缺少 image/);
  await writeFile(join(dir('hero'), '偽裝.png'), '<svg></svg>');
  await save('hero', { title: '主圖', image: '偽裝.png' });
  await assert.rejects(build(), /格式不符/);
});

test('拒絕越界讀取與圖片、資料夾及清單的符號連結', async t => {
  const { build, dir, save } = await fixture(t);
  const source = join(dir('cases'), '私人.png');
  await writeFile(source, png);
  await symlink(source, join(dir('hero'), '影像.png'));
  await symlink(dir('cases'), join(dir('hero'), '相簿'));
  for (const image of ['../治療案例/私人.png', source, '影像.png', '相簿/私人.png', 'C:\\私人.png']) {
    await save('hero', { title: '主圖', image });
    await assert.rejects(build(), /相對路徑|符號連結/);
  }
  await save('hero');
  await symlink(join(dir('hero'), 'section.json'), join(dir('logo'), 'section.json'));
  await assert.rejects(build(), /符號連結/);
});
