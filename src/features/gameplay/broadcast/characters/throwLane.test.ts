import { Line3, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ATTEMPT, attemptPhase, attemptTime } from "../model/actionClock";
import { sampleBroadcastPlay } from "../model/movement";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { BAT_LENGTH } from "./bat";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it("keeps the bat and helmet out of the throw to third while the hitter stays in the box", async () => {
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const factory = await loadCharacterFactory();
  const before: typeof game = {
    ...game,
    baseLayout: [0, 1, 0],
    baseRunnerIds: [null, "test", null],
  };
  const play = event(before, before, { kind: "steal", targetBase: 3 });
  const hitter = play.before.players.find((a) => a.role === "batter")!;
  hitter.handedness = "R";
  hitter.position = [0.87, 0, -0.03];
  hitter.heading = -Math.PI / 2;
  const catcher = play.before.players.find((a) => a.role === "catcher")!;
  const release = attemptTime(play.kind, ATTEMPT.throw);
  try {
    for (const id of ["p_fix_home_1", "p_28_L7", "p_28_L3"]) {
      hitter.id = id;
      const actor = factory.createCharacter({
        id,
        name: "Hitter",
        number: 4,
        handedness: "R",
        role: "batter",
        color: "#742254",
      });
      const bat = actor.group.getObjectByName("baseballBat")!;
      const joint = (name: string) =>
        actor.group.getObjectByName(name)!.getWorldPosition(new Vector3());
      const sample = (ms: number) => {
        const frame = sampleBroadcastPlay(play, attemptPhase(play.kind, release + ms));
        const who = frame.players.find((a) => a.role === "batter")!;
        actor.group.position.fromArray(who.position);
        actor.group.rotation.y = who.heading;
        actor.setAnimation(who.motion, who.motionProgress, who.hands);
        actor.group.updateMatrixWorld(true);
        const shaft = new Line3(
          bat.getWorldPosition(new Vector3()),
          bat.localToWorld(new Vector3(0, BAT_LENGTH, 0)),
        );
        const gap = (point: Vector3) =>
          shaft.closestPointToPoint(point, true, new Vector3()).distanceTo(point);
        const throwing = frame.players.find((a) => a.role === "catcher")!.hands!.throwing!;
        return { ball: new Vector3(...frame.ball), gap, throwing: new Vector3(...throwing) };
      };
      try {
        for (const hand of ["R", "L"] as const) {
          catcher.handedness = hand;
          sample(0);
          const back = joint("rightFoot");
          for (let ms = 0; ms <= 56; ms++) {
            const { ball, gap } = sample(ms);
            const at = id + " " + hand + " +" + ms;
            // Include the widest barrel, the ball radius and some visible air.
            expect(gap(ball), at).toBeGreaterThan(0.09);
            expect(joint("head").distanceTo(ball), at).toBeGreaterThan(0.23);
            expect(joint("rightFoot").distanceTo(back), at).toBeLessThan(0.005);
          }
          // The barrel can clear the ball yet clip the brim on the way
          // down, or a lefty catcher's arm a quarter second after release.
          for (let ms = -800; ms <= 850; ms += 15) {
            const { gap, throwing } = sample(ms);
            expect(gap(throwing), id + " at " + ms).toBeGreaterThan(0.17);
            expect(gap(joint("head")), id + " at " + ms).toBeGreaterThan(0.17);
          }
        }
      } finally {
        actor.dispose();
      }
    }
  } finally {
    factory.dispose();
  }
}, 20000);
