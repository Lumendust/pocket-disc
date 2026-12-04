// Devpost images (3:2, PNG): node scripts/make-thumbnail.mjs  -> demo-video/gallery-*.png and thumbnail.png
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const URL_ = process.env.URL || 'https://pocket-disc-self.vercel.app/';
const OUT = 'demo-video';
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const p = await b.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 1.5 });
const shot = (name) => p.screenshot({ path: `${OUT}/${name}.png` });
const wait = (ms) => p.waitForTimeout(ms);

await p.goto(URL_);
await wait(500);
await shot('gallery-1-empty-player');

await p.click('#a-sample');
await p.waitForSelector('#toc li');
await wait(1500);
await shot('gallery-2-sample-disc');

await p.click('#k-play');
await wait(3000);
await shot('thumbnail'); // playing
await p.click('#k-play');
await wait(300);
await p.locator('#toc li').first().locator('button[title="Divide at the playhead"]').click();
await wait(500);
await shot('gallery-3-divide');

await p.fill('#d-title', 'For Sam');
await p.locator('#d-hue').fill('80');
await p.selectOption('#d-pattern', 'dots');
await wait(600);
await shot('gallery-4-design');

await p.click('#k-eject');
await wait(1200);
await shot('gallery-5-disc-ejected');
await b.close();
console.log('done');
