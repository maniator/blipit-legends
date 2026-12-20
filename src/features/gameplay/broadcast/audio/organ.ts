import { audienceAt, type AudienceRecordings, audienceSamples } from "./audience";
import { type AudioGraph, type Source, start, stop } from "./mixer";
import type { MusicCue } from "./musicCue";
import { instrumentalReply, OrganBook, type Performance } from "./score";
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
  private fill: Source | null = null;
  private replyTimer?: ReturnType<typeof setTimeout>;
  private piece?: Performance;
  private failed?: Performance;
  private music?: AudioBuffer;
  private crowd?: AudioBuffer;
  private downbeat = 0;
  private readonly fading = new Set<Source>();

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
    clearTimeout(this.replyTimer);
    this.replyTimer = undefined;
    stop(this.answers, fadeAt);
    this.answers = null;
  }

  silence(fadeAt?: number) {
    // A cut starts a short fade. Pause can then suspend the audio clock
    // before that fade ends. Disconnect its tails on a hard stop, or they
    // play into the next pitch when the clock resumes.
    for (const tail of this.fading) {
      if (fadeAt === undefined) stop(tail);
      if (tail.ended) this.fading.delete(tail);
    }
    if (fadeAt !== undefined && this.source) {
      this.fading.add(this.source);
      if (this.fill) this.fading.add(this.fill);
      if (this.answers) this.fading.add(this.answers);
    }
    stop(this.source, fadeAt);
    stop(this.fill, fadeAt);
    this.fill = null;
    this.source = null;
    this.muteAudience(fadeAt);
  }

  /** The second and fourth bars are the stands' turns. Check just before
   * each downbeat, allowing a long call to finish between the two. */
  private waitForReply(
    graph: AudioGraph,
    piece: Performance,
    speechPending: () => boolean,
    at: number,
  ) {
    const { context } = graph;
    const when = this.downbeat + at;
    this.replyTimer = setTimeout(
      () => {
        this.replyTimer = undefined;
        if (!this.active || !this.crowd) return;
        const late = Math.max(0, context.currentTime - when);
        if (at + late >= piece.seconds) return;
        try {
          // Once the exchange finishes, use the remaining crowd track from
          // its original position. Never replay claps from an earlier bar.
          if (!speechPending()) {
            this.answers = start(context, this.crowd, {
              gain: graph.answerGain,
              when,
              offset: at + late,
              strength: 1,
            });
            return;
          }
          const next = piece.responses.find((beat) => beat.at >= piece.seconds / 2);
          if (next && next.at > at) this.waitForReply(graph, piece, speechPending, next.at);
          const reply = instrumentalReply(piece, at);
          if (late < reply.seconds)
            this.fill = start(context, buffer(context, organSamples(reply)), {
              gain: graph.musicGain,
              when,
              offset: late,
              strength: 1,
            });
        } catch {
          // A failed optional response must not interrupt the main phrase.
        }
      },
      (when - context.currentTime) * 1000 - 60,
    );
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
      if (
        crowd &&
        this.crowd &&
        !this.answers &&
        this.replyTimer === undefined &&
        this.active &&
        position < piece.seconds
      ) {
        if (cue.song === "break" && cue.speechPending?.())
          this.waitForReply(graph, piece, cue.speechPending, piece.responses[0].at);
        else
          this.answers = start(context, this.crowd, {
            gain: graph.answerGain,
            offset: position,
            strength: 1,
          });
      }
      return this.active ? Math.max(0, piece.seconds - position) : 0;
    } catch {
      // A failed Web Audio allocation cannot take down the renderer or
      // trigger another synthesis attempt on every frame of the same cut.
      this.failed = piece;
      // The clock is still running. Let the preceding phrase finish its fade.
      this.silence(context.currentTime);
      return 0;
    }
  }
}
