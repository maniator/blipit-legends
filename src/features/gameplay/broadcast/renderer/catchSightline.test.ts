import { Ray, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { expect, it, vi } from "vitest";

import { loadCharacterFactory } from "../characters";
import { loadExport, mockPlayerTextures } from "../characters/rigFixture.testHelpers";
import { assignments } from "../model/coverage";
import { sampleBroadcastPlay } from "../model/movement";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { fieldAngle } from "./actionShots";

it("keeps the incoming liner visible beside the infielder's cap in a reverse replay", async () => {
  const play = event(
    game,
    { ...game, pitchKey: 31 },
    {
      kind: "flyout",
      contact: "line",
      pitchType: "slider",
    },
  );
  play.before.teams = ["ct_fixture_away_00", "ct_fixture_home_00"];
  const [{ player, catchAt }] = assignments(play);
  expect(player.slot).toBe("2B");
  Object.assign(player, { id: "p_fix_home_3", number: 2, handedness: "R" });
  mockPlayerTextures();
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const factory = await loadCharacterFactory();
  try {
    const actor = factory.createCharacter(player);
    let eye;
    for (let i = 0; i <= 12; i++) {
      const frame = sampleBroadcastPlay(play, catchAt - (12 - i) / 500);
      const f = frame.players.find((p) => p.id === player.id)!;
      const camera = fieldAngle(frame.ball, frame.players, { outfield: true, replay: true });
      eye ??= camera.position;
      expect(camera.position).toEqual(eye);
      actor.group.position.fromArray(f.position);
      actor.group.rotation.y = f.heading;
      actor.setAnimation(f.motion, f.motionProgress, f.hands, f.strideWeight, f.defense);
      actor.group.updateMatrixWorld(true);
      const head = actor.group.getObjectByName("head")!.getWorldPosition(new Vector3());
      const origin = new Vector3(...eye);
      const ray = new Ray(origin, new Vector3(...frame.ball).sub(origin).normalize());
      expect(ray.distanceToPoint(head)).toBeGreaterThan(0.19);
    }
  } finally {
    factory.dispose();
    vi.restoreAllMocks();
  }
});
