import { describe, expect, it } from 'vitest';
import {
  addTrack,
  combineTracks,
  divideTrack,
  eraseTrack,
  makeTrack,
  moveTrack,
  newDisc,
  remainingSec,
  renameTrack,
  trackDuration,
  usedSec,
  clampTitle,
  DiscError,
  MAX_TITLE,
} from './toc';

const disc3 = () => {
  let d = newDisc('Test', 100);
  d = addTrack(d, makeTrack('A', 'music', 's1', 30));
  d = addTrack(d, makeTrack('B', 'music', 's2', 20));
  d = addTrack(d, makeTrack('C', 'voice', 's3', 10));
  return d;
};

describe('capacity', () => {
  it('tracks used and remaining time', () => {
    const d = disc3();
    expect(usedSec(d)).toBe(60);
    expect(remainingSec(d)).toBe(40);
  });
  it('rejects a track that does not fit', () => {
    const d = disc3();
    expect(() => addTrack(d, makeTrack('Big', 'music', 's4', 41))).toThrow(DiscError);
    expect(addTrack(d, makeTrack('Fit', 'music', 's4', 40)).tracks).toHaveLength(4);
  });
  it('rejects empty tracks', () => {
    expect(() => addTrack(newDisc(), makeTrack('X', 'music', 's', 0))).toThrow(DiscError);
  });
});

describe('edit operations', () => {
  it('moves tracks', () => {
    const d = moveTrack(disc3(), 0, 2);
    expect(d.tracks.map((t) => t.title)).toEqual(['B', 'C', 'A']);
  });
  it('renames with the title limit', () => {
    const d = renameTrack(disc3(), 1, 'x'.repeat(100));
    expect(d.tracks[1].title).toHaveLength(MAX_TITLE);
    expect(clampTitle('   ')).toBe('');
  });
  it('erases and frees space', () => {
    const d = eraseTrack(disc3(), 0);
    expect(d.tracks.map((t) => t.title)).toEqual(['B', 'C']);
    expect(remainingSec(d)).toBe(70);
  });
  it('does not mutate the input', () => {
    const d = disc3();
    const snapshot = JSON.stringify(d);
    moveTrack(d, 0, 1);
    divideTrack(d, 0, 10);
    eraseTrack(d, 1);
    expect(JSON.stringify(d)).toBe(snapshot);
  });
  it('throws on bad indexes', () => {
    expect(() => moveTrack(disc3(), 0, 9)).toThrow(DiscError);
    expect(() => eraseTrack(disc3(), -1)).toThrow(DiscError);
  });
});

describe('divide and combine', () => {
  it('divides without changing total length or audio', () => {
    const d = divideTrack(disc3(), 0, 12);
    expect(d.tracks).toHaveLength(4);
    expect(trackDuration(d.tracks[0])).toBe(12);
    expect(trackDuration(d.tracks[1])).toBe(18);
    expect(d.tracks[1].segments[0]).toEqual({ sourceId: 's1', start: 12, end: 30 });
    expect(usedSec(d)).toBe(60);
  });
  it('rejects divide points at or outside the edges', () => {
    expect(() => divideTrack(disc3(), 0, 0)).toThrow(DiscError);
    expect(() => divideTrack(disc3(), 0, 30)).toThrow(DiscError);
    expect(() => divideTrack(disc3(), 0, Number.NaN)).toThrow(DiscError);
  });
  it('combine undoes divide', () => {
    const original = disc3();
    const round = combineTracks(divideTrack(original, 0, 12), 0);
    expect(round.tracks[0].segments).toEqual(original.tracks[0].segments);
    expect(round.tracks).toHaveLength(3);
  });
  it('combines tracks from different sources into one multi-segment track', () => {
    const d = combineTracks(disc3(), 0);
    expect(d.tracks).toHaveLength(2);
    expect(d.tracks[0].segments).toHaveLength(2);
    expect(trackDuration(d.tracks[0])).toBe(50);
  });
  it('divides across a segment boundary', () => {
    const d = divideTrack(combineTracks(disc3(), 0), 0, 30);
    expect(d.tracks[0].segments).toEqual([{ sourceId: 's1', start: 0, end: 30 }]);
    expect(d.tracks[1].segments).toEqual([{ sourceId: 's2', start: 0, end: 20 }]);
  });
  it('cannot combine the last track', () => {
    expect(() => combineTracks(disc3(), 2)).toThrow(DiscError);
  });
});
