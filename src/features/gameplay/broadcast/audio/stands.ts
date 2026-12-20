import { type AudioGraph, type Source, start, stop } from "./mixer";
import type { SoundBank } from "./soundBank";
import type { BroadcastCue, CueOptions } from "./types";

// Alternate the swell, crest and receding sections of the 4.5 s CC0 stand
// recording. A succession of home outs should not replay one identical yell.
const applause = [
  { offset: 0, level: 0.83, attack: 0.024 },
  { offset: 1.72, level: 0.91, attack: 0.08 },
  { offset: 0.33, level: 0.62, attack: 0.055 },
  { offset: 2.06, level: 0.98, attack: 0.043 },
  { offset: 0.86, level: 0.67, attack: 0.068 },
  { offset: 1.42, level: 0.74, attack: 0.045 },
];

/** One live crowd reaction. A walk-off starts with the nearby section
 * erupting, then crosses into the whole park as the team reaches home. */
export class StandResponse {
  private turn = 0;
  private visitor = 0;
  private sources: Source[] = [];

  get active() {
    return this.sources.some((source) => !source.ended);
  }

  get celebrating() {
    return this.sources.length === 2 && this.active;
  }

  stop(at?: number) {
    for (const source of this.sources) stop(source, at);
    this.sources = [];
  }

  play(
    graph: AudioGraph,
    sound: BroadcastCue,
    buffer: AudioBuffer,
    options: CueOptions,
    bank: SoundBank,
  ) {
    const { context, reactionGain: gain } = graph;
    this.stop(context.currentTime);
    const nearby = bank.get("applause");
    if (sound === "cheer" && options.celebration && nearby) {
      // The two equal time constants keep the sum within the original
      // reaction bus budget. No timers can restart audio after mute.
      const rally = options.celebration === "rally";
      const when = context.currentTime + (rally ? 1.12 : 2);
      const attack = 0.55;
      const strength = (options.strength ?? 1) * (rally ? 0.82 : 1);
      const fans = start(context, nearby, { gain, strength });
      fans.trim?.gain.setTargetAtTime(0, when, attack);
      const park = start(context, buffer, {
        gain,
        strength,
        when,
        attack,
        offset: rally ? 1.85 : 0,
      });
      this.sources = [fans, park];
      return;
    }
    // An early ruling or cut can interrupt the swell at its loudest.
    // Keep a fadeable trim even when no explicit level was requested.
    if (sound === "anticipation") options = { strength: 1, ...options };
    let section = sound === "applause" ? applause[this.turn++ % applause.length] : undefined;
    if (sound === "gasp") {
      // Answer a run of visiting hits with different parts of the stands.
      // All three recordings are local. A partial offline bank still works.
      const turn = this.visitor++ % 4;
      const alternate = turn && bank.get(turn === 2 ? "anticipation" : "groan");
      if (alternate) {
        buffer = alternate;
        section = {
          offset: turn === 1 ? 0.12 : turn === 2 ? 0.73 : 1.08,
          attack: 0.07,
          level: turn === 2 ? 0.63 : 0.74,
        };
      } else {
        section = { offset: turn * 0.035, attack: 0.012, level: 0.65 };
      }
    }
    this.sources = [
      start(context, buffer, {
        ...options,
        gain,
        offset: section?.offset,
        attack: section?.attack,
        strength: section ? (options.strength ?? 1) * section.level : options.strength,
      }),
    ];
  }
}
