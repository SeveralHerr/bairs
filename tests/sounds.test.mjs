// Checks the sound effects embedded in index.html (Kenney CC0, built by scripts/sounds.mjs): the keys,
// that every one decodes in Chromium at a sensible length, and that the game wires each one up.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const html = readFileSync('index.html', 'utf8');
const block = html.match(/const SND=\{([\s\S]*?)\r?\n\};/);
const SND = Object.fromEntries([...(block?.[1] ?? '').matchAll(/(\w+):'([A-Za-z0-9+/=]+)'/g)].map(m => [m[1], m[2]]));
const group = k => k.replace(/_\d+$/, ''); // flip_2 is a take of flip
const GROUPS = [...new Set(Object.keys(SND).map(group))].sort();
const SVOL = Object.fromEntries([...html.match(/const SVOL=\{([^}]*)\}/)[1].matchAll(/(\w+):(\.?\d[\d.]*)/g)].map(m => [m[1], +m[2]]));
const USED = [...new Set([...html.matchAll(/smp\('(\w+)'/g)].map(m => m[1]))].sort();

let browser, site;
before(async () => { browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH }); site = await serve(); });
after(async () => { await browser.close(); site.close(); });

test('every sound is embedded, with several takes of a card turning up and going down', () => {
  assert.deepEqual(GROUPS, ['best', 'chip', 'deal', 'flip', 'hide', 'match', 'miss', 'no', 'shuffle', 'start', 'streak', 'take', 'tick', 'tip', 'ui', 'win']);
  assert.ok(Object.keys(SND).filter(k => group(k) === 'flip').length >= 3, 'flip needs 3 takes');
  assert.ok(Object.keys(SND).filter(k => group(k) === 'hide').length >= 2, 'hide needs 2 takes');
});

test('the embedded sounds are the ones scripts/sounds.mjs builds, all from CC0 Kenney packs', () => {
  const src = readFileSync('scripts/sounds.mjs', 'utf8');
  const sources = src.match(/export const SOURCES = \{([\s\S]*?)\};/)[1];
  assert.deepEqual([...sources.matchAll(/(\w+): \[/g)].map(m => m[1]).sort(), Object.keys(SND).sort());
  assert.match(src, /'D:\/sound-mcp\/sounds\/kenney'/, 'only the Kenney (CC0) folder of the library');
  const packs = Object.fromEntries([...src.matchAll(/\b([A-Z0-9]+) = '([^']+)'/g)].map(m => [m[1], m[2]]));
  for (const [, dir] of sources.matchAll(/\[(\w+), '[^']+\.ogg'\]/g)) assert.match(packs[dir] ?? '', /^(Audio|2D assets)\//, `${dir} is a Kenney pack folder`);
});

test('every sound the code plays exists and has a volume, and no embedded sound goes unplayed', () => {
  for (const k of USED) {
    assert.ok(GROUPS.includes(k), `smp('${k}') has no sound`);
    assert.ok(SVOL[k] > 0 && SVOL[k] <= 1, `smp('${k}') has no volume`);
  }
  assert.deepEqual(GROUPS.filter(k => !USED.includes(k)), [], 'embedded but never played');
  assert.deepEqual(Object.keys(SVOL).filter(k => !GROUPS.includes(k)), [], 'a volume for a sound that is not there');
});

test('every sound decodes in Chromium and is a short effect (0.03 s to 3.5 s)', async () => {
  const page = await browser.newPage();
  const res = await page.evaluate(async snd => {
    const C = new OfflineAudioContext(1, 44100, 44100), out = {};
    for (const [k, b64] of Object.entries(snd)) {
      try { out[k] = (await C.decodeAudioData(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer)).duration; }
      catch (e) { out[k] = String(e); }
    }
    return out;
  }, SND);
  await page.close();
  for (const [k, d] of Object.entries(res)) assert.ok(typeof d === 'number' && d > 0.03 && d < 3.5, `${k}: ${d}`);
  assert.equal(Object.keys(res).length, Object.keys(SND).length);
});

test('every game event the screen animates has a sound effect, and no synth stands in', () => {
  const sfx = html.match(/const sfx=\{([\s\S]*?)\n\};/)[1];
  for (const k of ['flip', 'hide', 'match', 'take', 'miss', 'win', 'best', 'deal', 'shuffle', 'tip', 'tick', 'ui', 'start'])
    assert.match(sfx, new RegExp(`\\b${k}\\(`), `sfx.${k} is missing`);
  assert.doesNotMatch(sfx, /\b(tone|noise)\(/, 'sound effects are samples; the synth is for the music');
  for (const m of html.matchAll(/sfx\.(\w+)\(/g)) assert.match(sfx, new RegExp(`\\b${m[1]}\\(`), `sfx.${m[1]} is not defined`);
});

test('in game, all sounds decode, a card turned up plays a sample, and a streak raises the match chime', async () => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('bairs-v1', JSON.stringify({ seen: { flip: 1, match: 1, miss: 1, win: 1 } }));
    window.__snd = { decoded: 0, played: 0, rates: [] };
    const samples = new WeakSet(); // decoded effects, not the music's noise buffer
    const dec = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = function (b, ok, bad) {
      return dec.call(this, b, d => { window.__snd.decoded++; samples.add(d); ok?.(d); }, bad);
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) { if (samples.has(this.buffer)) { window.__snd.played++; window.__snd.rates.push(this.playbackRate.value); } return start.apply(this, a); };
  });
  await page.goto(site.url);
  await page.click('#playBtn');
  await page.waitForFunction(n => window.__snd.decoded === n, Object.keys(SND).length, { timeout: 15000 });
  const deck = ['AS', 'AH', '2S', '2H', 'AD', 'AC', '2D', '2C', '3S', '3H', '3D', '3C', '4S', '4H', '4D', '4C'];
  await page.evaluate(d => window.__bairs.newGame({ size: 'easy', deck: d }), deck);
  await page.waitForTimeout(600);
  const before = await page.evaluate(() => window.__snd.played);
  await page.click('#grid .card[data-i="0"]');
  await page.waitForFunction(n => window.__snd.played >= n + 1, before, { timeout: 5000 });
  // the first pair chimes at the normal pitch (with a little random spread); the third in a row higher
  await page.click('#grid .card[data-i="1"]');
  await page.waitForTimeout(1200);
  assert.ok(Math.max(...await page.evaluate(() => window.__snd.rates)) < 1.05, 'no raised chime yet');
  for (const i of [2, 3, 4, 5]) await page.click(`#grid .card[data-i="${i}"]`);
  await page.waitForTimeout(300);
  assert.ok(Math.max(...await page.evaluate(() => window.__snd.rates)) > 1.09, 'three in a row: a higher chime');
  assert.deepEqual(errors, []);
  await ctx.close();
});
