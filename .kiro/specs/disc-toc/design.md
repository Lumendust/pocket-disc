# Design: disc, TOC and .pdisc file

## Model (`src/toc.ts`)

```
Disc    { title, capacitySec, tracks: Track[], label: { hue, pattern } }
Track   { id, title, kind: 'music' | 'voice', segments: Segment[] }
Segment { sourceId, start, end }   // seconds inside an audio source
```

A track is a list of segments, so divide and combine are TOC-only:
- divide: split the segment containing the cut into two segments of the same source.
- combine: concatenate segment lists, merging neighbours that are contiguous in the same source.

## Correctness properties (tested in `src/toc.test.ts`)

- P1: usedSec is the sum of all segment lengths and never exceeds capacity after addTrack.
- P2: divide keeps total duration and the exact audio ranges.
- P3: combine(divide(d, i, t), i) has the same segments as d for any valid t.
- P4: no operation mutates its input.

## File format (`src/pdisc.ts`)

`"PDSC1"` | u32le header length | header JSON | source blobs in header order.
Header: `{ version, disc, sources: [{ id, type, size }] }`.
Unpack checks: magic, header length bound (1 MiB), each source fits inside the file, every segment references a known source, numbers are finite and ranges are positive.

## Playback (`src/player.ts`)

Segments are scheduled back to back with `AudioBufferSourceNode.start(when, offset, duration)` on one AudioContext clock. Pause stores the position and stops nodes. Seek restarts scheduling from an offset. A generation counter ignores `onended` from stopped nodes.
