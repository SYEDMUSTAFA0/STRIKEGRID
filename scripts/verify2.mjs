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
p.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 300)));
await p.goto('http://localhost:3001/?autostart=1&map=dusk_yard&mission=op_blackout_m1', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => window.__sgEngine, null, { timeout: 60000 });
await p.waitForTimeout(8000);

const cam = async (name, x, z, yaw, pitch = 0) => {
  const pos = await p.evaluate(([x, z, yaw, pitch]) => {
    const e = window.__sgEngine;
    e.player.health = 100;
    e.player.position.set(x, 0, z);
    e.player.yaw = yaw; e.player.pitch = pitch;
    return [e.player.position.x, e.player.position.y, e.player.position.z].map((v) => v.toFixed(2));
  }, [x, z, yaw, pitch]);
  await p.waitForTimeout(2500);
  const pos2 = await p.evaluate(() => {
    const q = window.__sgEngine.player.position;
    return [q.x, q.y, q.z].map((v) => v.toFixed(2));
  });
  console.log(name, 'tp->', pos.join(','), 'now->', pos2.join(','));
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${out}/${name}.png` });
};

await cam('05-warehouse-ext', 20, -2, Math.PI / 2);   // west of west bays, looking east into bays? yaw semantics: try both
await cam('06-warehouse-int', 32, 4, Math.PI, -0.15); // inside near south door looking north
await cam('07-depot', 0, -21, Math.PI);
await cam('08-command', -24, -4, Math.PI / 4);        // command facility new location
await cam('10-yard-wide', -16, 20, 0.6);
await b.close();
