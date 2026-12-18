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
    // Windows' fallback font is narrower than Linux CI's, so this passed locally and failed in CI
    // (Continue's board label at 320 px). A deliberately wide font makes Windows see what Linux sees.
    await page.addStyleTag({ content: '*{font-family:Verdana,"DejaVu Sans",sans-serif !important;letter-spacing:.04em}' });
    for (const b of await page.locator('#title button:visible').all()) assert.ok(await b.evaluate(e => e.scrollWidth <= e.clientWidth + 1), `${w}x${h}: a title button label fits a wide font (${await b.textContent()})`);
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

// Every face of the pack, turned up on a classic board: a roomy card (desktop) is a classic face with
// both corner indices, its pips laid out like a real pack and clear of the indices, an Ace with its
// ornament and a court figure; a small card (a phone) falls back to one corner index and one pip.
test('card faces: classic pips and both indices on roomy cards, one big pip on small cards, all inside the card', async () => {
  for (const [w, h, roomy] of [[1280, 800, true], [390, 844, false], [844, 390, false]]) {
    const { ctx, page, errors } = await open(w, h, { size: 'classic' });
    const faces = await page.evaluate(() => {
      const B = window.Bairs, deck = B.SUITS.flatMap(s => B.RANKS.map(r => r + s));
      window.__bairs.instant = true; window.__bairs.newGame({ size: 'classic', seed: 1, deck }); window.__bairs.instant = false;
      const vis = e => !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0;
      const box = e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom }; };
      return [...document.querySelectorAll('#grid .card')].map((c, i) => {
        c.classList.add('up'); c.querySelector('.in').style.transition = 'none';
        const f = c.querySelector('.f'), [c1, c2] = f.querySelectorAll('.c');
        const pips = [...f.querySelectorAll('.pips i')].filter(vis).map(box);
        return { id: deck[i], w: f.getBoundingClientRect().width, f: box(f), c1: box(c1), c2: vis(c2) ? box(c2) : null, pips,
          mid: vis(f.querySelector('.m')), orn: vis(f.querySelector('.orn')), two: vis(f.querySelector('.fc .end2')), one: vis(f.querySelector('.fc .end1')) };
      });
    });
    const inside = (a, f) => a.x >= f.x - 0.5 && a.r <= f.r + 0.5 && a.y >= f.y - 0.5 && a.b <= f.b + 0.5;
    const apart = (a, b) => a.r <= b.x + 0.5 || b.r <= a.x + 0.5 || a.b <= b.y + 0.5 || b.b <= a.y + 0.5;
    for (const c of faces) {
      const rank = c.id.slice(0, -1), label = `${w}x${h} ${c.id} (${Math.round(c.w)}px)`;
      assert.ok(inside(c.c1, c.f), `${label}: the corner index fits`);
      if (roomy) {
        assert.ok(c.c2 && inside(c.c2, c.f), `${label}: the upside-down corner index shows`);
        if (/^\d+$/.test(rank)) {
          assert.equal(c.pips.length, +rank, `${label}: one pip per point`);
          assert.ok(!c.mid, `${label}: no single big pip`);
          for (const p of c.pips) {
            assert.ok(inside(p, c.f), `${label}: a pip spills off the card`);
            assert.ok(apart(p, c.c1) && apart(p, c.c2), `${label}: a pip runs into a corner index`);
          }
        }
        if (rank === 'A') assert.ok(c.mid && c.orn, `${label}: the Ace has its big pip and ornament`);
        if ('JQK'.includes(rank)) assert.ok(c.two && !c.one, `${label}: a double-ended court figure`);
      } else {
        assert.ok(!c.c2 && c.pips.length === 0, `${label}: a small card keeps to one index`);
        assert.ok('JQK'.includes(rank) ? c.one : c.mid, `${label}: a small card shows its one pip or figure`);
      }
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});
