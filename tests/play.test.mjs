// Plays the game in a browser: a new board from the title, pairs taken and misses turned back (by
// themselves, by a tap anywhere, by turning up a third card), a whole game to the win screen with the
// best score kept, resuming a saved game, the remembered board size, the keyboard, How to play, and
// saves tampered with by another page on the shared origin.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';
import '../engine.js';

const B = globalThis.Bairs;
let URL, site; // served over http: see serve.mjs
const KEY = 'bairs-v1';
const SEEN = { flip: 1, match: 1, miss: 1, win: 1 };
let browser;

before(async () => { site = await serve(); URL = site.url; browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH }); });
after(async () => { await browser.close(); site.close(); });

async function open({ width = 1280, height = 800, mobile = false, saved } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  // no first-time tips, so the tests don't wait on them; seeded only while no save exists, so a reload
  // keeps what the test saved
  await page.addInitScript(([k, v]) => { if (localStorage.getItem(k) === null) localStorage.setItem(k, v); },
    [KEY, JSON.stringify(saved || { seen: SEEN })]);
  await page.goto(URL);
  await page.waitForFunction(() => !!window.__bairs);
  return { ctx, page, errors };
}
const state = page => page.evaluate(() => window.__bairs.state());
const idle = page => page.waitForFunction(() => !window.__bairs.busy, null, { timeout: 10000 });
const text = (page, sel) => page.locator(sel).textContent();
const card = i => `#grid .card[data-i="${i}"]`;
// An easy board with each pair side by side: 0+1 are Aces, 2+3 Aces, 4+5 Twos ... (index = position)
const PAIRED = B.RANKS.slice(0, 4).flatMap(r => B.SUITS.map(s => r + s));
const newBoard = (page, o) => page.evaluate(o => window.__bairs.newGame(o), o);
// indices of each rank's cards, read from the live state
const byRank = s => { const by = {}; s.cards.forEach((c, i) => (by[c.id.slice(0, -1)] ||= []).push(i)); return Object.values(by); };

test('Play deals a face-down medium board with two score boxes and nothing a real player would not see', async () => {
  const { ctx, page, errors } = await open();
  assert.ok(await page.locator('#title').isVisible());
  assert.ok(await page.locator('#contBtn').isHidden(), 'nothing to continue yet');
  assert.ok(await page.locator('#app').evaluate(e => e.classList.contains('fresh')), 'no empty 0/0 score boxes behind the first title');
  assert.match(await page.locator('#sizeSeg [data-size="medium"]').getAttribute('class'), /\bon\b/, 'Medium is the default');
  await page.click('#playBtn');
  assert.ok(await page.locator('#title').isHidden());
  assert.ok(!(await page.locator('#app').evaluate(e => e.classList.contains('fresh'))), 'the score boxes come in with the game');
  const s = await state(page);
  assert.equal(s.size, 'medium');
  assert.equal(s.cards.length, 24);
  assert.equal(await page.locator('#grid .card').count(), 24);
  assert.equal(await page.locator('#grid .card.up').count(), 0, 'every card starts face down');
  assert.equal(await page.locator('header .box').count(), 2, 'two score boxes, like the siblings');
  assert.equal(await text(page, '#pairs'), '0/12');
  assert.equal(await text(page, '#turns'), '0');
  assert.doesNotMatch(await page.locator('#app').innerText(), /%|hint|peek|odds|seen before/i);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('real clicks: a pair is taken and flies to the pile, a miss turns back by itself', async () => {
  const { ctx, page, errors } = await open();
  await newBoard(page, { size: 'easy', deck: PAIRED });
  await page.click(card(0));
  assert.match(await page.locator(card(0)).getAttribute('class'), /\bup\b/);
  assert.equal((await state(page)).turns, 0, 'one card is half a turn');
  assert.match(await text(page, '#say'), /find another/i);
  await page.click(card(1));
  await idle(page);
  let s = await state(page);
  assert.equal(s.turns, 1);
  assert.equal(s.taken, 2);
  assert.match(await page.locator(card(0)).getAttribute('class'), /\btaken\b/);
  assert.equal(await text(page, '#pairs'), '1/8');
  // a miss: an Ace and a Two stay up, then turn back after a moment
  await page.click(card(2));
  await page.click(card(4));
  s = await state(page);
  assert.deepEqual(s.up, [2, 4]);
  assert.equal(B.pending(s).type, 'hide');
  assert.match(await page.locator(card(4)).getAttribute('class'), /\bmiss\b/);
  assert.match(await text(page, '#say'), /No pair/);
  await page.waitForFunction(() => window.__bairs.state().up.length === 0, null, { timeout: 3000 });
  assert.equal(await page.locator('#grid .card.up:not(.taken)').count(), 0);
  assert.equal((await state(page)).turns, 2);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a tap anywhere turns a miss back at once, and turning up a third card turns the two back first', async () => {
  const { ctx, page, errors } = await open({ width: 390, height: 844, mobile: true });
  await newBoard(page, { size: 'easy', deck: PAIRED });
  await page.locator(card(0)).tap();
  await page.locator(card(4)).tap();
  assert.equal((await state(page)).up.length, 2);
  await page.mouse.click(195, 70); // the score boxes, well away from the cards
  assert.equal((await state(page)).up.length, 0, 'tap anywhere hides');
  // third card
  await page.locator(card(0)).tap();
  await page.locator(card(4)).tap();
  await page.locator(card(8)).tap();
  const s = await state(page);
  assert.deepEqual(s.up, [8], 'the miss went down and the third card is up');
  assert.equal(s.cards[0].at, 'down');
  assert.equal(s.turns, 2);
  // tapping one of the two shown cards only turns them back
  await page.locator(card(12)).tap(); // 8 is a Three, 12 a Four: a miss
  assert.deepEqual((await state(page)).up, [8, 12]);
  await page.locator(card(12)).tap();
  assert.deepEqual((await state(page)).up, [], 'a shown card turns back, not up again');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a whole game: the win screen counts up, gives stars, and keeps the best for that board', async () => {
  const { ctx, page, errors } = await open();
  await newBoard(page, { size: 'easy', seed: 3 });
  for (const ix of byRank(await state(page))) for (const i of [ix[0], ix[1], ix[2], ix[3]]) await page.evaluate(i => window.__bairs.act({ type: 'flip', i }), i);
  await page.waitForSelector('#winOv:not([hidden])', { timeout: 8000 });
  await idle(page);
  const s = await state(page);
  assert.equal(B.pending(s).type, 'won');
  assert.equal(s.turns, 8);
  await page.waitForTimeout(1500); // the count-up
  assert.equal(await text(page, '#wTurns'), '8');
  assert.equal(await page.locator('#stars svg.on').count(), B.stars(s));
  assert.match(await text(page, '#winBest'), /Best on Easy: 8 turns/);
  const best = JSON.parse(await page.evaluate(k => localStorage.getItem(k), KEY)).best;
  assert.equal(best.easy.turns, 8);
  assert.ok(best.easy.ms >= 0);
  // the title shows it, and Play again deals the same size
  await page.click('#againBtn');
  assert.ok(await page.locator('#winOv').isHidden());
  const t = await state(page);
  assert.equal(t.size, 'easy');
  assert.equal(t.turns, 0);
  await page.keyboard.press('Escape');
  assert.match(await text(page, '#sizeSeg [data-size="easy"] .rec'), /best 8/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a worse game keeps the old best; a better one flashes New best', async () => {
  const { ctx, page, errors } = await open({ saved: { seen: SEEN, best: { easy: { turns: 9, ms: 1 } } } });
  await newBoard(page, { size: 'easy', deck: PAIRED });
  for (let i = 0; i < 16; i++) await page.evaluate(i => window.__bairs.act({ type: 'flip', i }), i);
  await page.waitForSelector('#winOv:not([hidden])', { timeout: 8000 });
  assert.ok(await page.locator('#nbT').isVisible(), 'fewer turns than 9: a new best');
  assert.ok(await page.locator('#nbM').isHidden(), 'slower than 1 ms: no time record');
  assert.match(await text(page, '#winBest'), /Best on Easy: 8 turns · 0:00 \(was 9 · 0:00\)/, 'the old best is shown beside the new one');
  const best = JSON.parse(await page.evaluate(k => localStorage.getItem(k), KEY)).best;
  assert.deepEqual(best.easy, { turns: 8, ms: 1 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a game in progress is saved and resumes after a reload, the miss still showing', async () => {
  const { ctx, page, errors } = await open();
  await newBoard(page, { size: 'easy', deck: PAIRED });
  await page.click(card(0)); await page.click(card(1)); await idle(page);
  await page.evaluate(() => { window.__bairs.act({ type: 'flip', i: 2 }); window.__bairs.act({ type: 'flip', i: 4 }); });
  const before = await state(page);
  await page.reload();
  await page.waitForFunction(() => !!window.__bairs);
  assert.ok(await page.locator('#contBtn').isVisible(), 'Continue is offered');
  assert.equal(await text(page, '#contRec'), 'Easy · 1/8 pairs', 'Continue names the board and how far along it is');
  assert.deepEqual(await state(page), before, 'the saved state is the one that was playing');
  await page.click('#contBtn');
  assert.ok(await page.locator('#title').isHidden());
  assert.equal(await page.locator('#grid .card.taken').count(), 2);
  assert.equal(await page.locator('#grid .card.up:not(.taken)').count(), 2, 'the miss is still up');
  assert.equal(await text(page, '#pairs'), '1/8');
  await page.waitForFunction(() => window.__bairs.state().up.length === 0, null, { timeout: 3000 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the board size on the title is remembered and used, and 1-4 pick it from the keyboard', async () => {
  const { ctx, page, errors } = await open();
  await page.click('#sizeSeg [data-size="hard"]');
  await page.reload();
  assert.match(await page.locator('#sizeSeg [data-size="hard"]').getAttribute('class'), /\bon\b/);
  await page.keyboard.press('4');
  assert.match(await page.locator('#sizeSeg [data-size="classic"]').getAttribute('class'), /\bon\b/);
  await page.click('#playBtn');
  assert.equal((await state(page)).cards.length, 52);
  assert.equal(await page.locator('#grid .card').count(), 52);
  assert.equal(JSON.parse(await page.evaluate(k => localStorage.getItem(k), KEY)).prefs.size, 'classic');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('keyboard only: arrows move the ring, Space turns cards and dismisses a miss, N asks, Esc is the menu', async () => {
  const { ctx, page, errors } = await open();
  await page.keyboard.press('Enter'); // Play has the focus
  assert.ok(await page.locator('#title').isHidden());
  await page.evaluate(d => window.__bairs.newGame({ size: 'easy', deck: d }), PAIRED);
  await page.keyboard.press('ArrowRight'); // shows the ring on the first card
  assert.equal(await page.locator('#grid .card.kf').getAttribute('data-i'), '0');
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('#grid .card.kf').getAttribute('data-i'), '1');
  await page.keyboard.press('Space');
  assert.equal((await state(page)).taken, 2, 'two Aces taken with the keyboard');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('Space'); // card 2, an Ace
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Space'); // card 4, a Two
  assert.equal((await state(page)).up.length, 2);
  await page.keyboard.press('Space'); // the ring is on a shown card: it turns the miss back
  assert.equal((await state(page)).up.length, 0);
  await page.keyboard.press('n');
  assert.ok(await page.locator('#askOv').isVisible(), 'a game in progress: New game asks first');
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#askOv').isHidden());
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#title').isVisible(), 'Esc opens the menu');
  assert.ok(await page.locator('#contBtn').isVisible());
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#title').isHidden(), 'and Esc goes back to the game');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('How to play names the classic game, shows a pair and a non-pair, and marks the house rules', async () => {
  const { ctx, page, errors } = await open();
  await page.click('#helpBtn');
  assert.ok(await page.locator('#helpOv').isVisible());
  const body = await text(page, '#helpBody');
  for (const w of ['Concentration', 'Pairs', 'Memory', 'same rank', 'Not a pair']) assert.ok(body.includes(w), w);
  assert.equal(await page.locator('#helpBody .card').count(), 6);
  assert.equal(await page.locator('#helpBody .house').count(), 3);
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#helpOv').isHidden());
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the clock runs while you play and stops while Options is open', async () => {
  const { ctx, page, errors } = await open();
  await newBoard(page, { size: 'easy', deck: PAIRED });
  await page.click(card(0));
  await page.waitForTimeout(1300);
  const t1 = await page.evaluate(() => window.__bairs.ms);
  assert.ok(t1 > 900, `the clock runs (${t1})`);
  await page.click('#optBtn');
  const t2 = await page.evaluate(() => window.__bairs.ms);
  await page.waitForTimeout(1200);
  const t3 = await page.evaluate(() => window.__bairs.ms);
  assert.ok(t3 - t2 < 300, `paused in Options (${t3 - t2} ms)`);
  assert.match(await page.locator('#clock').getAttribute('class'), /paused/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// A saved game a few turns in, as the engine makes it, for the tamper tests below.
function savedGame() {
  let s = B.newGame({ size: 'easy', deck: PAIRED });
  for (const i of [0, 1, 2, 4]) s = B.act(s, { type: 'flip', i }).state;
  s = B.act(s, { type: 'hide' }).state;
  return { S: s, ms: 5000, prefs: { mv: 80, sv: 80, size: 'easy' }, seen: SEEN, best: {} };
}
const XSS = '<img src=x onerror=pwned()>';
async function openTampered(saved) {
  const o = await open({ saved });
  await o.page.addInitScript(() => { window.pwned = () => { window.__pwned = true; }; });
  await o.page.reload(); // the init script above runs from here on; the save stays as written
  await o.page.waitForFunction(() => !!window.__bairs);
  return o;
}

test('an untouched save resumes: the tamper tests below start from a good one', async () => {
  const { ctx, page, errors } = await openTampered(savedGame());
  assert.ok(await page.locator('#contBtn').isVisible());
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a tampered save (a card listed as up that is face down, a made-up card, script in an id) loads to a fresh title', async () => {
  for (const tamper of [s => { s.S.up = [6]; }, s => { s.S.cards[3].id = 'ZZ'; }, s => { s.S.cards[3].id = XSS; },
    s => { s.S.cards[5].at = 'taken'; s.S.taken = 3; }, s => { s.S.size = XSS; }, s => { s.S = 'x'; }, s => { s.S.cards.pop(); }]) {
    const saved = savedGame(); tamper(saved);
    const { ctx, page, errors } = await openTampered(saved);
    assert.ok(await page.locator('#title').isVisible());
    assert.ok(await page.locator('#contBtn').isHidden(), 'nothing to continue');
    await page.click('#playBtn');
    assert.equal((await state(page)).turns, 0, 'a fresh game');
    assert.equal(await page.locator('#app img').count(), 0);
    assert.equal(await page.evaluate(() => window.__pwned || false), false);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('script or junk in the saved prefs, tips or best scores never runs and is dropped', async () => {
  const saved = savedGame();
  saved.prefs = { mv: XSS, sv: 1e9, size: XSS }; saved.seen = { [XSS]: 1, flip: 1 }; saved.best = { easy: { turns: XSS, ms: 1 }, [XSS]: { turns: 1, ms: 1 }, medium: { turns: 12, ms: 60000 } };
  saved.ms = XSS;
  const { ctx, page, errors } = await openTampered(saved);
  const p = await page.evaluate(() => [window.__bairs.prefs, window.__bairs.seen, window.__bairs.best, window.__bairs.ms]);
  assert.deepEqual(p, [{ mv: 80, sv: 80, size: 'medium' }, { flip: 1 }, { medium: { turns: 12, ms: 60000 } }, 0]);
  assert.match(await text(page, '#sizeSeg [data-size="medium"] .rec'), /best 12/);
  await page.click('#contBtn');
  assert.equal(await page.evaluate(() => window.__pwned || false), false);
  assert.equal(await page.locator('img').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});
