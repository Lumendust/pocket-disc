// Records a captioned walkthrough of the live app and mixes in the app's own synthesized music.
// Usage: URL=https://... node scripts/make-demo-video.mjs   (needs ffmpeg on PATH)
// Output: demo-video/pocket-disc-demo.mp4
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';

const URL_ = process.env.URL || 'https://pocket-disc-self.vercel.app/';
const REPO = 'https://github.com/Lumendust/pocket-disc/tree/main/.kiro';
const exe = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const args = ['--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];
const OUT = 'demo-video';
mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ executablePath: exe, args });

// ---- pass 1: get the sample music out of a saved disc file (no video) ----
async function extractSampleAudio() {
  const ctx = await browser.newContext({ acceptDownloads: true });
  const p = await ctx.newPage();
  await p.goto(URL_);
  await p.click('#a-sample');
  await p.waitForSelector('#toc li');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#a-save')]);
  await dl.saveAs(`${OUT}/sample.pdisc`);
  await ctx.close();
  const buf = readFileSync(`${OUT}/sample.pdisc`);
  const len = buf.readUInt32LE(5);
  const header = JSON.parse(buf.subarray(9, 9 + len).toString('utf8'));
  let off = 9 + len;
  const byId = new Map();
  for (const s of header.sources) {
    byId.set(s.id, buf.subarray(off, off + s.size));
    off += s.size;
  }
  const first = header.disc.tracks[0];
  writeFileSync(`${OUT}/music.wav`, byId.get(first.segments[0].sourceId));
  console.log('music track:', first.title);
}
await extractSampleAudio();

// ---- pass 2: the recorded walkthrough ----
const W = 1600, H = 900;
const ctx = await browser.newContext({
  viewport: { width: W, height: H },
  recordVideo: { dir: OUT, size: { width: W, height: H } },
  acceptDownloads: true,
});
await ctx.addInitScript(() => {
  addEventListener('DOMContentLoaded', () => {
    const c = document.createElement('div');
    c.style.cssText =
      'position:fixed;z-index:99999;width:20px;height:20px;border-radius:50%;background:#ffffffd0;border:3px solid #7be0c8;pointer-events:none;transform:translate(-50%,-50%);left:-50px;top:-50px;transition:left .06s,top .06s';
    document.body.append(c);
    addEventListener('mousemove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
  });
});
const page = await ctx.newPage();
const t0 = Date.now();
const now = () => Date.now() - t0;
const audio = []; // { at, dur } in ms on the video timeline

const cap = (text) =>
  page.evaluate((t) => {
    let d = document.getElementById('demo-cap');
    if (!d) {
      d = document.createElement('div');
      d.id = 'demo-cap';
      d.style.cssText =
        'position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:99998;max-width:80%;padding:12px 22px;border-radius:14px;background:#000c;color:#fff;font:600 24px/1.3 system-ui,sans-serif;text-align:center;border:1px solid #7be0c8';
      document.body.append(d);
    }
    d.textContent = t;
    d.style.display = t ? 'block' : 'none';
  }, text);

const card = (title, sub) =>
  page.evaluate(([a, b]) => {
    document.getElementById('demo-card')?.remove();
    if (!a) return;
    const d = document.createElement('div');
    d.id = 'demo-card';
    d.style.cssText =
      'position:fixed;inset:0;z-index:100000;display:grid;place-content:center;gap:14px;text-align:center;background:radial-gradient(900px 500px at 30% 0%,#2a1f48,#100e16);color:#ece9f5;font-family:ui-monospace,Consolas,monospace';
    d.innerHTML = '<div style="font-size:68px;font-weight:800;letter-spacing:10px"></div><div style="font-size:26px;color:#9a94ad"></div>';
    d.children[0].textContent = a;
    d.children[1].textContent = b;
    document.body.append(d);
  }, [title, sub]);

async function click(loc) {
  const box = await loc.boundingBox();
  if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 });
  await wait(250);
  await loc.click();
}
const row = (i) => page.locator('#toc li').nth(i);
const tool = (i, title) => row(i).locator(`button[title="${title}"]`);

await page.goto(URL_);
await card('POCKET DISC', 'Make a disc for someone.');
await wait(4500);
await card('');
await cap('An 80-minute disc. Streaming has no limits, a disc does.');
await wait(4000);

await cap('Load a disc. These three tracks are synthesized by our own code.');
await click(page.locator('#a-sample'));
await page.waitForSelector('#toc li');
await wait(3500);

await cap('Play it. The LCD shows the track, position and time left.');
await click(page.locator('#k-play'));
const playStart = now();
await wait(9000);
await click(page.locator('#k-play'));
audio.push({ at: playStart, dur: now() - playStart });
await wait(500);

await cap('Divide at the playhead. Only the table of contents changes, never the audio.');
await click(tool(0, 'Divide at the playhead'));
await wait(3500);
await cap('Combine puts it back exactly as it was.');
await click(tool(0, 'Combine with next'));
await wait(3500);

await cap('Rename tracks and change the order.');
await click(tool(0, 'Rename'));
await page.keyboard.press('Control+A');
await page.keyboard.type('Our song', { delay: 90 });
await page.keyboard.press('Enter');
await wait(1200);
await click(tool(2, 'Move up'));
await wait(2500);

await cap('Record your voice. It stops by itself when the disc is full.');
await click(page.locator('#a-rec'));
await wait(4500);
await click(page.locator('#a-rec'));
await page.waitForFunction(() => document.querySelectorAll('#toc li').length === 4, null, { timeout: 8000 }).catch(() => {});
await wait(3000);

await cap('Design the disc: name, colour, pattern.');
await page.fill('#d-title', '');
await page.locator('#d-title').pressSequentially('For Sam', { delay: 120 });
await wait(600);
for (const h of [200, 250, 300, 340, 20, 60]) {
  await page.locator('#d-hue').fill(String(h));
  await wait(350);
}
await page.selectOption('#d-pattern', 'dots');
await wait(1800);
await page.selectOption('#d-pattern', 'rings');
await wait(1800);

await cap('Save it as one file. Eject the disc.');
const [dl] = await Promise.all([page.waitForEvent('download'), click(page.locator('#a-save'))]);
await dl.saveAs(`${OUT}/for-sam.pdisc`);
await wait(2000);
await click(page.locator('#k-eject'));
await wait(3000);

await cap('Give the file to a friend. They insert it and press play.');
await page.setInputFiles('#a-open', `${OUT}/for-sam.pdisc`);
await wait(3500);
await click(row(0).locator('.title'));
const play2 = now();
await wait(8000);
audio.push({ at: play2, dur: now() - play2 });
await click(page.locator('#k-play'));
await wait(500);

await cap('Built with Kiro: steering, specs with correctness properties, and hooks.');
let shownRepo = false;
try {
  await page.goto(REPO, { timeout: 20000, waitUntil: 'domcontentloaded' });
  shownRepo = true;
  await cap('Built with Kiro: steering, specs with correctness properties, and hooks.');
  await wait(7000);
} catch {
  console.log('GitHub not reachable from the browser; using a text card instead');
}
if (!shownRepo) {
  await card('.kiro/', 'steering  ·  specs  ·  hooks');
  await wait(6000);
}
await cap('');
await card('POCKET DISC', URL_.replace(/^https?:\/\//, '').replace(/\/$/, ''));
await wait(5000);

const total = now();
await ctx.close();
const vid = await page.video().path();
const webm = `${OUT}/raw.webm`;
renameSync(vid, webm);
await browser.close();

// ---- mix: video + the app's own music during the two playback moments ----
const f = (ms) => (ms / 1000).toFixed(2);
const chains = audio.map((a, i) => `[1:a]atrim=0:${f(a.dur)},afade=t=out:st=${f(a.dur - 0.6)}:d=0.6,adelay=${Math.round(a.at)}|${Math.round(a.at)}[a${i}]`);
const mix = `${chains.join(';')};${audio.map((_, i) => `[a${i}]`).join('')}amix=inputs=${audio.length}:normalize=0,volume=2.2[a]`;
execFileSync(
  'ffmpeg',
  ['-y', '-i', webm, '-i', `${OUT}/music.wav`, '-filter_complex', mix, '-map', '0:v', '-map', '[a]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-c:a', 'aac', '-b:a', '160k', '-ss', '1.3', '-t', f(total - 1300), `${OUT}/pocket-disc-demo.mp4`],
  { stdio: 'inherit' },
);
console.log('Done:', existsSync(`${OUT}/pocket-disc-demo.mp4`) ? `${OUT}/pocket-disc-demo.mp4` : 'missing', `(${(total / 1000).toFixed(0)}s)`);
