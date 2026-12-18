// The Options panel: music and sound volume (saved between visits), full screen, How to play,
// resetting the first-time tips, and back to the main menu.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

let URL, site; // served over http: see serve.mjs
const KEY = 'bairs-v1';
let browser;

before(async () => { site = await serve(); URL = site.url; browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--autoplay-policy=no-user-gesture-required'] }); });
after(async () => { await browser.close(); site.close(); });

// The game's first three gain nodes are the master, music and effects levels.
const spyGains = () => {
  const orig = BaseAudioContext.prototype.createGain; window.__gains = [];
  BaseAudioContext.prototype.createGain = function () { const g = orig.call(this); if (window.__gains.length < 3) window.__gains.push(g); return g; };
};

async function open({ width = 390, height = 844, saved } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(spyGains);
  if (saved) await page.addInitScript(([k, v]) => { if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }, [KEY, JSON.stringify(saved)]);
  await page.goto(URL);
  await page.click('#playBtn');
  await page.waitForTimeout(300);
  return { ctx, page, errors };
}
const prefs = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)).prefs, KEY);
const gain = (page, i) => page.evaluate(i => window.__gains[i].gain.value, i);
const setSlider = (page, id, v) => page.evaluate(([id, v]) => {
  const r = document.getElementById(id); r.value = v;
  r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true }));
}, [id, v]);
const text = (page, sel) => page.locator(sel).textContent();

test('the Options button opens a panel with both volume sliders; Done, a tap outside and Escape close it', async () => {
  const { ctx, page, errors } = await open();
  assert.equal(await text(page, '#optBtn'), 'Options');
  await page.click('#optBtn');
  assert.ok(await page.locator('#optOv').isVisible());
  assert.equal(await page.locator('#musVol').inputValue(), '80');
  assert.equal(await page.locator('#sfxVol').inputValue(), '80');
  assert.equal(await text(page, '#musVal'), '80');
  assert.equal(await page.locator('#optOv [id*=peek i], #optOv [id*=coach i], #optOv [id*=odds i]').count(), 0, 'no hint or peek switch: the table shows only what a player sees');
  await page.click('#optDone');
  assert.ok(await page.locator('#optOv').isHidden());
  await page.click('#optBtn');
  await page.mouse.click(5, 5);
  assert.ok(await page.locator('#optOv').isHidden());
  await page.click('#optBtn');
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#optOv').isHidden());
  assert.ok(await page.locator('#title').isHidden(), 'Escape closed only the panel');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the music slider sets the music level, turns it off at 0 and is remembered', async () => {
  const { ctx, page, errors } = await open();
  await page.click('#optBtn');
  await setSlider(page, 'musVol', 0);
  assert.equal(await text(page, '#musVal'), 'Off');
  assert.equal((await prefs(page)).mv, 0);
  await page.waitForTimeout(400);
  assert.ok(await gain(page, 1) < 0.01, 'music is silent');
  await setSlider(page, 'musVol', 40);
  await page.waitForTimeout(600);
  assert.ok(Math.abs(await gain(page, 1) - 0.5 * (40 / 80) ** 2) < 0.02);
  await page.reload();
  await page.click('#contBtn'); // the title screen comes first after a reload
  await page.click('#optBtn');
  assert.equal(await page.locator('#musVol').inputValue(), '40');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the sound slider sets the effects level and is remembered', async () => {
  const { ctx, page, errors } = await open();
  await page.click('#optBtn');
  await setSlider(page, 'sfxVol', 100);
  assert.ok(Math.abs(await gain(page, 2) - 0.6 * (100 / 80) ** 2) < 0.01);
  await setSlider(page, 'sfxVol', 0);
  assert.equal(await gain(page, 2), 0);
  assert.equal((await prefs(page)).sv, 0);
  await page.reload();
  await page.click('#contBtn');
  await page.click('#optBtn');
  assert.equal(await page.locator('#sfxVol').inputValue(), '0');
  assert.equal(await text(page, '#sfxVal'), 'Off');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Full screen is offered where the browser can do it and asks for it', async () => {
  const { ctx, page, errors } = await open({ width: 1280, height: 800 });
  await page.evaluate(() => { window.__fs = 0; Element.prototype.requestFullscreen = function () { window.__fs++; return Promise.resolve(); }; });
  await page.click('#optBtn');
  assert.ok(await page.locator('#fsBtn').isVisible());
  assert.equal(await text(page, '#fsBtn'), 'Full screen');
  await page.click('#fsBtn');
  assert.equal(await page.evaluate(() => window.__fs), 1);
  assert.ok(await page.locator('#optOv').isHidden());
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('first-time tips show once, a tap dismisses them, and Reset tips brings them back', async () => {
  const { ctx, page, errors } = await open({ saved: { prefs: { size: 'easy' } } });
  await page.locator('#grid .card[data-i="0"]').tap();
  assert.equal((await page.evaluate(() => window.__bairs.seen)).flip, 1, 'the first-flip tip was shown');
  assert.ok(await page.locator('#tip.on').count(), 'a tip is on screen');
  await page.locator('#tip').tap();
  await page.waitForTimeout(100);
  assert.equal(await page.locator('#tip.on').count(), 0);
  assert.equal((await page.evaluate(() => window.__bairs.state())).up.length, 1, 'tapping the tip turned no card');
  await page.click('#optBtn');
  await page.click('#resetTips');
  assert.match(await text(page, '#resetTips'), /reset/i);
  assert.deepEqual(await page.evaluate(() => window.__bairs.seen), {});
  assert.deepEqual(JSON.parse(await page.evaluate(k => localStorage.getItem(k), KEY)).seen, {});
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Options opens How to play, and Main menu goes to the title with Continue', async () => {
  const { ctx, page, errors } = await open();
  await page.click('#optBtn');
  await page.click('#optHelp');
  assert.ok(await page.locator('#optOv').isHidden());
  assert.ok(await page.locator('#helpOv').isVisible());
  assert.match(await text(page, '#helpBody'), /Concentration/);
  await page.click('#helpDone');
  assert.ok(await page.locator('#helpOv').isHidden());
  await page.click('#optBtn');
  await page.click('#optMenu');
  assert.ok(await page.locator('#title').isVisible());
  assert.ok(await page.locator('#contBtn').isVisible());
  await page.click('#contBtn');
  assert.ok(await page.locator('#title').isHidden());
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a tampered volume in the save is ignored: sounds still play and nothing throws', async () => {
  const { ctx, page, errors } = await open({ saved: { prefs: { mv: 'x', sv: 1e9, size: '<b>' } } });
  assert.deepEqual(await page.evaluate(() => window.__bairs.prefs), { mv: 80, sv: 80, size: 'medium' }, 'bad prefs are dropped');
  assert.ok(Number.isFinite(await gain(page, 1)) && Number.isFinite(await gain(page, 2)), 'music and effect levels are numbers');
  await page.locator('#grid .card[data-i="0"]').tap();
  await page.waitForTimeout(300);
  assert.deepEqual(errors, []);
  await ctx.close();
});
