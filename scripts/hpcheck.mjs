import { chromium } from 'playwright-core';
const b = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://localhost:3001/?autostart=1&map=dusk_yard&mission=op_blackout_m1', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => window.__sgEngine, null, { timeout: 60000 });
await p.waitForTimeout(6000);
for (const [x, z] of [[24, 0], [32, -2], [32, -2], [0, -22]]) {
  await p.evaluate(([x, z]) => {
    const e = window.__sgEngine;
    e.player.position.set(x, 0, z);
    e.player.health = 100;
  }, [x, z]);
  await p.waitForTimeout(4000);
  const s = await p.evaluate(() => ({
    state: document.body.dataset.state,
    pos: window.__sgEngine.player.position.toArray().map(v => +v.toFixed(1)),
    hp: window.__sgEngine.player.health,
    obj: document.body.innerText.match(/OBJECTIVE \d\/\d/)?.[0],
  }));
  console.log(`tp(${x},${z})`, JSON.stringify(s));
}
await b.close();
