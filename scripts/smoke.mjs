// Browser smoke test: node scripts/smoke.mjs (needs `npm run build` and `npx vite preview --port 4173` running)
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';

const exe =
  process.env.BROWSER ||
  ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'][0];
const browser = await chromium.launch({ executablePath: exe, args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, acceptDownloads: true });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const ok = (cond, msg) => {
  console.log(cond ? 'PASS' : 'FAIL', msg);
  if (!cond) process.exitCode = 1;
};

const URL_ = process.env.URL || 'http://localhost:4173/';
console.log('Testing', URL_);
await page.goto(URL_);
await page.click('#a-sample');
await page.waitForSelector('#toc li');
ok((await page.locator('#toc li').count()) === 3, 'sample disc has 3 tracks');
await page.screenshot({ path: 'scripts/shot-loaded.png' });

await page.click('#k-play');
await page.waitForTimeout(2000);
ok((await page.textContent('#lcd-state')) === 'PLAY', 'LCD shows PLAY');
const t = await page.textContent('#lcd-time');
ok(!t.startsWith('00:00 /'), `position advances (${t})`);
await page.click('#k-play');
await page.waitForTimeout(150);
ok((await page.textContent('#lcd-state')) === 'PAUSE', 'LCD shows PAUSE');

await page.locator('#toc li').first().locator('button[title="Divide at the playhead"]').click();
ok((await page.locator('#toc li').count()) === 4, 'divide makes 4 tracks');
await page.locator('#toc li').first().locator('button[title="Combine with next"]').click();
ok((await page.locator('#toc li').count()) === 3, 'combine restores 3 tracks');

await page.locator('#toc li').nth(1).locator('button[title="Erase track"]').click();
ok((await page.locator('#toc li').count()) === 2, 'erase makes 2 tracks');

const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#a-save')]);
const path = 'scripts/test-out.pdisc';
await dl.saveAs(path);

await page.click('#k-eject');
await page.waitForTimeout(900);
ok((await page.textContent('#lcd-title')) === 'DISC OUT', 'eject shows DISC OUT');

await page.setInputFiles('#a-open', path);
await page.waitForTimeout(1800);
ok((await page.locator('#toc li').count()) === 2, 'saved .pdisc re-inserts with 2 tracks');
await page.locator('#toc li').first().locator('.title').click();
await page.waitForTimeout(1000);
ok((await page.textContent('#lcd-state')) === 'PLAY', 'reloaded disc plays');
await page.screenshot({ path: 'scripts/shot-playing.png' });

await page.waitForTimeout(1200);
await page.reload();
await page.waitForSelector('#toc li');
ok((await page.locator('#toc li').count()) === 2, 'disc is restored after page reload');
ok((await page.textContent('#lcd-title')) === 'Sample Mix', 'restored disc is inserted');

await page.click('#a-rec');
await page.waitForTimeout(2500);
await page.click('#a-rec');
await page.waitForFunction(() => document.querySelectorAll('#toc li').length === 3, null, { timeout: 8000 }).catch(() => {});
ok((await page.locator('#toc li').count()) === 3, 'voice recording adds a track');
ok((await page.locator('#toc li').nth(2).locator('.kind').textContent()) === 'VOX', 'recorded track is marked VOX');

ok(errors.length === 0, `no console errors ${errors.join(' | ')}`);
writeFileSync('scripts/.last-run', new Date().toISOString());
await browser.close();
