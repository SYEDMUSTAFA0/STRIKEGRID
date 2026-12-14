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
p.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 200)));

// Title screen (campaign UI)
await p.goto('http://localhost:3001/', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(9000);
await p.screenshot({ path: `${out}/01-title-campaign.png` });

// Deploy mission 1
await p.goto('http://localhost:3001/?autostart=1&map=dusk_yard&mission=op_blackout_m1', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => window.__sgEngine, null, { timeout: 60000 });
await p.waitForTimeout(8000);

const cam = async (name, x, z, yaw) => {
  await p.evaluate(([x, z, yaw]) => {
    const e = window.__sgEngine;
    e.player.position.set(x, 0, z);
    if (yaw !== undefined) { e.player.yaw = yaw; e.player.pitch = 0; }
  }, [x, z, yaw]);
  await p.waitForTimeout(3500);
  await p.screenshot({ path: `${out}/${name}.png` });
  console.log('shot', name);
};

await cam('02-spawn-lz', 0, 42, 0);        // spawn on LZ looking north
await cam('03-checkpoint', 0, 36, 0);      // checkpoint chicane
await cam('04-container-yard', 0, 14, 0);  // yard overview
await cam('05-warehouse-ext', 24, 0, -Math.PI / 2); // facing east wall/bays? yaw semantics unknown; try
await cam('06-warehouse-int', 32, -2, 0);
await cam('07-depot', 0, -22, Math.PI);    // facing north into depot
await cam('08-command', -24, -24, 0);
await cam('09-west-road', -30, 0, Math.PI / 2);
await b.close();
