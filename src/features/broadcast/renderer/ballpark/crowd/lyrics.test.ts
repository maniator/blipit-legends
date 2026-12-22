import { describe, expect, it } from "vitest";

import { CLIPS } from "./clips";
import { mouthAt, SONG, SYLLABLES } from "./lyrics";

describe("singing", () => {
  it("fits the words exactly to the tune", () => {
    const last = SYLLABLES.at(-1)!;
    expect(last.at + last.beats).toBe(SONG.bars * SONG.meter);
    expect(SYLLABLES).toHaveLength(60);
  });

  it("makes different shapes for different vowels, not one mouth opening and shutting", () => {
    const me = mouthAt(2.6);
    const ball = mouthAt(7.5);
    expect(me.round).toBeLessThan(0.2);
    expect(ball.round).toBeGreaterThan(0.6);
    expect(ball.open).toBeGreaterThan(me.open + 0.3);
  });

  it("closes the lips for the start of 'ball' and before and after the song", () => {
    expect(mouthAt(6.001).open).toBeLessThan(0.02);
    expect(mouthAt(-1).open).toBe(0);
    expect(mouthAt(97).open).toBe(0);
  });
});

describe("clapping", () => {
  /** Times at which someone's hands meet. */
  const claps = (k: number): number[] => {
    const mix = (t: number) => CLIPS.standClap.play(t, k, t).mix;
    const found: number[] = [];
    for (let t = 0.02; t < 12; t += 0.02) {
      if (mix(t) > 0.8 && mix(t) >= mix(t - 0.02) && mix(t) > mix(t + 0.02)) found.push(t);
    }
    return found;
  };

  it("never settles into a machine-like rhythm", () => {
    for (const k of [0.1, 0.43, 0.77]) {
      const at = claps(k);
      const gaps = at.slice(1).map((t, i) => t - at[i]!);
      expect(at.length).toBeGreaterThan(15);
      expect(Math.max(...gaps)).toBeGreaterThan(Math.min(...gaps) * 1.25);
    }
  });

  it("differs from person to person in pace and size", () => {
    const people = Array.from({ length: 40 }, (_, i) => (i + 0.5) / 40);
    const counts = people.map((k) => claps(k).length);
    expect(Math.max(...counts)).toBeGreaterThan(Math.min(...counts) * 1.3);
    const widest = people.map((k) => {
      let low = 1;
      for (let t = 0; t < 4; t += 0.05) low = Math.min(low, CLIPS.standClap.play(t, k, t).mix);
      return low;
    });
    expect(Math.max(...widest) - Math.min(...widest)).toBeGreaterThan(0.25);
  });
});
