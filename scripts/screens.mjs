// Takes the README screenshot, docs/desktop.jpg (the Screenshots workflow runs it and pushes the
// result to the screenshots branch): a round part way through on a desktop, on your turn, with
// cards in every hand and a bonus card in yours. Needs Playwright's Chromium.
//   npm run screens
// Drives the game through its test hooks: window.__blip.newGame({seed, bots}), .state(),
// .act(action) and .fastForward(n) (bots play n steps instantly).
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const URL = pathToFileURL(resolve('index.html')).href;
// Seed 364: rounds 1 and 2 are played out instantly so every total shows; in round 3, after two hits,
// you hold four numbers, +8 and x2, and every bot still has cards in front of it.
const SHOT = { file: 'desktop.jpg', width: 1280, height: 800, seed: 364, bots: 3, round: 3, hits: 2 };
// Every first-time tip, marked as seen so none covers the table.
const TIPS = ['num', 'mod', 'x2', 'halt', 'triple', 'life', 'target', 'bust', 'lifeUsed', 'stay', 'blip7', 'reshuffle', 'round', 'must'];

await mkdir('docs', { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const ctx = await browser.newContext({ viewport: { width: SHOT.width, height: SHOT.height }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
await page.addInitScript(tips => {
  if (!sessionStorage.seeded) {
    const seen = Object.fromEntries(tips.map(k => [k, 1]));
    localStorage.setItem('blip7-v1', JSON.stringify({ S: null, prefs: { mv: 80, sv: 80, bots: 3, speed: 'normal' }, seen, last: null }));
    sessionStorage.seeded = 1;
  }
}, TIPS);
await page.goto(URL);
await page.evaluate(() => document.fonts.ready);
await page.waitForFunction(() => !!window.__blip);
await page.evaluate(({ seed, bots, round }) => {
  const b = window.__blip;
  b.newGame({ seed, bots });
  for (let k = 0; k < 500 && b.state().round < round; k++) b.fastForward(1, true);
}, SHOT);
// You hit while the bots move, until your turn comes round again after `hits` hits.
let hits = 0;
for (let i = 0; i < 60; i++) {
  await page.waitForFunction(() => !window.__blip.busy);
  const p = await page.evaluate(() => window.Blip7.pending(window.__blip.state()));
  if (p.type !== 'turn' && p.type !== 'target') break;
  const human = await page.evaluate(pl => !window.__blip.state().players[pl].bot, p.player);
  if (!human) await page.evaluate(() => window.__blip.fastForward(1));
  else if (p.type === 'target') await page.evaluate(t => window.__blip.act({ type: 'target', target: t }), p.options.find(o => o !== 0) ?? p.options[0]);
  else if (hits < SHOT.hits) { await page.evaluate(() => window.__blip.act({ type: 'hit' })); hits++; }
  else break;
  await page.waitForTimeout(150);
}
await page.waitForFunction(() => !window.__blip.busy);
await page.waitForTimeout(1300);
await page.screenshot({ path: `docs/${SHOT.file}`, type: 'jpeg', quality: 86 });
console.log(`docs/${SHOT.file}`);
await browser.close();
