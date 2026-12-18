import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { assignments } from "../model/coverage";
import { sampleBroadcastPlay } from "../model/movement";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["R", "L"] as const)(
  "keeps a %s-handed carom pickup attached through the turn, transfer and throw",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const actor = factory.createCharacter({
      role: "fielder",
      id: "relay",
      name: "Relay",
      handedness,
      color: "#224477",
      number: 9,
    });
    try {
      for (const pitchKey of [1, 9, 15, 29, 44]) {
        const play = event(game, { ...game, pitchKey }, { kind: "triple", contact: "deep" });
        for (const player of play.before.players) player.handedness = handedness;
        const [outfielder, cutoff] = assignments(play);
        expect(outfielder.run?.carom).toBeDefined();
        for (const step of [outfielder, cutoff]) {
          for (let i = 0; i <= 30; i++) {
            const p = step.catchAt + (i * ((step.releaseAt ?? 0.994) - step.catchAt)) / 30;
            const frame = sampleBroadcastPlay(play, p);
            const pose = frame.players.find((a) => a.id === step.player.id)!;
            actor.group.position.fromArray(pose.position);
            actor.group.rotation.y = pose.heading;
            actor.setAnimation(
              pose.motion,
              pose.motionProgress,
              pose.hands,
              pose.strideWeight,
              pose.defense,
            );
            expect(pose.hands?.holding).toBeDefined();
            const socket = new Vector3(...actor.ballPosition!()!);
            expect(
              socket.distanceTo(new Vector3(...frame.ball)),
              [pitchKey, p].join(" "),
            ).toBeLessThan(0.008);
          }
        }
      }
    } finally {
      actor.dispose();
      factory.dispose();
    }
  },
);
