// STRIKEGRID QA capture harness.
// Usage: node scripts/capture.mjs <url> <outPrefix> [seconds]
// Launches system Chrome (playwright-core, no browser download), waits for
// the game, samples FPS + renderer.info, and writes screenshots.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const [url = 'http://localhost:3001/?autostart=1', prefix = 'audit-shots/shot', secsArg = '12'] = process.argv.slice(2);
const secs = Number(secsArg) || 12;
const outDir = prefix.includes('/') ? prefix.slice(0, prefix.lastIndexOf('/')) : '.';
mkdirSync(outDir, { recursive: true });

const executablePath = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: [
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--window-size=1600,900',
    '--autoplay-policy=no-user-gesture-required',
  ],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on('console', (m) => { if (m.type() === 'error') console.log('[console.error]', m.text().slice(0, 200)); });
page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 300)));

await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
// Wait for the engine + first wave to settle.
await page.waitForFunction(() => window.__sgEngine, null, { timeout: 60000 }).catch(() => console.log('WARN: no __sgEngine'));
await page.waitForTimeout(6000);

const stats = await page.evaluate(async (ms) => {
  const engine = window.__sgEngine;
  const deltas = [];
  await new Promise((res) => {
    let last = performance.now();
    const tick = (t) => {
      deltas.push(t - last);
      last = t;
      if (performance.now() - (tick.t0 ??= performance.now()) < ms) requestAnimationFrame(tick);
      else res();
    };
    requestAnimationFrame(tick);
  });
  deltas.sort((a, b) => a - b);
  const fpsSeries = deltas.map((d) => 1000 / d).sort((a, b) => a - b);
  const avg = fpsSeries.reduce((a, b) => a + b, 0) / fpsSeries.length;
  const min = fpsSeries[0];
  const p95 = fpsSeries[Math.floor(fpsSeries.length * 0.05)];
  const renderer = engine?.renderer;
  const info = renderer?.info?.render;
  return {
    samples: deltas.length,
    avgFps: +avg.toFixed(1),
    minFps: +min.toFixed(1),
    p95Fps: +p95.toFixed(1),
    drawCalls: info?.calls,
    triangles: info?.triangles,
    geometries: renderer?.info?.memory?.geometries,
    textures: renderer?.info?.memory?.textures,
    pixelRatio: renderer?.getPixelRatio?.(),
    phase: document.body.dataset.state,
    map: document.body.dataset.map,
  };
}, secs * 1000);

console.log('STATS', JSON.stringify(stats));
await page.screenshot({ path: `${prefix}-a.png` });
await page.waitForTimeout(3000);
await page.screenshot({ path: `${prefix}-b.png` });
await browser.close();
