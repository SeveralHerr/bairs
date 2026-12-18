// Serves the repo's index.html and engine.js over http://127.0.0.1 for the browser tests that reload.
// On Linux, Chromium sometimes came back from a reload of a file:// page with empty storage, which
// lost the save a test had just written; an http origin keeps it. 127.0.0.1 (not localhost) keeps
// the service worker out of these tests.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const FILES = { '/': ['index.html', 'text/html'], '/index.html': ['index.html', 'text/html'], '/engine.js': ['engine.js', 'text/javascript'] };

export async function serve() {
  const server = createServer(async (req, res) => {
    const f = FILES[new URL(req.url, 'http://x').pathname];
    if (!f) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': f[1] }).end(await readFile(f[0]));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() };
}
