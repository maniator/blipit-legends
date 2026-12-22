import type { Vec3 } from "@feat/broadcast/field/geometry";
import { eyeAt, FAVORITE_SEATS, seatFor } from "@feat/broadcast/renderer/seat/seats";
import { describe, expect, it } from "vitest";

import { FakeAudioContext, type FakeNode } from "./fakeAudio.testHelper";
import { createStage } from "./stage";

const BAT: Vec3 = [0, 1, 0];
const seat = (label: string): Vec3 =>
  eyeAt(seatFor(FAVORITE_SEATS.find((favorite) => favorite.label === label)!.seat));

const hear = (position: Vec3, seated: boolean) => {
  const ctx = new FakeAudioContext();
  const stage = createStage(ctx as unknown as BaseAudioContext, {} as AudioNode);
  stage.setSeated(seated);
  stage.setListener({ position, forward: [0, 0, -1] });
  const { seconds, node } = stage.place(BAT);
  const panner = ctx.nodes.find(({ kind }) => kind === "panner")!;
  const { frequency } = node as unknown as FakeNode as { frequency?: { value: number } };
  const echoes = ctx.nodes.filter(({ kind }) => kind === "delay").length;
  return { seconds, hz: frequency?.value ?? 0, model: panner.distanceModel, echoes };
};

describe("where field sounds come from", () => {
  it("reaches TV and radio at once from any camera", () => {
    const centerField = hear([0, 12, -125], false);
    expect(centerField).toMatchObject({ seconds: 0, model: "inverse", echoes: 0 });
  });

  it("takes about a third of a second to cross the park to the bleachers", () => {
    const { seconds } = hear(seat("Right-field bleachers"), true);
    expect(seconds).toBeGreaterThan(0.3);
    expect(seconds).toBeLessThan(0.4);
  });

  it("is early, bright and dry behind home plate, and late, dull and echoing far away", () => {
    const near = hear(seat("Behind home plate"), true);
    const far = hear(seat("Right-field bleachers"), true);
    expect(near.seconds).toBeLessThan(0.07);
    expect(near.hz).toBeGreaterThan(2 * far.hz);
    expect(near.echoes).toBe(0);
    expect(far.echoes).toBe(1);
  });

  describe("somebody shouting on the field", () => {
    const CENTER: Vec3 = [0, 1.7, -90];
    const INFIELD: Vec3 = [-20, 1.7, -28];
    const shout = (at: Vec3, camera: Vec3 | null, seated = false) => {
      const ctx = new FakeAudioContext();
      const stage = createStage(ctx as unknown as BaseAudioContext, {} as AudioNode);
      stage.setSeated(seated);
      stage.setListener(camera && { position: camera, forward: [0, 0, -1] });
      const { node } = stage.placeVoice(at);
      return {
        hz: (node as unknown as { frequency: { value: number } }).frequency.value,
        level: (ctx.nodes.find(({ kind }) => kind === "gain")!.gain as { value: number }).value,
        panner: ctx.nodes.some(({ kind }) => kind === "panner"),
      };
    };

    it("sounds as far away on TV however near the camera is, and on the radio", () => {
      const wide = shout(CENTER, [0, 12, 40]);
      expect(shout(CENTER, [0, 2, -88])).toEqual(wide);
      expect(shout(CENTER, null)).toEqual(wide);
      expect(wide.level).toBeLessThan(0.15);
      expect(wide.hz).toBeLessThan(2500);
    });

    it("is a little clearer from the infield than from center field", () => {
      expect(shout(INFIELD, null).level).toBeGreaterThan(shout(CENTER, null).level);
      expect(shout(INFIELD, null).level).toBeLessThan(0.25);
    });

    it("is close only for somebody who is there", () => {
      const beside = shout(CENTER, [2, 1.8, -88], true);
      expect(beside.panner).toBe(true);
      expect(beside.level).toBeGreaterThan(1);
      expect(beside.hz).toBeGreaterThan(10_000);
    });
  });
});
