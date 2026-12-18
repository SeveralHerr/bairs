// Renders the app icons in icons/ from HTML, in the Bolitaire/Bahjong/Blip 7 family look:
// two cream cards, a found pair (two big As with hearts), tilted apart, a corner "B" on the front
// card, on soft circles with scan lines.
// Run: node scripts/icons.mjs
import { chromium } from 'playwright';

const html = (size, card) => {
  const w = size * card / 100;
  return `<!DOCTYPE html><html><head>
<link href="https://fonts.googleapis.com/css2?family=Silkscreen:wght@400;700&display=swap" rel="stylesheet">
<style>
html,body{margin:0;width:${size}px;height:${size}px;overflow:hidden}
body{position:relative;
  background:
    radial-gradient(circle at 28% 30%,#e0457b 0 22%,transparent 23%),
    radial-gradient(circle at 75% 78%,#2bb5a8 0 26%,transparent 27%),
    conic-gradient(from 40deg at 50% 50%,#6a2a6e,#1d1838,#1f4f63,#151129,#6a2a6e);}
body::after{content:"";position:fixed;inset:0;background:repeating-linear-gradient(0deg,rgba(0,0,0,.12) 0 ${size/128}px,transparent ${size/128}px ${size/64}px)}
.c{position:absolute;left:50%;top:50%;width:${w}px;aspect-ratio:5/7;background:#f4ecd9;border:${size/64}px solid #cdbf9f;
  border-radius:${size/24}px;box-shadow:0 ${size/40}px 0 rgba(0,0,0,.45);color:#e0457b;font-family:Silkscreen,monospace}
.back .s,.back .h{left:34%}
.back{transform:translate(-50%,-50%) translate(${-w*0.36}px,${-w*0.08}px) rotate(-14deg);filter:brightness(.9)}
.front{transform:translate(-50%,-50%) translate(${w*0.3}px,${w*0.08}px) rotate(8deg)}
.r{position:absolute;left:9%;top:5%;font-size:${w*0.28}px;line-height:1}
.s{position:absolute;left:52%;top:46%;transform:translate(-50%,-50%);font-family:system-ui,sans-serif;font-weight:900;
  font-size:${w*0.8}px;line-height:1;text-shadow:${size/128}px ${size/128}px 0 #9c2453}
.h{position:absolute;left:50%;bottom:6%;transform:translateX(-50%);font-family:system-ui,sans-serif;font-size:${w*0.32}px;line-height:1}
</style></head><body>
<div class="c back"><span class="s">A</span><span class="h">\u2665</span></div>
<div class="c front"><span class="r">B</span><span class="s">A</span><span class="h">\u2665</span></div>
</body></html>`;
};

const out = [
  ['icons/icon-192.png', 192, 42],
  ['icons/icon-512.png', 512, 42],
  ['icons/icon-maskable-512.png', 512, 30], // fits the maskable safe zone
  ['icons/apple-touch-icon.png', 180, 42],
];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
for (const [path, size, card] of out) {
  const p = await browser.newPage({ viewport: { width: size, height: size } });
  await p.setContent(html(size, card), { waitUntil: 'networkidle' });
  await p.screenshot({ path });
  await p.close();
  console.log(path);
}
await browser.close();
