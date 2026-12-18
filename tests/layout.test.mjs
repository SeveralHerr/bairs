// The board fits every screen for every size (16, 24, 36 and 52 cards): phones upright and sideways,
// a small phone, tablets and desktops, also with the web fonts blocked. Cards never overlap, stay on the
// table and clear of the score boxes, message and buttons, and are big enough to read; the last row is
// centred. Phone landscape puts the score boxes and buttons in columns beside the table.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const SIZES = ['easy', 'medium', 'hard', 'classic'];
const PORTRAIT = [[320, 568], [360, 640], [390, 844], [430, 932]];
const LANDSCAPE = [[667, 375], [844, 390], [932, 430]];
const BIG = [[1280, 800], [768, 1024], [1024, 768], [1920, 1080]];
let browser, site;

before(async () => { site = await serve(); browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH }); });
after(async () => { await browser.close(); site.close(); });

async function open(width, height, { size = 'medium', noFonts = false } = {}) {
  const mobile = width < 768 || height < 600;
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // no web fonts: an offline first visit, or a CI box whose fallback font is wider than Jersey 10
  if (noFonts) await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(() => localStorage.setItem('bairs-v1', JSON.stringify({ seen: { flip: 1, match: 1, miss: 1, win: 1 } })));
  await page.goto(site.url);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(s => { window.__bairs.instant = true; window.__bairs.newGame({ size: s, seed: 4 }); window.__bairs.instant = false; }, size);
  // one card up, so a face shows too
  await page.evaluate(() => window.__bairs.act({ type: 'flip', i: 0 }));
  await page.waitForTimeout(450);
  return { ctx, page, errors };
}
const rect = (page, sel) => page.locator(sel).first().evaluate(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; });
const sideLayout = page => page.evaluate(() => matchMedia('(min-aspect-ratio:5/3) and (max-height:540px)').matches);
const apart = (a, b) => a.r <= b.x + 1 || b.r <= a.x + 1 || a.b <= b.y + 1 || b.b <= a.y + 1;

async function check(page, w, h, label) {
  const grid = await rect(page, '#grid');
  const cards = await page.$$eval('#grid .card', es => es.map(c => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; }));
  assert.ok(cards.length >= 16, label);
  for (const c of cards) {
    assert.ok(c.x >= grid.x - 1 && c.r <= grid.r + 1 && c.y >= grid.y - 1 && c.b <= grid.b + 1, `${label}: a card spills off the table (${JSON.stringify([c, grid])})`);
    assert.ok(c.w >= 30, `${label}: cards too small to read (${c.w}px)`);
  }
  for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) assert.ok(apart(cards[i], cards[j]), `${label}: cards ${i} and ${j} overlap`);
  // the last row is centred on the table
  const lastY = Math.max(...cards.map(c => c.y)), last = cards.filter(c => Math.abs(c.y - lastY) < 1);
  const mid = (Math.min(...last.map(c => c.x)) + Math.max(...last.map(c => c.r))) / 2;
  assert.ok(Math.abs(mid - (grid.x + grid.w / 2)) <= 2, `${label}: the last row is centred (${mid} vs ${grid.x + grid.w / 2})`);
  // the board uses the room it has: it fills the table's width or its height
  const bw = Math.max(...cards.map(c => c.r)) - Math.min(...cards.map(c => c.x)), bh = Math.max(...cards.map(c => c.b)) - Math.min(...cards.map(c => c.y));
  assert.ok(bw >= grid.w * 0.8 || bh >= grid.h * 0.8 || cards[0].w >= 129, `${label}: the board is too small for the table (${bw}x${bh} in ${grid.w}x${grid.h})`);
  const header = await rect(page, 'header'), footer = await rect(page, 'footer'), msg = await rect(page, '#msg');
  for (const c of cards) for (const [n, o] of [['score boxes', header], ['buttons', footer], ['message', msg]]) assert.ok(apart(c, o), `${label}: a card runs under the ${n}`);
  assert.ok(msg.x >= 0 && msg.r <= w + 0.5 && msg.b <= h + 0.5, `${label}: the message is on screen`);
  assert.ok(await page.locator('#say').evaluate(e => e.scrollWidth <= e.clientWidth + 1), `${label}: the message fits its line`);
  for (const id of ['#newBtn', '#optBtn']) {
    const r = await rect(page, id);
    assert.ok(r.x >= 0 && r.y >= 0 && r.r <= w && r.b <= h, `${label}: ${id} is on screen`);
    assert.ok(r.w >= 44 && r.h >= 44, `${label}: ${id} is a comfortable tap target (${r.w}x${r.h})`);
    assert.ok(await page.locator(id).evaluate(e => e.scrollWidth <= e.clientWidth), `${label}: ${id} label fits`);
  }
  for (const id of ['#turnB', '#pairB']) {
    const r = await rect(page, id);
    assert.ok(r.x >= 0 && r.y >= 0 && r.r <= w && r.b <= h, `${label}: ${id} is on screen`);
    assert.ok(await page.locator(`${id} b`).evaluate(e => e.scrollWidth <= e.clientWidth), `${label}: ${id} number fits`);
  }
  // the face-up card's corner index fits on the card
  const face = await page.locator('#grid .card.up .c').first().evaluate(e => { const r = e.getBoundingClientRect(), p = e.closest('.f').getBoundingClientRect(); return r.right <= p.right && r.bottom <= p.bottom; });
  assert.ok(face, `${label}: the corner index fits on the card`);
}

test('phones held upright fit every board size', async () => {
  for (const [w, h] of PORTRAIT) for (const size of SIZES) {
    const { ctx, page, errors } = await open(w, h, { size });
    assert.ok(!(await sideLayout(page)));
    await check(page, w, h, `${w}x${h} ${size}`);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('phones held sideways put the score boxes left and the buttons right, for every board size', async () => {
  for (const [w, h] of LANDSCAPE) for (const size of SIZES) {
    const { ctx, page, errors } = await open(w, h, { size });
    assert.ok(await sideLayout(page));
    const table = await rect(page, '#table'), header = await rect(page, 'header'), footer = await rect(page, 'footer');
    assert.ok(header.r <= table.x + 1 && footer.x >= table.r - 1, 'header and footer sit beside the table');
    await check(page, w, h, `${w}x${h} ${size}`);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('tablets and desktops fit every board size', async () => {
  for (const [w, h] of BIG) for (const size of SIZES) {
    const { ctx, page, errors } = await open(w, h, { size });
    await check(page, w, h, `${w}x${h} ${size}`);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('with no web fonts (offline, or a wider fallback font) every phone still fits and every label fits', async () => {
  for (const [w, h] of [[320, 568], [390, 844], [844, 390], [1280, 800]]) for (const size of ['easy', 'classic']) {
    const { ctx, page, errors } = await open(w, h, { size, noFonts: true });
    assert.ok(await page.evaluate(() => ![...document.fonts].some(f => f.status === 'loaded')), 'the web fonts are really blocked');
    await check(page, w, h, `${w}x${h} ${size} no web fonts`);
    // the title and Options panels fit too
    await page.keyboard.press('Escape');
    for (const sel of ['#title .panel']) {
      const r = await rect(page, sel);
      assert.ok(r.y >= 0 && r.b <= h + 0.5, `${w}x${h}: ${sel} fits on screen`);
      for (const b of await page.locator('#title button:visible').all()) assert.ok(await b.evaluate(e => e.scrollWidth <= e.clientWidth + 1), `${w}x${h}: a title button label fits`);
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('the board follows the screen when it turns', async () => {
  const { ctx, page, errors } = await open(390, 844, { size: 'classic' });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(500);
  assert.ok(await sideLayout(page));
  await check(page, 844, 390, 'turned to landscape');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await check(page, 390, 844, 'turned back');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the win screen and title fit a small phone held either way', async () => {
  for (const [w, h] of [[320, 568], [844, 390], [667, 375]]) {
    const { ctx, page, errors } = await open(w, h, { size: 'easy' });
    await page.evaluate(() => { const s = window.__bairs.state(), by = {}; s.cards.forEach((c, i) => { if (c.at !== 'taken') (by[c.id.slice(0, -1)] ||= []).push(i); }); if (s.up.length) window.__bairs.act({ type: 'flip', i: by[s.cards[s.up[0]].id.slice(0, -1)].find(i => i !== s.up[0]) }); });
    for (let k = 0; k < 20; k++) {
      const done = await page.evaluate(() => { const s = window.__bairs.state(); if (s.won) return true; const by = {}; s.cards.forEach((c, i) => { if (c.at === 'down') (by[c.id.slice(0, -1)] ||= []).push(i); }); const g = Object.values(by).find(g => g.length >= 2); window.__bairs.act({ type: 'flip', i: g[0] }); window.__bairs.act({ type: 'flip', i: g[1] }); return false; });
      if (done) break;
    }
    await page.waitForSelector('#winOv:not([hidden])', { timeout: 5000 });
    const r = await rect(page, '#winOv .panel');
    assert.ok(r.y >= 0 && r.b <= h + 0.5 && r.x >= 0 && r.r <= w + 0.5, `${w}x${h}: the win panel fits`);
    await page.click('#sizeBtn');
    const t = await rect(page, '#title .panel');
    assert.ok(t.y >= 0 && t.b <= h + 0.5, `${w}x${h}: the title fits`);
    assert.ok(await page.locator('#title .panel').evaluate(e => e.scrollHeight <= e.clientHeight + 1), `${w}x${h}: the title needs no scrolling`);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});
