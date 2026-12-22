import { describe, expect, it } from "vitest";

import { SONG, SONG_BPM } from "../../../../../../scripts/broadcast/audio/song.mjs";
import { parseMelody } from "../score";
import { STRETCH } from "./ceremony";

describe("the seventh-inning singalong", () => {
  it("has the crowd recording and the organ on the same notes at the same moments", () => {
    const [tune] = STRETCH;
    expect(tune.bpm).toBe(SONG_BPM);
    const organ = parseMelody(tune);
    expect(SONG.map((note) => note.midi)).toEqual(organ.map((note) => note.midi));
    SONG.forEach((note, i) => expect(note.at).toBeCloseTo((organ[i].at * 60) / tune.bpm, 4));
  });
});
