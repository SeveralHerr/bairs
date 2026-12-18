// Takes the README screenshot, docs/desktop.jpg (the Screenshots workflow runs it and pushes the
// result to the screenshots branch): a medium board part way through on a desktop, with five pairs
// taken, a few misses on the turn counter and one card turned up. Needs Playwright's Chromium.
//   npm run screens
// Drives the game through its test hooks: window.__bairs.newGame({size, seed}), .state(),
// .act(action) and .busy (true while a card animates).
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const URL = pathToFileURL(resolve('index.html')).href;
// A medium board (24 cards). The plan: M = a miss (two different ranks, then turned down),
// P = take the next pair; then one more card is left face up for the shot.
const SHOT = { file: 'desktop.jpg', width: 1280, height: 800, size: 'medium', seed: 21, plan: 'MPPMPMPP' };
// Every first-time tip, marked as seen so none covers the table.
const TIPS = ['flip', 'match', 'miss', 'win'];

await mkdir('docs', { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const ctx = await browser.newContext({ viewport: { width: SHOT.width, height: SHOT.height }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
await page.addInitScript(({ tips, size }) => {
  if (!sessionStorage.seeded) {
    const seen = Object.fromEntries(tips.map(k => [k, 1]));
    localStorage.setItem('bairs-v1', JSON.stringify({ S: null, prefs: { mv: 80, sv: 80, size }, seen, best: {} }));
    sessionStorage.seeded = 1;
  }
}, { tips: TIPS, size: SHOT.size });
await page.goto(URL);
await page.evaluate(() => document.fonts.ready);
await page.waitForFunction(() => !!window.__bairs);
await page.evaluate(({ size, seed }) => window.__bairs.newGame({ size, seed }), SHOT);

const act = async action => {
  await page.waitForFunction(() => !window.__bairs.busy);
  await page.evaluate(a => window.__bairs.act(a), action);
  await page.waitForTimeout(120);
};
// Indices of the face-down cards, grouped by rank, read from the live state.
const downByRank = () => page.evaluate(() => {
  const by = {};
  window.__bairs.state().cards.forEach((c, i) => { if (c.at === 'down') (by[c.id.slice(0, -1)] ||= []).push(i); });
  return Object.values(by);
});
for (const step of SHOT.plan) {
  const groups = await downByRank();
  if (step === 'P') {
    const [a, b] = groups.find(g => g.length >= 2);
    await act({ type: 'flip', i: a });
    await act({ type: 'flip', i: b });
  } else {
    // Two cards of different ranks, from the last ranks so the misses differ from the next pairs.
    const [g1, g2] = groups.slice(-2);
    await act({ type: 'flip', i: g1[0] });
    await act({ type: 'flip', i: g2[0] });
    await act({ type: 'hide' });
  }
}
const groups = await downByRank();
await act({ type: 'flip', i: groups[Math.floor(groups.length / 2)][0] });
await page.waitForFunction(() => !window.__bairs.busy);
await page.waitForTimeout(1300);
await page.screenshot({ path: `docs/${SHOT.file}`, type: 'jpeg', quality: 86 });
console.log(`docs/${SHOT.file}`);
await browser.close();
