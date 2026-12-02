/** Audio helpers: decoding, WAV encoding and the built-in sample tracks (all synthesized in code). */

export async function decodeBlob(blob: Blob): Promise<AudioBuffer> {
  const data = await blob.arrayBuffer();
  // OfflineAudioContext decodes without a user gesture; the result plays in any context.
  const ctx = new OfflineAudioContext(1, 1, 44100);
  return ctx.decodeAudioData(data);
}

export function encodeWav(buf: AudioBuffer): Blob {
  const ch = buf.numberOfChannels;
  const frames = buf.length;
  const bytes = 44 + frames * ch * 2;
  const out = new DataView(new ArrayBuffer(bytes));
  const w = (o: number, s: string) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF');
  out.setUint32(4, bytes - 8, true);
  w(8, 'WAVEfmt ');
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, ch, true);
  out.setUint32(24, buf.sampleRate, true);
  out.setUint32(28, buf.sampleRate * ch * 2, true);
  out.setUint16(32, ch * 2, true);
  out.setUint16(34, 16, true);
  w(36, 'data');
  out.setUint32(40, frames * ch * 2, true);
  const chans = Array.from({ length: ch }, (_, c) => buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < ch; c++) {
      const s = Math.max(-1, Math.min(1, chans[c][i]));
      out.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([out.buffer], { type: 'audio/wav' });
}

// ---------- sample tracks ----------

interface Note {
  t: number;
  dur: number;
  midi: number;
  type: OscillatorType;
  gain: number;
  attack?: number;
  detune?: number;
}

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const SR = 22050;

async function render(seconds: number, notes: Note[]): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(1, Math.ceil(SR * seconds), SR);
  const master = ctx.createGain();
  master.gain.value = 0.5;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(ctx.destination);
  for (const n of notes) {
    const osc = ctx.createOscillator();
    osc.type = n.type;
    osc.frequency.value = mtof(n.midi);
    if (n.detune) osc.detune.value = n.detune;
    const g = ctx.createGain();
    const a = n.attack ?? 0.01;
    g.gain.setValueAtTime(0, n.t);
    g.gain.linearRampToValueAtTime(n.gain, n.t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, n.t + n.dur);
    osc.connect(g).connect(master);
    osc.start(n.t);
    osc.stop(n.t + n.dur + 0.05);
  }
  return ctx.startRendering();
}

const CHORDS = [
  [57, 60, 64], // Am
  [53, 57, 60], // F
  [60, 64, 67], // C
  [55, 59, 62], // G
];

function neonArp(): Note[] {
  const notes: Note[] = [];
  const step = 0.25;
  for (let bar = 0; bar < 12; bar++) {
    const chord = CHORDS[bar % 4];
    const t0 = bar * 2;
    notes.push({ t: t0, dur: 1.9, midi: chord[0] - 24, type: 'sine', gain: 0.5 });
    for (let i = 0; i < 8; i++) {
      const m = chord[[0, 1, 2, 1][i % 4]] + (i >= 4 ? 12 : 0);
      notes.push({ t: t0 + i * step, dur: 0.22, midi: m, type: 'square', gain: 0.12 });
    }
  }
  return notes;
}

function slowTide(): Note[] {
  const notes: Note[] = [];
  const pent = [69, 72, 74, 76, 79, 81];
  let seed = 7;
  const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  for (let i = 0; i < 4; i++) {
    const chord = CHORDS[i];
    for (const m of chord) {
      notes.push({ t: i * 6, dur: 6.5, midi: m, type: 'sine', gain: 0.22, attack: 1.2 });
      notes.push({ t: i * 6, dur: 6.5, midi: m, type: 'sine', gain: 0.12, attack: 1.5, detune: 8 });
    }
  }
  for (let t = 1; t < 22; t += 1.5 + rnd()) {
    notes.push({ t, dur: 2.2, midi: pent[Math.floor(rnd() * pent.length)], type: 'triangle', gain: 0.18 });
  }
  return notes;
}

function nightDrive(): Note[] {
  const notes: Note[] = [];
  const beat = 60 / 100;
  const roots = [45, 41, 48, 43];
  for (let bar = 0; bar < 10; bar++) {
    const root = roots[bar % 4];
    const t0 = bar * 4 * beat;
    for (let i = 0; i < 8; i++) {
      const m = root + (i % 4 === 3 ? 12 : 0);
      notes.push({ t: t0 + i * beat / 2, dur: beat * 0.45, midi: m, type: 'sawtooth', gain: 0.2 });
    }
    const lead = [69, 72, 76, 72][bar % 4];
    notes.push({ t: t0 + beat, dur: beat * 1.5, midi: lead, type: 'square', gain: 0.1, attack: 0.03 });
    notes.push({ t: t0 + 3 * beat, dur: beat * 0.9, midi: lead + 7, type: 'square', gain: 0.08, attack: 0.03 });
  }
  return notes;
}

export interface SampleTrack {
  title: string;
  blob: Blob;
  durationSec: number;
}

export async function buildSampleTracks(): Promise<SampleTrack[]> {
  const specs: [string, number, Note[]][] = [
    ['Neon Arp', 24, neonArp()],
    ['Slow Tide', 25, slowTide()],
    ['Night Drive', 24, nightDrive()],
  ];
  const out: SampleTrack[] = [];
  for (const [title, secs, notes] of specs) {
    const buf = await render(secs, notes);
    out.push({ title, blob: encodeWav(buf), durationSec: buf.duration });
  }
  return out;
}
