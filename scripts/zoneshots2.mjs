import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const out = 'audit-shots/slice';
mkdirSync(out, { recursive: true });
const b = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1600,900'],
});
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
await p.goto('http://localhost:3001/?autostart=1&map=dusk_yard&mission=op_blackout_m1', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => window.__sgEngine, null, { timeout: 60000 });
await p.waitForTimeout(8000);

const cam = async (name, x, z, yaw) => {
  await p.evaluate(([x, z, yaw]) => {
    const e = window.__sgEngine;
    e.player.health = 100;
    e.player.position.set(x, 0, z);
    if (yaw !== undefined) { e.player.yaw = yaw; e.player.pitch = 0; }
  }, [x, z, yaw]);
  await p.waitForTimeout(8000);
  await p.screenshot({ path: `${out}/${name}.png` });
  console.log('shot', name);
};

await cam('05-warehouse-ext', 22, 4, Math.PI / 2);
await cam('06-warehouse-int', 32, -2, Math.PI);
await cam('07-depot', 0, -21, Math.PI);
await cam('08-command', -26, -26, Math.PI / 4);
await cam('10-yard-wide', -16, 20, 0.6);
await b.close();
