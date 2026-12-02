import { type Track, trackDuration } from './toc';

/**
 * Plays one track at a time. A track may be several segments of several sources;
 * segments are scheduled back to back on the Web Audio clock (gapless).
 */
export class Player {
  private ctx?: AudioContext;
  private nodes: AudioBufferSourceNode[] = [];
  private gen = 0;
  private offset = 0;
  private startedAt = 0;
  track: Track | null = null;
  playing = false;
  onEnded: () => void = () => {};

  constructor(private resolve: (sourceId: string) => Promise<AudioBuffer>) {}

  get duration(): number {
    return this.track ? trackDuration(this.track) : 0;
  }

  position(): number {
    if (!this.track) return 0;
    const p = this.playing && this.ctx ? this.offset + (this.ctx.currentTime - this.startedAt) : this.offset;
    return Math.min(Math.max(0, p), this.duration);
  }

  load(track: Track | null) {
    this.halt();
    this.track = track;
    this.offset = 0;
  }

  async play() {
    const track = this.track;
    if (!track || this.playing) return;
    const gen = ++this.gen;
    this.ctx ??= new AudioContext();
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    const bufs = await Promise.all(track.segments.map((s) => this.resolve(s.sourceId)));
    if (gen !== this.gen) return; // stopped or replaced while decoding
    const ctx = this.ctx;
    let when = ctx.currentTime + 0.05;
    this.startedAt = when;
    let acc = 0;
    const nodes: AudioBufferSourceNode[] = [];
    track.segments.forEach((seg, i) => {
      const len = seg.end - seg.start;
      if (acc + len <= this.offset) {
        acc += len;
        return;
      }
      const skip = Math.max(0, this.offset - acc);
      const node = ctx.createBufferSource();
      node.buffer = bufs[i];
      node.connect(ctx.destination);
      node.start(when, seg.start + skip, len - skip);
      when += len - skip;
      nodes.push(node);
      acc += len;
    });
    this.nodes = nodes;
    this.playing = true;
    const last = nodes[nodes.length - 1];
    if (last) {
      last.onended = () => {
        if (gen !== this.gen) return;
        this.playing = false;
        this.offset = 0;
        this.nodes = [];
        this.onEnded();
      };
    }
  }

  pause() {
    if (!this.playing) return;
    this.offset = this.position();
    this.halt();
  }

  seek(sec: number) {
    if (!this.track) return;
    const wasPlaying = this.playing;
    this.halt();
    this.offset = Math.min(Math.max(0, sec), Math.max(0, this.duration - 0.05));
    if (wasPlaying) void this.play();
  }

  stop() {
    this.halt();
    this.offset = 0;
  }

  private halt() {
    this.gen++;
    this.playing = false;
    for (const n of this.nodes) {
      n.onended = null;
      try {
        n.stop();
      } catch {
        /* already stopped */
      }
    }
    this.nodes = [];
  }
}
