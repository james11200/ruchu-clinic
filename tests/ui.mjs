// Optional browser checks. Use a disposable copy so these never touch real manifests or photos.
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildMaterials } from '../scripts/materials.mjs';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const root = await mkdtemp(join(tmpdir(), 'ruchu-ui-'));
const src = fileURLToPath(new URL('../site/', import.meta.url));
const copy = join(root, 'site');
const home = pathToFileURL(join(copy, 'index.html')).href;
const errors = [];
let browser;

async function openPage(width, height, hash = '') {
  const page = await browser.newPage({
    viewport: { width, height }, reducedMotion: 'reduce', hasTouch: width < 700, isMobile: width < 700
  });
  page.setDefaultTimeout(3500);
  page.on('pageerror', error => errors.push(error.message));
  page.on('requestfailed', request => errors.push(request.url()));
  await page.goto(home + hash);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map(image => {
      image.loading = 'eager';
      return image.decode();
    }));
  });
  assert.equal(await page.locator('[data-section]').count(), 12);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  return page;
}

async function checkPreview(width, height) {
  const page = await openPage(width, height);
  const one = selector => page.locator(selector).first();
  const click = selector => one(selector).click();
  const esc = () => page.keyboard.press('Escape');
  for (const expected of ['02','03','01']) {
    await click('.next');
    assert.equal(await one('.current').innerText(), expected);
    assert.equal(await page.locator('.hero-art .active').count(), 1);
    const heading = await one('h1').boundingBox();
    const controls = await one('.hero-bottom').boundingBox();
    assert.ok(heading.y > 72 && heading.y + heading.height < controls.y);
  }
  await page.keyboard.press('ArrowLeft');
  assert.equal(await one('.current').innerText(), '03');
  await click('.next');
  await click('.explore');
  assert.ok(page.url().endsWith('#about'));
  await click('.photo');
  await page.keyboard.press('ArrowRight');
  assert.equal(await one('.reader-count').textContent(), '02  /  02');
  await esc();
  await page.waitForSelector('.photo:focus');
  for (const dest of ['doctors', 'devices', 'certificates']) {
    await click('.menu-open');
    await click('#menu a[href="#' + dest + '"]');
    assert.equal(await one('#menu').isVisible(), false);
    assert.equal(await one('#' + dest + '-body').isVisible(), true);
    assert.ok(page.url().endsWith('#' + dest));
    const position = await one('#' + dest).boundingBox();
    assert.ok(position.y >= 68 && position.y < height, JSON.stringify({ width, dest, position }));
    await click('#' + dest + ' .chapter');
    assert.equal(await one('#' + dest + '-body').isVisible(), false);
  }
  for (const id of ['about','cases','stories','journal']) {
    await click('[data-read="' + id + '"]');
    assert.ok(await one('.reader-title').innerText());
    if (id === 'journal') {
      await click('.reader-next');
      assert.equal(await one('.reader-title').innerText(), await page.locator('.article-row span').nth(1).innerText());
    }
    await esc();
  }
  await click('.mast .book');
  assert.equal(await one('.consult-link').isVisible(), false);
  await click('.consult-options input');
  assert.match(await one('#consult-message').inputValue(), /初診流程/);
  // Avoid modifying the system clipboard.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.copied = text; } } });
  });
  await click('.consult-copy');
  assert.equal(await page.evaluate(() => window.copied), await one('#consult-message').inputValue());
  await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw Error(); }; });
  await click('.consult-copy');
  await page.waitForSelector('#consult-message:focus');
  assert.match(await one('.consult-status').innerText(), /手動複製/);
  await esc();
  await page.waitForSelector('.mast .book:focus');
  await click('.copyright a');
  assert.ok(page.url().endsWith('#hero'));
  await page.close();
  console.log('✓ ' + width + ' × ' + height + ' 首頁、選單、章節、閱讀器、預約與焦點');
}

async function checkImport() {
  const folders = {
    logo: 'Logo', hero: '情境美照', about: '診所成立宗旨', space: '診所意境照',
    doctors: '醫師簡介', devices: '儀器介紹', certificates: '診所證書', cases: '治療案例',
    stories: 'KOL 美麗如初見證', journal: '微整衛教文章', visit: '地址和交通、Ａ棟', links: '官方外部連結'
  };
  for (const [id, name] of Object.entries(folders)) {
    const dir = join(root, '如初本然 官網製作素材包', name);
    await mkdir(dir, { recursive: true });
    const item = { title: name, body: '兩段文字\n第二段 <b>純文字</b>' };
    if (['logo','hero','space','doctors','cases'].includes(id)) {
      item.image = '圖.webp';
      await cp(join(copy, 'assets', 'botanical.webp'), join(dir, item.image));
    }
    if (id === 'links') item.url = 'https://example.org/booking';
    await writeFile(join(dir, 'section.json'), JSON.stringify({items:[item]}));
  }
  await buildMaterials(root);
  const page = await openPage(390, 844, '#doctors');
  assert.equal(await page.locator('.brand-custom').count(), 3);
  assert.equal(await page.locator('.demo-info').count(), 0);
  assert.equal(await page.locator('.care-photo .portrait').getAttribute('alt'), folders.doctors);
  assert.equal(await page.locator('h1').innerText(), folders.hero);
  assert.equal(await page.locator('.controls').isVisible(), false);
  assert.equal(await page.locator('#doctors-body').isVisible(), true);
  for (const id of ['devices','certificates']) await page.locator('#' + id + ' .chapter').click();
  for (const id of ['about','space','doctors','devices','certificates','cases','stories','journal','visit']) {
    await page.locator('[data-read="' + id + '"]').click();
    assert.equal(await page.locator('.reader-title').innerText(), folders[id]);
    assert.match(await page.locator('.reader-body').textContent(), /<b>純文字<\/b>/);
    assert.equal(await page.locator('.reader-footer').isVisible(), false);
    await page.locator('.reader-close').click();
  }
  await page.locator('.mast .book').click();
  for (const selector of ['.consult-link','.link-items a']) {
    assert.equal(await page.locator(selector).getAttribute('href'), 'https://example.org/booking');
  }
  await page.close();
  console.log('✓ 12 個資料夾全數換成測試素材，單張輪播、連結和純文字呈現');
}

try {
  await cp(src, copy, {recursive:true, filter:path => !['media','materials.js'].includes(basename(path))});
  await buildMaterials(root);
  browser = await chromium.launch({channel:'chrome', headless:true});
  await Promise.all([[1440,900],[1280,720],[1024,768],[820,1100],[650,480],[390,844],[375,667],[320,570]]
    .map(([width, height]) => checkPreview(width, height)));
  await checkImport();
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await rm(root, {recursive:true, force:true});
}
