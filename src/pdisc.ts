/**
 * .pdisc container: the "disc" you can eject, keep and hand to someone.
 *
 * Layout: "PDSC1" | u32le headerLength | header JSON (utf-8) | source blobs back to back.
 * The header lists the disc TOC and the byte size of each source in order.
 * Files are untrusted input, so unpack validates everything.
 */
import { type Disc, type Track, type Segment, referencedSources, MAX_TITLE, MAX_DISC_TITLE } from './toc';

const MAGIC = 'PDSC1';
const MAX_HEADER = 1 << 20; // 1 MiB

interface SourceMeta {
  id: string;
  type: string;
  size: number;
}

export interface UnpackedDisc {
  disc: Disc;
  sources: Map<string, Blob>;
}

export async function packDisc(disc: Disc, sources: Map<string, Blob>): Promise<Blob> {
  const used = [...referencedSources(disc)];
  const metas: SourceMeta[] = used.map((id) => {
    const b = sources.get(id);
    if (!b) throw new Error(`Missing audio source ${id}`);
    return { id, type: b.type || 'application/octet-stream', size: b.size };
  });
  const header = new TextEncoder().encode(JSON.stringify({ version: 1, disc, sources: metas }));
  const lenBuf = new ArrayBuffer(4);
  new DataView(lenBuf).setUint32(0, header.byteLength, true);
  const parts: BlobPart[] = [MAGIC, lenBuf, header as BlobPart];
  for (const id of used) parts.push(sources.get(id)!);
  return new Blob(parts, { type: 'application/x-pocket-disc' });
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function parseDisc(raw: unknown, sourceIds: Set<string>): Disc {
  if (!isObj(raw)) throw new Error('Bad disc');
  const { title, capacitySec, tracks, label } = raw;
  if (typeof title !== 'string' || title.length > MAX_DISC_TITLE * 4) throw new Error('Bad disc title');
  if (!isNum(capacitySec) || capacitySec <= 0 || capacitySec > 24 * 3600) throw new Error('Bad capacity');
  if (!Array.isArray(tracks) || tracks.length > 999) throw new Error('Bad track list');
  if (!isObj(label) || !isNum(label.hue) || !['rings', 'rays', 'dots'].includes(label.pattern as string)) {
    throw new Error('Bad label');
  }
  const outTracks: Track[] = tracks.map((t) => {
    if (!isObj(t) || typeof t.id !== 'string' || typeof t.title !== 'string') throw new Error('Bad track');
    if (t.title.length > MAX_TITLE * 4) throw new Error('Bad track title');
    if (t.kind !== 'music' && t.kind !== 'voice') throw new Error('Bad track kind');
    if (!Array.isArray(t.segments) || t.segments.length === 0 || t.segments.length > 10000) {
      throw new Error('Bad segments');
    }
    const segments: Segment[] = t.segments.map((s) => {
      if (!isObj(s) || typeof s.sourceId !== 'string' || !sourceIds.has(s.sourceId)) {
        throw new Error('Segment references unknown source');
      }
      if (!isNum(s.start) || !isNum(s.end) || s.start < 0 || s.end <= s.start) throw new Error('Bad segment range');
      return { sourceId: s.sourceId, start: s.start, end: s.end };
    });
    return { id: t.id, title: t.title, kind: t.kind, segments };
  });
  return {
    title,
    capacitySec,
    tracks: outTracks,
    label: { hue: ((label.hue % 360) + 360) % 360, pattern: label.pattern as Disc['label']['pattern'] },
  };
}

export async function unpackDisc(file: Blob): Promise<UnpackedDisc> {
  const magic = await file.slice(0, MAGIC.length).text();
  if (magic !== MAGIC) throw new Error('Not a Pocket Disc file');
  const lenView = new DataView(await file.slice(MAGIC.length, MAGIC.length + 4).arrayBuffer());
  const headerLen = lenView.getUint32(0, true);
  const headerStart = MAGIC.length + 4;
  if (headerLen === 0 || headerLen > MAX_HEADER || headerStart + headerLen > file.size) {
    throw new Error('Corrupt header');
  }
  const header: unknown = JSON.parse(await file.slice(headerStart, headerStart + headerLen).text());
  if (!isObj(header) || header.version !== 1 || !Array.isArray(header.sources)) {
    throw new Error('Unsupported disc version');
  }
  const sources = new Map<string, Blob>();
  let offset = headerStart + headerLen;
  for (const m of header.sources) {
    if (!isObj(m) || typeof m.id !== 'string' || typeof m.type !== 'string' || !isNum(m.size) || m.size < 0) {
      throw new Error('Bad source entry');
    }
    if (offset + m.size > file.size) throw new Error('Disc file is truncated');
    sources.set(m.id, file.slice(offset, offset + m.size, m.type));
    offset += m.size;
  }
  const disc = parseDisc(header.disc, new Set(sources.keys()));
  return { disc, sources };
}
