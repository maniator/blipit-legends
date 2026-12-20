import { audienceAt, type AudienceRecordings, audienceSamples } from "./audience";
import { type AudioGraph, type Source, start, stop } from "./mixer";
import type { MusicCue } from "./musicCue";
import { OrganBook, type Performance } from "./score";
import { organSamples, SAMPLE_RATE } from "./tonewheel";

interface Playback {
  cue: MusicCue;
  crowd?: AudienceRecordings;
}

function buffer(context: AudioContext, samples: Float32Array) {
  const result = context.createBuffer(1, samples.length, SAMPLE_RATE);
  result.getChannelData(0).set(samples);
  return result;
}

/** One score per game mixer. Keep only the current phrase for a mid-cut
 * resume. Neither a natural end nor a later graphics frame restarts it. */
export class BallparkOrgan {
  private book = new OrganBook();
  private source: Source | null = null;
  private answers: Source | null = null;
  private piece?: Performance;
  private failed?: Performance;
  private music?: AudioBuffer;
  private crowd?: AudioBuffer;
  private downbeat = 0;

  get active() {
    return Boolean(this.source && !this.source.ended);
  }

  audience(graph: AudioGraph) {
    if (!this.active || !this.piece?.responses.length) return;
    const beat = audienceAt(this.piece, graph.context.currentTime - this.downbeat);
    if (beat) beat.audible = Boolean(this.answers && !this.answers.ended);
    return beat;
  }

  muteAudience(fadeAt?: number) {
    stop(this.answers, fadeAt);
    this.answers = null;
  }

  silence(fadeAt?: number) {
    stop(this.source, fadeAt);
    this.source = null;
    this.muteAudience(fadeAt);
  }

  follow(graph: AudioGraph, { cue, crowd }: Playback) {
    const piece = this.book.choose(cue);
    if (piece !== this.piece) {
      this.silence(graph.context.currentTime);
      this.piece = piece;
      this.music = this.crowd = undefined;
    }
    const { context } = graph;
    const { elapsed } = cue;
    if (this.failed === piece || !context.createBuffer || !Number.isFinite(elapsed) || elapsed < 0)
      return 0;
    if (!this.source && elapsed >= piece.seconds - 0.12) return 0;
    try {
      this.music ??= buffer(context, organSamples(piece));
      if (crowd && piece.responses.length)
        this.crowd ??= buffer(context, audienceSamples(piece, crowd));
      if (!this.source) {
        this.downbeat = context.currentTime - elapsed;
        this.source = start(context, this.music, {
          gain: graph.musicGain,
          offset: elapsed,
          strength: 1,
        });
      }
      const position = context.currentTime - this.downbeat;
      if (crowd && this.crowd && !this.answers && this.active && position < piece.seconds)
        this.answers = start(context, this.crowd, {
          gain: graph.answerGain,
          offset: position,
          strength: 1,
        });
      return this.active ? Math.max(0, piece.seconds - position) : 0;
    } catch {
      // A failed Web Audio allocation cannot take down the renderer or
      // trigger another synthesis attempt on every frame of the same cut.
      this.failed = piece;
      this.silence();
      return 0;
    }
  }
}
