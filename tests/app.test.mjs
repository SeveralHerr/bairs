// Serves dist/ under /bairs/ like GitHub Pages and checks the installable app.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { chromium } from 'playwright';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
let browser, server, base;

before(async () => {
  execFileSync('node', ['scripts/build.mjs']);
  server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!path.startsWith('/bairs/')) { res.writeHead(404).end(); return; }
    let file = normalize(join('dist', path.slice('/bairs/'.length) || 'index.html'));
    if (!(file === 'dist' || file.startsWith('dist' + sep))) { res.writeHead(403).end(); return; }
    let body;
    try { body = await readFile(file); }
    catch { res.writeHead(404, { 'content-type': 'text/html' }).end('<!DOCTYPE html><title>404</title>Not found'); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(body);
  });
  await new Promise(r => server.listen(0, 'localhost', r));
  base = `http://localhost:${server.address().port}/bairs/`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
});
after(async () => { await browser.close(); server.close(); });

test('Chrome sees the game as an installable app', async () => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(base);
  await page.evaluate(() => navigator.serviceWorker.ready);
  const cdp = await ctx.newCDPSession(page);
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  // Test contexts are incognito, which Chrome never installs from; anything else is a real problem.
  assert.deepEqual(installabilityErrors.filter(e => e.errorId !== 'in-incognito'), []);
  const { url } = await cdp.send('Page.getAppManifest');
  assert.ok(url.endsWith('/bairs/manifest.webmanifest'));
  await ctx.close();
});

test('the game loads offline once it has been opened', async () => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(base);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // now controlled by the service worker
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await ctx.setOffline(true);
  await page.reload();
  assert.equal(await page.title(), 'Bairs');
  await page.waitForFunction(() => !!window.__bairs);
  await page.evaluate(() => window.__bairs.newGame({ size: 'medium', seed: 7 }));
  const s = await page.evaluate(() => window.__bairs.state());
  assert.equal(s.cards.length, 24, 'a medium board of 24 cards');
  assert.ok(s.cards.every(c => c.at === 'down'), 'all face down');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a 404 elsewhere on the site never replaces the offline game', async () => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(base);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const miss = await page.goto(base + 'no-such-page');
  assert.equal(miss.status(), 404);
  // The 404 was the last page fetched online; offline, the game must still come back.
  await ctx.setOffline(true);
  await page.goto(base);
  assert.equal(await page.title(), 'Bairs');
  await page.waitForFunction(() => !!window.__bairs);
  await ctx.close();
});

test('a whole game runs under the Content Security Policy with no violations', async () => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', e => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (/Content Security Policy/i.test(m.text())) errors.push(m.text()); });
  await page.goto(base);
  await page.evaluate(() => navigator.serviceWorker.ready); // the worker registers under worker-src
  await page.waitForFunction(() => !!window.__bairs);
  await page.click('#playBtn'); // starts the audio engine
  await page.evaluate(() => window.__bairs.newGame({ size: 'easy', seed: 3 }));
  // Take every pair with perfect memory, waiting for each animation.
  const pairs = await page.evaluate(() => {
    const by = {};
    window.__bairs.state().cards.forEach((c, i) => (by[c.id.slice(0, -1)] ||= []).push(i));
    return Object.values(by).flatMap(ix => [[ix[0], ix[1]], [ix[2], ix[3]]]);
  });
  for (const [a, b] of pairs) for (const i of [a, b]) {
    await page.waitForFunction(() => !window.__bairs.busy);
    await page.evaluate(i => window.__bairs.act({ type: 'flip', i }), i);
  }
  await page.waitForFunction(() => !window.__bairs.busy);
  assert.equal(await page.evaluate(() => window.Bairs.pending(window.__bairs.state()).type), 'won');
  await page.evaluate(() => document.fonts.ready);
  assert.deepEqual(await page.evaluate(() => window.__csp), []);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('the Content Security Policy blocks injected inline handlers', async () => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(base);
  await page.waitForFunction(() => !!window.__bairs);
  const blocked = await page.evaluate(() => new Promise(resolve => {
    document.addEventListener('securitypolicyviolation', e => { if (e.violatedDirective.startsWith('script-src')) resolve(true); });
    const d = document.createElement('div');
    d.innerHTML = '<img src="data:," onerror="window.__pwned = 1">';
    document.body.append(d);
    setTimeout(() => resolve(false), 2000);
  }));
  assert.equal(await page.evaluate(() => window.__pwned), undefined, 'the injected handler did not run');
  assert.ok(blocked, 'the browser reported the blocked handler');
  await ctx.close();
});
