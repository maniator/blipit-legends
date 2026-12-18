import { PerspectiveCamera } from "three";
import { expect, it, vi } from "vitest";

import { sampleBroadcastPlay } from "../model";
import { ATTEMPT } from "../model/actionClock";
import { INFIELD_HEIGHT } from "../model/field";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { createSlideClay } from "./slideClay";

it.each([2, 3] as const)(
  "kicks up clay only at the visible slide into base %i and reproduces it on seek",
  (targetBase) => {
    const before: typeof game = {
      ...game,
      baseLayout: targetBase === 2 ? [1, 0, 0] : [0, 1, 0],
      baseRunnerIds: targetBase === 2 ? ["test", null, null] : [null, "Hunt", null],
    };
    const clay = createSlideClay();
    const { points } = clay;
    const { position, color } = points.geometry.attributes;
    const dispose = vi.spyOn(points.material.map!, "dispose");
    const camera = new PerspectiveCamera();
    points.onBeforeRender(
      {} as never,
      {} as never,
      camera,
      points.geometry,
      points.material,
      {} as never,
    );
    expect(points.material.size).toBeGreaterThan(0);
    for (const kind of ["steal", "caught-stealing"] as const) {
      const play = event(before, before, { kind, targetBase });
      const runner = (p: number) => sampleBroadcastPlay(play, p).players.find((a) => a.attempt)!;
      const contact = runner(kind === "steal" ? ATTEMPT.touch : ATTEMPT.tag);
      clay.update(runner(ATTEMPT.break), "high");
      expect(points.visible).toBe(false);
      clay.update(contact, "high");
      expect(points.visible).toBe(true);
      const track = Array.from(position.array);
      expect(points.position.toArray()).toEqual(contact.position);
      let visible = 0;
      for (let i = 0; i < position.count; i++) {
        if (color.getW(i) <= 0) continue;
        visible++;
        expect(position.getY(i)).toBeGreaterThan(INFIELD_HEIGHT);
        expect(position.getY(i)).toBeLessThan(INFIELD_HEIGHT + 0.21);
        expect(position.getZ(i)).toBeLessThan(-0.3);
      }
      expect(visible).toBeGreaterThan(4);
      for (const preset of ["low", "medium"] as const) {
        clay.update(contact, preset);
        expect(points.visible).toBe(false);
      }
      clay.update({ ...contact, position: [0, 0, 20] }, "ultra");
      expect(points.visible).toBe(false);
      clay.update({ ...contact, motionProgress: 0.91 }, "ultra");
      expect(points.visible).toBe(false);
      clay.update({ ...contact, motionProgress: 0.55 }, "ultra");
      expect(Array.from(position.array)).not.toEqual(track);
      clay.update(contact, "ultra");
      expect(Array.from(position.array)).toEqual(track);
      clay.update(undefined, "ultra");
      expect(points.visible).toBe(false);
    }
    clay.dispose();
    expect(dispose).toHaveBeenCalledOnce();
  },
);
