import { describe, expect, it } from 'vitest';
import { packDisc, unpackDisc } from './pdisc';
import { addTrack, divideTrack, makeTrack, newDisc } from './toc';

const blob = (bytes: number[], type = 'audio/wav') => new Blob([new Uint8Array(bytes)], { type });

describe('.pdisc container', () => {
  it('round-trips a disc and its sources', async () => {
    let d = newDisc('Mix for Sam', 600);
    d = addTrack(d, makeTrack('One', 'music', 'a', 10));
    d = addTrack(d, makeTrack('Hello', 'voice', 'b', 5));
    d = divideTrack(d, 0, 4);
    const sources = new Map([
      ['a', blob([1, 2, 3, 4])],
      ['b', blob([9, 8, 7], 'audio/webm')],
      ['unused', blob([0])],
    ]);
    const packed = await packDisc(d, sources);
    const out = await unpackDisc(packed);
    expect(out.disc).toEqual(d);
    expect([...out.sources.keys()].sort()).toEqual(['a', 'b']);
    expect(new Uint8Array(await out.sources.get('a')!.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4]));
    expect(out.sources.get('b')!.type).toBe('audio/webm');
  });

  it('rejects files with the wrong magic', async () => {
    await expect(unpackDisc(new Blob(['hello world, not a disc']))).rejects.toThrow();
  });

  it('rejects truncated files', async () => {
    let d = newDisc('T', 600);
    d = addTrack(d, makeTrack('One', 'music', 'a', 10));
    const packed = await packDisc(d, new Map([['a', blob([1, 2, 3, 4, 5, 6, 7, 8])]]));
    await expect(unpackDisc(packed.slice(0, packed.size - 3))).rejects.toThrow(/truncated/);
  });

  it('rejects segments that reference unknown sources', async () => {
    const header = JSON.stringify({
      version: 1,
      disc: {
        title: 'x',
        capacitySec: 60,
        label: { hue: 1, pattern: 'rings' },
        tracks: [{ id: 't', title: 't', kind: 'music', segments: [{ sourceId: 'ghost', start: 0, end: 1 }] }],
      },
      sources: [],
    });
    const h = new TextEncoder().encode(header);
    const len = new ArrayBuffer(4);
    new DataView(len).setUint32(0, h.byteLength, true);
    await expect(unpackDisc(new Blob(['PDSC1', len, h]))).rejects.toThrow(/unknown source/);
  });
});
