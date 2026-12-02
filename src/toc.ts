/**
 * Disc model. A disc is a table of contents (TOC) over immutable audio sources.
 * Every edit (move, rename, erase, divide, combine) only rewrites the TOC and
 * never touches audio data, like the editing model of the original format.
 * All functions are pure and return a new Disc.
 */

export const DEFAULT_CAPACITY_SEC = 80 * 60;
export const MAX_TITLE = 40;
export const MAX_DISC_TITLE = 32;
const EPS = 1e-6;

export type TrackKind = 'music' | 'voice';

export interface Segment {
  sourceId: string;
  /** seconds into the source */
  start: number;
  end: number;
}

export interface Track {
  id: string;
  title: string;
  kind: TrackKind;
  segments: Segment[];
}

export type LabelPattern = 'rings' | 'rays' | 'dots';

export interface Label {
  hue: number; // 0-360
  pattern: LabelPattern;
}

export interface Disc {
  title: string;
  capacitySec: number;
  tracks: Track[];
  label: Label;
}

export class DiscError extends Error {
  constructor(
    public code: 'full' | 'range' | 'invalid',
    message: string,
  ) {
    super(message);
    this.name = 'DiscError';
  }
}

export function newDisc(title = 'Untitled disc', capacitySec = DEFAULT_CAPACITY_SEC): Disc {
  return {
    title: clampTitle(title, MAX_DISC_TITLE),
    capacitySec,
    tracks: [],
    label: { hue: 270, pattern: 'rings' },
  };
}

export function clampTitle(s: string, max = MAX_TITLE): string {
  return Array.from(s.trim()).slice(0, max).join('');
}

export const segmentDuration = (s: Segment) => s.end - s.start;
export const trackDuration = (t: Track) => t.segments.reduce((a, s) => a + segmentDuration(s), 0);
export const usedSec = (d: Disc) => d.tracks.reduce((a, t) => a + trackDuration(t), 0);
export const remainingSec = (d: Disc) => Math.max(0, d.capacitySec - usedSec(d));

let counter = 0;
export function newId(prefix = 't'): string {
  counter += 1;
  const rnd =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rnd}-${counter}`;
}

export function makeTrack(
  title: string,
  kind: TrackKind,
  sourceId: string,
  durationSec: number,
): Track {
  return {
    id: newId('t'),
    title: clampTitle(title) || 'Untitled',
    kind,
    segments: [{ sourceId, start: 0, end: durationSec }],
  };
}

function checkIndex(d: Disc, i: number) {
  if (!Number.isInteger(i) || i < 0 || i >= d.tracks.length) {
    throw new DiscError('range', `No track at index ${i}`);
  }
}

export function addTrack(d: Disc, track: Track): Disc {
  const dur = trackDuration(track);
  if (!(dur > 0)) throw new DiscError('invalid', 'Track has no audio');
  if (dur > remainingSec(d) + EPS) {
    throw new DiscError('full', 'Not enough space left on the disc');
  }
  return { ...d, tracks: [...d.tracks, track] };
}

export function moveTrack(d: Disc, from: number, to: number): Disc {
  checkIndex(d, from);
  checkIndex(d, to);
  const tracks = d.tracks.slice();
  const [t] = tracks.splice(from, 1);
  tracks.splice(to, 0, t);
  return { ...d, tracks };
}

export function renameTrack(d: Disc, i: number, title: string): Disc {
  checkIndex(d, i);
  const tracks = d.tracks.slice();
  tracks[i] = { ...tracks[i], title: clampTitle(title) || 'Untitled' };
  return { ...d, tracks };
}

export function eraseTrack(d: Disc, i: number): Disc {
  checkIndex(d, i);
  return { ...d, tracks: d.tracks.filter((_, k) => k !== i) };
}

/** Split track i at `atSec` seconds from its start. */
export function divideTrack(d: Disc, i: number, atSec: number): Disc {
  checkIndex(d, i);
  const t = d.tracks[i];
  const total = trackDuration(t);
  if (!Number.isFinite(atSec) || atSec <= EPS || atSec >= total - EPS) {
    throw new DiscError('range', 'Divide point must be inside the track');
  }
  const a: Segment[] = [];
  const b: Segment[] = [];
  let acc = 0;
  for (const s of t.segments) {
    const len = segmentDuration(s);
    if (acc + len <= atSec + EPS) {
      a.push(s);
    } else if (acc >= atSec - EPS) {
      b.push(s);
    } else {
      const cut = s.start + (atSec - acc);
      a.push({ ...s, end: cut });
      b.push({ ...s, start: cut });
    }
    acc += len;
  }
  const first: Track = { ...t, segments: a };
  const second: Track = {
    id: newId('t'),
    kind: t.kind,
    title: clampTitle(`${t.title} (2)`),
    segments: b,
  };
  const tracks = d.tracks.slice();
  tracks.splice(i, 1, first, second);
  return { ...d, tracks };
}

/** Join track i and track i+1 into one track. */
export function combineTracks(d: Disc, i: number): Disc {
  checkIndex(d, i);
  checkIndex(d, i + 1);
  const a = d.tracks[i];
  const b = d.tracks[i + 1];
  const segs: Segment[] = [];
  for (const s of [...a.segments, ...b.segments]) {
    const last = segs[segs.length - 1];
    if (last && last.sourceId === s.sourceId && Math.abs(last.end - s.start) < EPS) {
      segs[segs.length - 1] = { ...last, end: s.end };
    } else {
      segs.push({ ...s });
    }
  }
  const merged: Track = {
    ...a,
    kind: a.kind === b.kind ? a.kind : 'music',
    segments: segs,
  };
  const tracks = d.tracks.slice();
  tracks.splice(i, 2, merged);
  return { ...d, tracks };
}

export function setDiscTitle(d: Disc, title: string): Disc {
  return { ...d, title: clampTitle(title, MAX_DISC_TITLE) || 'Untitled disc' };
}

export function setLabel(d: Disc, label: Partial<Label>): Disc {
  return { ...d, label: { ...d.label, ...label } };
}

/** Source ids still referenced by at least one track. */
export function referencedSources(d: Disc): Set<string> {
  const out = new Set<string>();
  for (const t of d.tracks) for (const s of t.segments) out.add(s.sourceId);
  return out;
}

/** mm:ss */
export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
