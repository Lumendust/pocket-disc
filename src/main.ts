import './style.css';
import {
  type Disc,
  DiscError,
  addTrack,
  combineTracks,
  divideTrack,
  eraseTrack,
  formatTime,
  makeTrack,
  moveTrack,
  newDisc,
  newId,
  remainingSec,
  renameTrack,
  setDiscTitle,
  setLabel,
  trackDuration,
  usedSec,
  MAX_DISC_TITLE,
  MAX_TITLE,
} from './toc';
import { Player } from './player';
import { buildSampleTracks, decodeBlob } from './audio';
import { discSvg } from './label';
import { packDisc, unpackDisc } from './pdisc';
import { loadCurrent, saveCurrent } from './store';

// ---------- state ----------
let disc: Disc | null = null;
let inserted = false;
let sources = new Map<string, Blob>();
const buffers = new Map<string, Promise<AudioBuffer>>();
let curId: string | null = null;
let editing: string | null = null;
let busy = false;

const player = new Player((id) => {
  let p = buffers.get(id);
  if (!p) {
    const blob = sources.get(id);
    if (!blob) return Promise.reject(new Error('Missing audio'));
    p = decodeBlob(blob);
    buffers.set(id, p);
  }
  return p;
});

// ---------- DOM skeleton (static markup only; user text is set with textContent) ----------
const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
<header class="top">
  <h1>POCKET DISC</h1>
  <p>Make a small disc from your songs and your voice. Design it. Give it away as one file.</p>
</header>
<main class="grid">
  <section class="deck" aria-label="Player">
    <div class="slot"><div class="disc out" id="disc"></div></div>
    <div class="lcd">
      <div class="lcd-row"><span id="lcd-trk">TRK --/--</span><span id="lcd-state">STOP</span></div>
      <div class="lcd-title"><span id="lcd-title">NO DISC</span></div>
      <div class="lcd-row"><span id="lcd-time">00:00 / 00:00</span><span id="lcd-remain">REMAIN --:--</span></div>
      <input type="range" id="seek" min="0" max="1000" value="0" aria-label="Seek" />
    </div>
    <div class="keys">
      <button id="k-prev" aria-label="Previous track">⏮</button>
      <button id="k-play" class="main" aria-label="Play or pause">▶</button>
      <button id="k-next" aria-label="Next track">⏭</button>
      <button id="k-eject" aria-label="Eject or insert disc">⏏</button>
    </div>
  </section>
  <section class="panel" id="panel">
    <div class="card" id="disc-actions">
      <h2>Disc</h2>
      <div class="row">
        <button id="a-new">New blank disc</button>
        <button id="a-sample">Load sample disc</button>
        <label class="btn">Insert .pdisc file<input type="file" id="a-open" accept=".pdisc" hidden /></label>
        <button id="a-save" class="accent">Save disc file</button>
      </div>
    </div>
    <div class="locked-msg" id="locked-msg" hidden>The disc is out of the deck. Press insert (⏏) to edit it.</div>
    <div class="editor" id="editor">
      <div class="card">
        <h2>Contents</h2>
        <div class="cap" id="cap" aria-hidden="true"></div>
        <p class="cap-text" id="cap-text"></p>
        <ol class="toc" id="toc"></ol>
        <p class="empty" id="toc-empty">The disc is empty. Add songs or record your voice.</p>
      </div>
      <div class="card">
        <h2>Add audio</h2>
        <div class="row">
          <label class="btn">Add songs or voice files<input type="file" id="a-files" accept="audio/*" multiple hidden /></label>
          <button id="a-rec">● Record voice</button>
        </div>
        <p class="hint">Files stay in this browser tab. Nothing is uploaded.</p>
      </div>
      <div class="card">
        <h2>Design</h2>
        <div class="row form">
          <label>Disc name <input id="d-title" maxlength="${MAX_DISC_TITLE}" /></label>
          <label>Colour <input id="d-hue" type="range" min="0" max="359" /></label>
          <label>Pattern
            <select id="d-pattern"><option value="rings">Rings</option><option value="rays">Rays</option><option value="dots">Dots</option></select>
          </label>
          <button id="a-label">Download label (SVG)</button>
        </div>
      </div>
    </div>
    <p class="status" id="status" role="status" aria-live="polite"></p>
  </section>
</main>
<footer>Pocket Disc is an original project inspired by the MiniDisc idea. It is not affiliated with or endorsed by Sony.</footer>
`;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const discEl = $('disc');
const lcdTrk = $('lcd-trk');
const lcdState = $('lcd-state');
const lcdTitle = $('lcd-title');
const lcdTime = $('lcd-time');
const lcdRemain = $('lcd-remain');
const seek = $<HTMLInputElement>('seek');
const kPlay = $<HTMLButtonElement>('k-play');
const kPrev = $<HTMLButtonElement>('k-prev');
const kNext = $<HTMLButtonElement>('k-next');
const kEject = $<HTMLButtonElement>('k-eject');
const tocEl = $('toc');
const tocEmpty = $('toc-empty');
const capEl = $('cap');
const capText = $('cap-text');
const statusEl = $('status');
const editorEl = $('editor');
const lockedMsg = $('locked-msg');
const dTitle = $<HTMLInputElement>('d-title');
const dHue = $<HTMLInputElement>('d-hue');
const dPattern = $<HTMLSelectElement>('d-pattern');
const recBtn = $<HTMLButtonElement>('a-rec');

function say(msg: string, kind: 'info' | 'error' = 'info') {
  statusEl.textContent = msg;
  statusEl.dataset.kind = kind;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const curIndex = () => (disc && curId ? disc.tracks.findIndex((t) => t.id === curId) : -1);

let saveTimer = 0;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(async () => {
    if (!disc) return;
    try {
      await saveCurrent(await packDisc(disc, sources));
    } catch {
      say('Could not autosave in this browser. Save the disc file to keep it.', 'error');
    }
  }, 800);
}

// ---------- disc lifecycle ----------
async function insertDisc(next: Disc, nextSources: Map<string, Blob>) {
  if (busy) return;
  busy = true;
  player.load(null);
  curId = null;
  if (inserted) {
    discEl.classList.add('out');
    await wait(700);
  }
  disc = next;
  sources = nextSources;
  buffers.clear();
  inserted = true;
  editing = null;
  discEl.innerHTML = discSvg(disc);
  renderAll();
  scheduleSave();
  await wait(30);
  discEl.classList.remove('out');
  busy = false;
}

async function toggleEject() {
  if (!disc || busy) return;
  busy = true;
  player.load(null);
  curId = null;
  if (inserted) {
    discEl.classList.add('out');
    inserted = false;
    renderAll();
    await wait(700);
    say('Disc ejected. Save it as a file or insert it again.');
  } else {
    inserted = true;
    renderAll();
    await wait(30);
    discEl.classList.remove('out');
    await wait(700);
  }
  busy = false;
}

async function ensureDisc(): Promise<boolean> {
  if (disc && inserted) return true;
  if (!disc) {
    await insertDisc(newDisc('My first disc'), new Map());
    return true;
  }
  say('Insert the disc first (⏏).', 'error');
  return false;
}

// ---------- editing ----------
function commit(next: Disc, keepCurrent = false) {
  disc = next;
  if (!keepCurrent) {
    const was = curId;
    const t = was ? disc.tracks.find((x) => x.id === was) : undefined;
    player.load(t ?? null);
    if (!t) curId = null;
  }
  renderAll();
  scheduleSave();
}

function guard<T>(fn: () => T): T | undefined {
  try {
    return fn();
  } catch (e) {
    say(e instanceof DiscError ? e.message : String(e), 'error');
    return undefined;
  }
}

async function addAudio(items: { title: string; blob: Blob; duration: number; kind: 'music' | 'voice' }[]) {
  if (!(await ensureDisc()) || !disc) return;
  let d = disc;
  const skipped: string[] = [];
  let added = 0;
  for (const it of items) {
    const sid = newId('s');
    try {
      d = addTrack(d, makeTrack(it.title, it.kind, sid, it.duration));
      sources.set(sid, it.blob);
      added++;
    } catch (e) {
      if (e instanceof DiscError) skipped.push(it.title);
      else throw e;
    }
  }
  commit(d, true);
  if (skipped.length) say(`Disc full. Did not fit: ${skipped.join(', ')}`, 'error');
  else if (added) say(`Added ${added} track${added > 1 ? 's' : ''}. ${formatTime(remainingSec(d))} left.`);
}

$('a-files').addEventListener('change', async (ev) => {
  const input = ev.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  input.value = '';
  if (!files.length) return;
  say('Reading audio...');
  const items: Parameters<typeof addAudio>[0] = [];
  const failed: string[] = [];
  for (const f of files) {
    try {
      const buf = await decodeBlob(f);
      items.push({
        title: f.name.replace(/\.[^.]+$/, ''),
        blob: f,
        duration: buf.duration,
        kind: 'music',
      });
    } catch {
      failed.push(f.name);
    }
  }
  if (items.length) await addAudio(items);
  if (failed.length) say(`Could not read: ${failed.join(', ')}`, 'error');
});

$('a-sample').addEventListener('click', async () => {
  say('Building the sample disc (synthesized in your browser)...');
  const tracks = await buildSampleTracks();
  let d = setDiscTitle(newDisc('Sample Mix'), 'Sample Mix');
  d = setLabel(d, { hue: 190, pattern: 'rays' });
  const src = new Map<string, Blob>();
  for (const t of tracks) {
    const sid = newId('s');
    src.set(sid, t.blob);
    d = addTrack(d, makeTrack(t.title, 'music', sid, t.durationSec));
  }
  await insertDisc(d, src);
  say('Sample disc loaded. These three tracks are original, generated by code.');
});

$('a-new').addEventListener('click', async () => {
  await insertDisc(newDisc('My disc'), new Map());
  say('Blank disc inserted: 80:00 free.');
});

$('a-open').addEventListener('change', async (ev) => {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const out = await unpackDisc(file);
    await insertDisc(out.disc, out.sources);
    say(`Inserted “${out.disc.title}”.`);
  } catch (e) {
    say(`That file is not a usable disc: ${e instanceof Error ? e.message : e}`, 'error');
  }
});

function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'disc';

$('a-save').addEventListener('click', async () => {
  if (!disc) return say('There is no disc yet.', 'error');
  try {
    download(await packDisc(disc, sources), `${slug(disc.title)}.pdisc`);
    say('Disc file saved. Send it to someone; they can insert it here.');
  } catch (e) {
    say(String(e), 'error');
  }
});

$('a-label').addEventListener('click', () => {
  if (!disc) return say('There is no disc yet.', 'error');
  download(new Blob([discSvg(disc)], { type: 'image/svg+xml' }), `${slug(disc.title)}-label.svg`);
});

// design controls
dTitle.addEventListener('input', () => {
  if (!disc || !inserted) return;
  disc = { ...disc, title: dTitle.value.slice(0, MAX_DISC_TITLE) || 'Untitled disc' };
  refreshDiscArt();
});
dHue.addEventListener('input', () => {
  if (!disc || !inserted) return;
  disc = setLabel(disc, { hue: Number(dHue.value) });
  refreshDiscArt();
});
dPattern.addEventListener('change', () => {
  if (!disc || !inserted) return;
  disc = setLabel(disc, { pattern: dPattern.value as Disc['label']['pattern'] });
  refreshDiscArt();
});
function refreshDiscArt() {
  if (disc) discEl.innerHTML = discSvg(disc);
  scheduleSave();
}

// ---------- recording ----------
let recorder: MediaRecorder | null = null;
let recStart = 0;
let recTimer = 0;

recBtn.addEventListener('click', async () => {
  if (recorder) {
    recorder.stop();
    return;
  }
  if (!(await ensureDisc()) || !disc) return;
  const room = remainingSec(disc);
  if (room < 1) return say('The disc is full.', 'error');
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    return say('Recording is not supported in this browser.', 'error');
  }
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    return say('Microphone access was denied.', 'error');
  }
  player.pause();
  const chunks: Blob[] = [];
  const rec = new MediaRecorder(stream);
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.onstop = async () => {
    clearTimeout(recTimer);
    stream.getTracks().forEach((t) => t.stop());
    recorder = null;
    recBtn.textContent = '● Record voice';
    recBtn.classList.remove('rec');
    const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
    try {
      const buf = await decodeBlob(blob);
      const limit = disc ? remainingSec(disc) : 0;
      const n = disc ? disc.tracks.filter((t) => t.kind === 'voice').length + 1 : 1;
      await addAudio([{ title: `Voice ${String(n).padStart(2, '0')}`, blob, duration: Math.min(buf.duration, limit), kind: 'voice' }]);
    } catch {
      say('The recording could not be read.', 'error');
    }
  };
  recorder = rec;
  recStart = performance.now();
  rec.start();
  recBtn.classList.add('rec');
  recTimer = window.setTimeout(() => rec.state === 'recording' && rec.stop(), room * 1000);
  say(`Recording... it stops by itself when the disc is full (${formatTime(room)} left).`);
});

// ---------- transport ----------
async function selectTrack(i: number, autoplay: boolean) {
  if (!disc || !inserted || busy) return;
  const t = disc.tracks[i];
  if (!t) return;
  curId = t.id;
  player.load(t);
  renderAll();
  if (autoplay) {
    try {
      await player.play();
    } catch {
      say('This track could not be played.', 'error');
    }
  }
}

async function togglePlay() {
  if (!disc || !inserted || !disc.tracks.length) return;
  if (!curId) return selectTrack(0, true);
  if (player.playing) player.pause();
  else {
    try {
      await player.play();
    } catch {
      say('This track could not be played.', 'error');
    }
  }
}

player.onEnded = () => {
  const i = curIndex();
  if (disc && i >= 0 && i + 1 < disc.tracks.length) void selectTrack(i + 1, true);
  else renderAll();
};

kPlay.addEventListener('click', () => void togglePlay());
kNext.addEventListener('click', () => {
  if (!disc) return;
  const i = curIndex();
  if (i + 1 < disc.tracks.length) void selectTrack(i + 1, player.playing || i < 0);
});
kPrev.addEventListener('click', () => {
  if (!disc) return;
  const i = curIndex();
  if (i < 0) return;
  if (player.position() > 3 || i === 0) {
    const was = player.playing;
    player.seek(0);
    if (!was) renderAll();
  } else void selectTrack(i - 1, player.playing);
});
kEject.addEventListener('click', () => void toggleEject());
seek.addEventListener('input', () => {
  if (player.track) player.seek((Number(seek.value) / 1000) * player.duration);
});
document.addEventListener('keydown', (e) => {
  const tag = (e.target as HTMLElement).tagName;
  if (e.code === 'Space' && !['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(tag)) {
    e.preventDefault();
    void togglePlay();
  }
});

// ---------- rendering ----------
function btn(label: string, title: string, onClick: () => void, disabled = false): HTMLButtonElement {
  const b = document.createElement('button');
  b.textContent = label;
  b.title = title;
  b.setAttribute('aria-label', title);
  b.disabled = disabled;
  b.className = 'mini';
  b.addEventListener('click', onClick);
  return b;
}

function renderToc() {
  tocEl.replaceChildren();
  const tracks = disc?.tracks ?? [];
  tocEmpty.hidden = tracks.length > 0;
  tracks.forEach((t, i) => {
    const li = document.createElement('li');
    if (t.id === curId) li.classList.add('current');
    const num = document.createElement('span');
    num.className = 'num';
    num.textContent = String(i + 1).padStart(2, '0');
    const kind = document.createElement('span');
    kind.className = 'kind';
    kind.textContent = t.kind === 'voice' ? 'VOX' : 'MUS';
    let title: HTMLElement;
    if (editing === t.id) {
      const inp = document.createElement('input');
      inp.value = t.title;
      inp.maxLength = MAX_TITLE;
      inp.setAttribute('aria-label', 'Track title');
      const done = (save: boolean) => {
        if (editing !== t.id) return;
        editing = null;
        if (save && disc) commit(renameTrack(disc, i, inp.value), true);
        else renderToc();
      };
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') done(true);
        if (e.key === 'Escape') done(false);
      });
      inp.addEventListener('blur', () => done(true));
      title = inp;
      queueMicrotask(() => inp.focus());
    } else {
      title = document.createElement('button');
      title.className = 'title';
      title.textContent = t.title;
      title.title = 'Play this track';
      title.addEventListener('click', () => void selectTrack(i, true));
    }
    const dur = document.createElement('span');
    dur.className = 'dur';
    dur.textContent = formatTime(trackDuration(t));
    const tools = document.createElement('span');
    tools.className = 'tools';
    const last = i === tracks.length - 1;
    tools.append(
      btn('↑', 'Move up', () => guard(() => commit(moveTrack(disc!, i, i - 1), true)), i === 0),
      btn('↓', 'Move down', () => guard(() => commit(moveTrack(disc!, i, i + 1), true)), last),
      btn('✎', 'Rename', () => {
        editing = t.id;
        renderToc();
      }),
      btn(
        '✂',
        'Divide at the playhead',
        () => {
          if (t.id !== curId) return say('Select and play this track, then pause where you want to cut.', 'error');
          const at = player.position();
          guard(() => {
            commit(divideTrack(disc!, i, at));
            say(`Divided at ${formatTime(at)}. The audio itself is untouched.`);
          });
        },
      ),
      btn('⛓', 'Combine with next', () => guard(() => commit(combineTracks(disc!, i))), last),
      btn('✕', 'Erase track', () => guard(() => commit(eraseTrack(disc!, i)))),
    );
    li.append(num, kind, title, dur, tools);
    tocEl.append(li);
  });
}

function renderCap() {
  capEl.replaceChildren();
  if (!disc) {
    capText.textContent = '';
    return;
  }
  disc.tracks.forEach((t, i) => {
    const s = document.createElement('i');
    s.style.width = `${(trackDuration(t) / disc!.capacitySec) * 100}%`;
    s.style.background = `hsl(${(disc!.label.hue + i * 37) % 360} 70% ${t.id === curId ? 68 : 52}%)`;
    capEl.append(s);
  });
  capText.textContent = `${formatTime(usedSec(disc))} used of ${formatTime(disc.capacitySec)} · ${formatTime(remainingSec(disc))} left`;
}

function renderAll() {
  const has = !!disc;
  editorEl.classList.toggle('locked', has && !inserted);
  lockedMsg.hidden = !(has && !inserted);
  kEject.textContent = '⏏';
  kEject.title = inserted ? 'Eject disc' : 'Insert disc';
  kEject.disabled = !has;
  if (disc) {
    dTitle.value = disc.title;
    dHue.value = String(disc.label.hue);
    dPattern.value = disc.label.pattern;
  }
  renderToc();
  renderCap();
}

function frame() {
  const i = curIndex();
  const t = disc && i >= 0 ? disc.tracks[i] : null;
  const playing = player.playing;
  discEl.classList.toggle('spin', playing);
  kPlay.textContent = playing ? '⏸' : '▶';
  const rec = recorder ? (performance.now() - recStart) / 1000 : 0;
  if (recorder) recBtn.textContent = `■ Stop recording ${formatTime(rec)}`;

  if (!disc) {
    lcdTrk.textContent = 'TRK --/--';
    lcdTitle.textContent = 'NO DISC';
    lcdRemain.textContent = 'REMAIN --:--';
    lcdTime.textContent = '00:00 / 00:00';
    lcdState.textContent = 'STOP';
  } else if (!inserted) {
    lcdTrk.textContent = 'TRK --/--';
    lcdTitle.textContent = 'DISC OUT';
    lcdRemain.textContent = 'REMAIN --:--';
    lcdTime.textContent = '00:00 / 00:00';
    lcdState.textContent = 'EJECT';
  } else {
    lcdTrk.textContent = `TRK ${t ? String(i + 1).padStart(2, '0') : '--'}/${String(disc.tracks.length).padStart(2, '0')}`;
    const text = recorder ? 'REC' : t ? t.title : disc.title;
    lcdTitle.textContent = text;
    lcdTitle.classList.toggle('marquee', text.length > 20);
    lcdRemain.textContent = recorder
      ? `REC ${formatTime(rec)}`
      : `REMAIN ${formatTime(remainingSec(disc))}`;
    lcdTime.textContent = t ? `${formatTime(player.position())} / ${formatTime(player.duration)}` : '00:00 / 00:00';
    lcdState.textContent = recorder ? 'REC' : playing ? 'PLAY' : t ? 'PAUSE' : 'STOP';
  }
  if (t && document.activeElement !== seek) {
    seek.value = String(player.duration ? (player.position() / player.duration) * 1000 : 0);
  } else if (!t) seek.value = '0';
  seek.disabled = !t;
  kPlay.disabled = !disc || !inserted || !disc.tracks.length;
  kPrev.disabled = kNext.disabled = !t;
  requestAnimationFrame(frame);
}

renderAll();
requestAnimationFrame(frame);
say('Start with the sample disc, or make a blank one.');

void (async () => {
  try {
    const saved = await loadCurrent();
    if (!saved || disc) return;
    const out = await unpackDisc(saved);
    disc = out.disc;
    sources = out.sources;
    inserted = true;
    discEl.innerHTML = discSvg(disc);
    renderAll();
    discEl.classList.remove('out');
    say(`Restored “${disc.title}” from this browser.`);
  } catch {
    /* nothing saved, or the saved disc is unreadable: start fresh */
  }
})();
