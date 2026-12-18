// Checks the build: one HTML file with the rules inlined, a versioned cache, the manifest and icons.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { createHash } from 'node:crypto';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
before(() => execFileSync('node', ['scripts/build.mjs']));

test('the built page carries the rules inline and its version', () => {
  const html = readFileSync('dist/index.html', 'utf8');
  assert.ok(!html.includes('src="engine.js"'), 'no separate rules file to fetch');
  assert.equal(html.split('root.Blip7 =').length, 2, 'the rules appear once');
  assert.ok(html.includes(`<meta name="version" content="${pkg.version}">`));
  assert.ok(!/<script[^>]+src="https?:/.test(html), 'nothing loaded from other sites');
});

test('every inline script in the built page parses', () => {
  const html = readFileSync('dist/index.html', 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  assert.ok(scripts.length >= 2);
  for (const s of scripts) new vm.Script(s);
});

test('the service worker cache name follows the version and the game', () => {
  const sw = readFileSync('dist/sw.js', 'utf8');
  assert.match(sw, new RegExp(`blip7-${pkg.version.replace(/\./g, '\\.')}-[0-9a-f]{8}`));
  assert.ok(!sw.includes('__VERSION__'));
});

test('the manifest and its icons are in place', () => {
  const m = JSON.parse(readFileSync('dist/manifest.webmanifest', 'utf8'));
  assert.equal(m.name, 'Blip 7');
  assert.ok(m.icons.some(i => i.sizes === '512x512' && i.purpose === 'maskable'));
  for (const i of m.icons) {
    const file = 'dist/' + i.src.replace(/^\.\//, '');
    assert.ok(existsSync(file), file);
    const png = readFileSync(file);
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)];
    assert.equal(`${w}x${h}`, i.sizes, file);
  }
  assert.ok(existsSync('dist/icons/apple-touch-icon.png'));
});

test('a Content Security Policy allows exactly the page\'s own inline scripts', () => {
  const html = readFileSync('dist/index.html', 'utf8');
  const m = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
  assert.ok(m, 'CSP meta tag present');
  assert.ok(html.indexOf(m[0]) < html.indexOf('<script'), 'CSP comes before any script');
  const policy = Object.fromEntries(m[1].split(';').map(d => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
  // The browser hashes the parsed text, where CRLF has become LF.
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x => x[1].replace(/\r\n?/g, '\n'));
  const want = scripts.map(s => `'sha256-${createHash('sha256').update(s, 'utf8').digest('base64')}'`);
  assert.deepEqual([...policy['script-src']].sort(), [...want].sort(), 'every inline script hash, and nothing else');
  assert.ok(!policy['script-src'].includes("'unsafe-inline'") && !policy['script-src'].includes("'unsafe-eval'"));
  assert.deepEqual(policy['object-src'], ["'none'"]);
  assert.deepEqual(policy['base-uri'], ["'none'"]);
  assert.deepEqual(policy['default-src'], ["'self'"]);
});
