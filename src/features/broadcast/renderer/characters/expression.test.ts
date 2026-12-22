import { describe, expect, it, vi } from "vitest";

import { blinkAt, expressionAt, LivingFace } from "./expression";

const at = (time: number) => ({ mood: "calm", intensity: 0, time }) as const;

describe("living faces", () => {
  it("blinks fully and opens again, several times a minute", () => {
    let blinks = 0;
    let shut = false;
    let closed = 0;
    for (let t = 0; t < 60; t += 0.01) {
      const lid = blinkAt("ann", t);
      if (lid > 0.8 && !shut) blinks++;
      shut = lid > 0.8 || (shut && lid > 0.1);
      if (lid > 0) closed += 0.01;
    }
    expect(blinks).toBeGreaterThan(10);
    expect(blinks).toBeLessThan(30);
    expect(closed).toBeLessThan(6);
  });

  it("turns the eyes toward what is being watched, and ahead when it is behind", () => {
    const left = expressionAt("ann", at(2), [0.5, 0]);
    expect(left.look_left).toBeGreaterThan(0.6);
    expect(left.look_right).toBe(0);
    const down = expressionAt("ann", at(2), [0, -0.5]);
    expect(down.look_down).toBeGreaterThan(0.6);
    expect(expressionAt("ann", at(2), [3, 0]).look_left).toBeLessThan(0.2);
  });

  it("depends on nothing but the person and the time", () => {
    const random = vi.spyOn(Math, "random");
    const cue = { mood: "happy", intensity: 0.7, time: 12.3 } as const;
    expect(expressionAt("bo", cue, null)).toEqual(expressionAt("bo", cue, null));
    expect(expressionAt("bo", cue, null)).not.toEqual(expressionAt("cy", cue, null));
    expect(random).not.toHaveBeenCalled();
  });

  it("eases into a mood, also when the next play restarts the clock", () => {
    const face = new LivingFace("ann");
    const shout = (time: number) =>
      face.update({ mood: "shouting", intensity: 1, lookAt: null, time }, null);
    face.update({ ...at(10), lookAt: null }, null);
    shout(10.03);
    expect(face.values.smile).toBeLessThan(0.45);
    for (let t = 10.06; t < 12; t += 0.03) shout(t);
    expect(face.values.smile).toBeGreaterThan(0.8);
    face.update({ ...at(0), lookAt: null }, null);
    expect(face.values.smile).toBeGreaterThan(0.6);
  });
});
