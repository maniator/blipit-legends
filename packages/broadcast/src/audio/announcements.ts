import type { OrganPiece } from "@blipit/scene3d/timeline/types";

import type { ClipLibrary, ClipName } from "./clips";
import type { Sounding } from "./sounding";

/** The public-address announcer: a chime, then a short stock announcement. */
export interface Announcements {
  /** Seconds the announcement will take, or 0 when there is none to make. */
  lengthOf(piece: OrganPiece): number;
  announce(piece: OrganPiece, when: number, sounding: Sounding): void;
}

const LINES: Partial<Record<OrganPiece, ClipName>> = {
  pregame: "pa_pregame",
  stretch: "pa_stretch",
  pitching_change: "pa_pitching_change",
  postgame: "pa_postgame",
};
const CHIME = [783.99, 659.26, 523.25];
const CHIME_STEP = 0.32;
const CHIME_SECONDS = 1.3;

const renderChime = (ctx: BaseAudioContext): AudioBuffer => {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.ceil(2 * rate), rate);
  const data = buffer.getChannelData(0);
  CHIME.forEach((hz, i) => {
    const from = Math.floor(i * CHIME_STEP * rate);
    for (let n = from; n < data.length; n++) {
      const t = (n - from) / rate;
      const strike = Math.min(1, t / 0.004) * Math.exp(-t * 3.2);
      const tone = Math.sin(2 * Math.PI * hz * t) + 0.25 * Math.sin(2 * Math.PI * hz * 2.76 * t);
      data[n] += 0.2 * strike * tone;
    }
  });
  const tail = 0.05 * rate;
  for (let n = 0; n < tail; n++) data[data.length - 1 - n] *= n / tail;
  return buffer;
};

export const createAnnouncements = (
  ctx: BaseAudioContext,
  clips: ClipLibrary,
  output: AudioNode,
): Announcements => {
  let chime: AudioBuffer | null = null;
  const lineFor = (piece: OrganPiece): AudioBuffer | undefined => {
    const name = LINES[piece];
    return name && clips.get(name);
  };
  const start = (buffer: AudioBuffer, when: number, gain: number, sounding: Sounding): void => {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    sounding.start(source, { gain, destination: output, when });
  };
  return {
    lengthOf: (piece) => {
      const line = lineFor(piece);
      return line ? CHIME_SECONDS + line.duration : 0;
    },
    announce: (piece, when, sounding) => {
      const line = lineFor(piece);
      if (!line) return;
      chime ??= renderChime(ctx);
      start(chime, when, 0.7, sounding);
      start(line, when + CHIME_SECONDS, 1, sounding);
    },
  };
};
