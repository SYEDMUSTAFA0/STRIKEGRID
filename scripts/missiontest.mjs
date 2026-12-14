import { chromium } from 'playwright-core';
const b = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 300)));
await p.goto('http://localhost:3001/?autostart=1&map=dusk_yard&mission=op_blackout_m1', { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => window.__sgEngine, null, { timeout: 60000 });
await p.waitForTimeout(6000);

const objText = () => p.evaluate(() => {
  const t = document.body.innerText;
  return t.match(/OBJECTIVE \d\/\d\n([^\n]+)/)?.[1] || t.match(/(OPERATION COMPLETE|MISSION COMPLETE|Sector Secure|All Waves Cleared|★+)/)?.[0] || '?';
});
const state = () => p.evaluate(() => document.body.dataset.state);

const goto = async (x, z, expectChange = true) => {
  const before = await objText();
  await p.evaluate(([x, z]) => { window.__sgEngine.player.position.set(x, 0, z); }, [x, z]);
  // poll up to 25s for objective text or phase change
  for (let i = 0; i < 25; i++) {
    await p.waitForTimeout(1000);
    const s = await state();
    const o = await objText();
    if (s !== 'playing' || (expectChange && o !== before)) {
      console.log(`pos=(${x},${z}) -> state=${s} obj="${o}"`);
      return;
    }
  }
  console.log(`pos=(${x},${z}) -> TIMEOUT obj="${await objText()}" state=${await state()}`);
};

console.log('start obj:', await objText());
await goto(0, 8);      // obj1 -> obj2 (spawns wave 4)
await goto(32, -2);    // obj2 -> obj3
await goto(0, 40);     // obj3 -> complete
await p.waitForTimeout(3000);
console.log('---END STATE---', await state());
console.log((await p.evaluate(() => document.body.innerText)).slice(0, 400));
await b.close();
