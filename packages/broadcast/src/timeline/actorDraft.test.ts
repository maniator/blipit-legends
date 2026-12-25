import { distance } from "@blipit/scene3d/field/geometry";
import { getMotionInfo } from "@blipit/scene3d/motion";
import { sampleActor } from "@blipit/scene3d/timeline/sampling";
import { describe, expect, it } from "vitest";

import { ActorDraft, FOREVER } from "./actorDraft";

const RELEASE = 3;
/** Well into the follow-through, which carries a pitcher off the rubber. */
const LATE = RELEASE + 0.6;

const pitcher = (): ActorDraft => {
  const draft = new ActorDraft(
    {
      role: "P",
      team: 0,
      playerId: "p1",
      side: "R",
      at: [0, -18.4],
      yaw: 0,
      equipment: { glove: "field", head: "cap" },
      idle: "stand",
    },
    { height: 1, heavy: 0, lean: 0, power: 0 },
  );
  draft.sync({ motion: "pitch_windup", marker: "release", at: RELEASE });
  return draft;
};

describe("ActorDraft, interrupted in a motion that travels", () => {
  it("knows beforehand where they will set off from", () => {
    const foretold = pitcher().setsOffFrom(LATE).at;
    expect(distance(foretold, [0, -18.4])).toBeGreaterThan(1);

    const draft = pitcher();
    draft.go({ t0: LATE, t1: LATE + 2, via: [[10, -19]] });
    expect(distance(draft.where(LATE).at, foretold)).toBeLessThan(0.01);
  });

  it.each(["L", "R"] as const)("fields and throws with the %s throwing hand", (side) => {
    const draft = new ActorDraft(
      {
        role: "1B",
        team: 0,
        playerId: "fielder",
        side,
        throws: side,
        at: [0, 0],
        yaw: 0,
        equipment: { glove: "field", head: "cap" },
        idle: "field_ready",
      },
      { height: 1, heavy: 0, lean: 0, power: 0 },
    );
    draft.sync({ motion: "field_ground", marker: "catch", at: 2 });
    draft.sync({ motion: "field_throw", marker: "release", at: 4 });
    const catchSegment = draft.track.segments.find(({ motion }) => motion === "field_ground")!;
    const throwSegment = draft.track.segments.find(({ motion }) => motion === "field_throw")!;
    expect(catchSegment.params.side).toBe(side);
    expect(throwSegment.params.side).toBe(side);
    const release = throwSegment.t0 + getMotionInfo("field_throw").markers.release!;
    const pose = sampleActor(draft.track, release).pose;
    const throwing = side === "L" ? pose.handL : pose.handR;
    const glove = side === "L" ? pose.handR : pose.handL;
    expect(throwing[1]).toBeGreaterThan(glove[1]);
  });

  it("still sets off from the body when an earlier order replaces the first", () => {
    const early = LATE - 0.03;
    const draft = pitcher();
    draft.go({ t0: LATE, t1: LATE + 2, via: [[10, -19]] });
    draft.go({ t0: early, t1: early + 2, via: [[18, -19]] });
    expect(distance(draft.where(early).at, pitcher().setsOffFrom(early).at)).toBeLessThan(0.01);
    expect(draft.arrival).toBeLessThan(FOREVER);
  });
});
