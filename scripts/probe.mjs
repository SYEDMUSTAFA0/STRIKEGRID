import { chromium } from 'playwright-core';
const url = process.argv[2] || 'http://localhost:3001/?autostart=1&map=dusk_yard&mission=op_blackout_m1';
const waitMs = Number(process.argv[3] || 8000);
const b = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 300)));
await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
await p.waitForFunction(() => window.__sgEngine, null, { timeout: 60000 }).catch(() => console.log('no engine'));
await p.waitForTimeout(waitMs);
console.log(await p.evaluate(() => document.body.innerText.slice(0, 1200)));
await b.close();
