// Optional browser checks. Use a disposable copy so these never touch real manifests or photos.
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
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

async function swipeLeft(page, target) {
  const cdp = await page.context().newCDPSession(page);
  const { x, y, width, height } = await target.boundingBox();
  try {
    for (const fraction of [.85, .7, .5, .3, .15]) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: fraction === .85 ? 'touchStart' : 'touchMove',
        touchPoints: [{ x: x + width * fraction, y: y + height / 2 }]
      });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await cdp.detach();
  }
}

async function checkCases(page, mobile) {
  const track = page.locator('#cases .case-track');
  const photos = track.locator('button.case-photo[data-read="cases"]');
  const prev = page.locator('.case-prev');
  const next = page.locator('.case-next');
  const reader = page.locator('.reader-modal[open]');
  assert.equal(await photos.locator('img').count(), 5);
  assert.ok(await prev.isDisabled());
  assert.ok(await next.isEnabled());
  await track.evaluate(el => el.scrollIntoView({ block: 'center' }));

  // Keep the drag within one photo so a stray click would open the dialog.
  if (mobile) {
    await track.evaluate(el => {
      el.addEventListener('scrollend', () => { window.swipeDone = true; }, { once: true });
    });
    await swipeLeft(page, photos.first());
    await page.waitForFunction(() => window.swipeDone);
  } else {
    const { x, y, width, height } = await photos.first().boundingBox();
    await page.mouse.move(x + width * .9, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width * .1, y + height / 2, { steps: 8 });
    await page.mouse.up();
  }
  await page.waitForFunction(() => document.querySelector('.case-track').scrollLeft > 20);
  assert.equal(await reader.isVisible(), false);

  // A native fling can skip several photos. Start the zoom check one step from the end.
  for (let step = 0; step < 5; step++) {
    if (await track.evaluate(el => el.scrollWidth - el.clientWidth - el.scrollLeft < 2)) break;
    const left = await track.evaluate(el => el.scrollLeft);
    await next.click();
    await page.waitForFunction(x => document.querySelector('.case-track').scrollLeft > x, left);
  }
  await page.waitForSelector('.case-next:disabled');
  assert.ok(await track.evaluate(el => el.scrollWidth - el.clientWidth - el.scrollLeft < 2));
  await prev.click();
  await page.waitForSelector('.case-next:enabled');
  const selected = photos.nth(3);
  const src = index => photos.nth(index).locator('img').evaluate(img => img.src);
  if (mobile) await selected.tap();
  else await selected.click();
  const image = reader.locator('.reader-image');
  const zoom = reader.locator('.reader-zoom');
  await image.evaluate(img => img.decode());
  assert.equal(await image.evaluate(img => img.src), await src(3));
  const before = await image.boundingBox();
  await zoom.click();
  assert.equal(await zoom.getAttribute('aria-pressed'), 'true');
  assert.ok((await image.boundingBox()).width > before.width);
  if (mobile) {
    const media = reader.locator('.reader-media');
    const start = await media.evaluate(el => el.scrollLeft);
    await swipeLeft(page, media);
    await page.waitForFunction(left => document.querySelector('.reader-media').scrollLeft > left + 15, start);
    assert.equal(await image.evaluate(img => img.src), await src(3));
  }
  await zoom.click();
  assert.equal(await zoom.getAttribute('aria-pressed'), 'false');
  if (mobile) await swipeLeft(page, image);
  else await page.keyboard.press('ArrowRight');
  await page.waitForFunction(url => document.querySelector('.reader-image')?.src === url, await src(4));
  await image.evaluate(img => img.decode());
  await page.keyboard.press('Escape');
  await page.waitForSelector('.case-photo:focus');
  assert.ok(await selected.evaluate(el => el === document.activeElement));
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
  if (width === 1440 || width === 390) await checkCases(page, width === 390);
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

async function checkGuide(width, height) {
  const page = await openPage(width, height, '#treatments');
  assert.equal(await page.locator('[data-requires-material]:visible').count(), 0);
  for (const href of await page.locator('nav a:not([hidden])').evaluateAll(links => links.map(a => a.hash))) {
    assert.ok(await page.locator(href).isVisible(), href);
  }
  for (const [topic,count] of Object.entries({volume:1, lines:2, texture:1, all:3})) {
    await page.locator('[data-filter="' + topic + '"]').click();
    assert.equal(await page.locator('[data-topics]:visible').count(), count);
    assert.equal(await page.locator('[aria-pressed=true]').count(), 1);
  }
  for (const item of await page.locator('[data-topics]').all()) {
    await item.locator('summary').click();
    await item.locator('button').click();
    const message = page.locator('#consult-message');
    assert.ok((await message.inputValue()).includes(await item.locator('.question').innerText()));
    await page.keyboard.press('Escape');
    await item.locator('summary').click();
  }
  await page.locator('#first-visit button').click();
  assert.doesNotMatch(await page.locator('#consult-message').inputValue(), /關於/);
  await page.keyboard.press('Escape');
  for (const faq of await page.locator('#faq details').all()) {
    await faq.locator('summary').click();
    assert.ok(await faq.locator('p').isVisible());
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.close();
  console.log('✓ ' + width + ' 療程篩選、問題帶入、初診、FAQ 與區塊隱藏');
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
  assert.equal(await page.locator('#cases .case-photo img').count(), 1);
  assert.equal(await page.locator('#cases .case-controls').isVisible(), false);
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
  await Promise.all([checkGuide(390,844), checkGuide(1440,900), checkGuide(320,570)]);
  const index = join(copy, 'index.html');
  const html = await readFile(index, 'utf8');
  await writeFile(index, html.replace('<html ', '<html data-show-drafts '));
  await Promise.all([[1440,900],[1280,720],[1024,768],[820,1100],[650,480],[390,844],[375,667],[320,570]]
    .map(([width, height]) => checkPreview(width, height)));
  await writeFile(index, html);
  await checkImport();
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await rm(root, {recursive:true, force:true});
}
