import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { assignments } from "../model/coverage";
import { stance } from "../model/defensiveStance";
import { headingTo } from "../model/field";
import { sampleBroadcastPlay } from "../model/movement";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "../model/play";
import { event, game } from "../model/transitionFixtures.testHelpers";
import type { BroadcastPlay } from "../model/types";
import { BROADCAST_REALISTIC_PACE_MS } from "../pacingConstants";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

function liner(motion: "dive" | "slide", retreat = false) {
  const base = event(game, game, { kind: "flyout", contact: "line" });
  for (let pitchKey = 0; pitchKey < 250; pitchKey++) {
    const play = { ...base, after: { ...base.after, pitchKey } };
    const a = assignments(play)[0];
    if (a.motion !== motion) continue;
    const approach = Math.cos(stance(a).facing - headingTo(a.pocket, a.source));
    if (retreat ? approach < -0.65 : approach > 0.25) return play;
  }
  throw new Error("Missing low liner fixture");
}

function steal(targetBase: 2 | 3) {
  const match: typeof game = {
    ...game,
    baseLayout: targetBase === 2 ? [1, 0, 0] : [0, 1, 0],
    baseRunnerIds: targetBase === 2 ? ["test", null, null] : [null, "test", null],
  };
  return event(match, match, { kind: "steal", targetBase });
}

it.each(["L", "R"] as const)(
  "presents the web to low liners and steals without a %s thrower's wrist flipping",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const check = (play: BroadcastPlay, id?: string) => {
      for (const player of play.before.players) player.handedness = handedness;
      const { player, catchAt, tag } = assignments(play)[0];
      if (id) player.id = id;
      const actor = factory.createCharacter(player);
      const glove = actor.group.getObjectByName("fieldingGlove")!;
      const pace = BROADCAST_REALISTIC_PACE_MS;
      const take = broadcastElapsedAtProgress(pace, play, catchAt);
      const approach = new Vector3(...sampleBroadcastPlay(play, catchAt - 0.002).ball);
      const label = [player.id, play.after.pitchKey, play.kind, play.stealBase].join(" ");
      let last: Vector3 | undefined;
      try {
        for (let ms = -240; ms <= 200; ms += 10) {
          const p = ms === 0 ? catchAt : broadcastProgressAtElapsed(pace, play, take + ms);
          const frame = sampleBroadcastPlay(play, p);
          const pose = frame.players.find((a) => a.id === player.id)!;
          actor.group.position.fromArray(pose.position);
          actor.group.rotation.y = pose.heading;
          actor.setAnimation(
            pose.motion,
            pose.motionProgress,
            pose.hands,
            pose.strideWeight,
            pose.defense,
          );
          const pocket = glove.localToWorld(new Vector3(0, 0.105, 0.083));
          const face = new Vector3(0, 0, 1).transformDirection(glove.matrixWorld);
          if (last) expect(face.angleTo(last), label + " at " + ms).toBeLessThan(0.59);
          last = face;
          if (ms < 0) expect(pose.hands?.holding).toBeUndefined();
          else {
            expect(pose.hands?.holding).toBe("glove");
            expect(pocket.distanceTo(new Vector3(...frame.ball)), label).toBeLessThan(0.008);
          }
          if (ms === 0) {
            expect(face.dot(approach.sub(pocket).normalize()), label).toBeGreaterThan(
              tag ? 0.9 : 0.7,
            );
            const tips = new Vector3(0, 1, 0).transformDirection(glove.matrixWorld);
            expect(tips.y, label).toBeGreaterThan(0.31);
          }
        }
      } finally {
        actor.dispose();
      }
    };
    try {
      for (const play of [liner("dive"), liner("dive", true), liner("slide"), steal(2), steal(3)])
        check(play);
      // Short and tall builds with shallow torsos need the extra carry.
      check(liner("dive", true), "O");
      check(steal(2), "Lars");
    } finally {
      factory.dispose();
    }
  },
);
