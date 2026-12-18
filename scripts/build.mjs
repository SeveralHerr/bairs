// Builds the site into dist/: the game as one HTML file (the rules inlined), the web app manifest,
// the service worker and icons.
import { readFile, writeFile, mkdir, rm, cp } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const pkg = JSON.parse(await readFile('package.json', 'utf8'));
let html = await readFile('index.html', 'utf8');
if (!html.startsWith('<!DOCTYPE html>')) throw new Error('index.html must start with <!DOCTYPE html>');
const TAG = '<script src="engine.js"></script>';
if (!html.includes(TAG)) throw new Error('index.html must load engine.js');
const engine = await readFile('engine.js', 'utf8');
if (engine.includes('</script')) throw new Error('engine.js must not contain </script');
html = html.replace(TAG, () => `<script>\n${engine}</script>`);
// Browsers hash a script's text after the HTML parser turns CRLF into LF, so the build does the same
// (a Windows checkout of engine.js has CRLF) and the hashes below match what the browser computes.
html = html.replace(/\r\n?/g, '\n');
// Content Security Policy: only the page's own inline scripts (by hash) may run, so injected markup
// cannot execute. Hashes are taken from the final HTML, after the rules are inlined.
const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map(m => `'sha256-${createHash('sha256').update(m[1], 'utf8').digest('base64')}'`);
if (hashes.length === 0) throw new Error('no inline scripts found for the CSP');
if (/<script[^>]*\ssrc=/.test(html)) throw new Error('external scripts are not covered by the CSP');
const csp = ["default-src 'self'", `script-src ${hashes.join(' ')}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", 'font-src https://fonts.gstatic.com',
  "img-src 'self' data:", "media-src 'self' data: blob:", "connect-src 'self'", "manifest-src 'self'",
  "worker-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'none'"].join('; ');
html = html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${csp}">\n<meta name="version" content="${pkg.version}">`);
JSON.parse(await readFile('manifest.webmanifest', 'utf8')); // must be valid JSON

// The cache name changes whenever the game changes, so installed copies update.
const hash = createHash('sha256').update(html).digest('hex').slice(0, 8);
const sw = (await readFile('sw.js', 'utf8')).replaceAll('__VERSION__', `${pkg.version}-${hash}`);

await rm('dist', { recursive: true, force: true });
await mkdir('dist');
await writeFile('dist/index.html', html);
await writeFile('dist/sw.js', sw);
await cp('manifest.webmanifest', 'dist/manifest.webmanifest');
await cp('icons', 'dist/icons', { recursive: true });
console.log(`Built dist/ (v${pkg.version}, cache ${pkg.version}-${hash})`);
