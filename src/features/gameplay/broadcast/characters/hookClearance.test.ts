import { Line3, type SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ATTEMPT, attemptPhase, attemptTime } from "../model/actionClock";
import { BAG_SIZE, BAG_TOP } from "../model/field";
import { sampleBroadcastPlay } from "../model/movement";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each([
  [2, "p_fix_away_3", "p_fix_home_5"],
  [3, "p_fix_away_7", "p_fix_home_4"],
] as const)(
  "keeps the hook runner's folded leg and balance arm clear of the cover at base %s",
  async (targetBase, id, coverId) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const match: typeof game = {
      ...game,
      baseLayout: targetBase === 2 ? [1, 0, 0] : [0, 1, 0],
      baseRunnerIds: targetBase === 2 ? [id, null, null] : [null, id, null],
    };
    const play = event(match, match, { kind: "steal", targetBase });
    const touch = attemptTime("steal", ATTEMPT.touch);
    const cover = factory.createCharacter({
      role: "fielder",
      id: coverId,
      name: "Cover",
      handedness: "R",
      number: 14,
      color: "#224477",
    });
    const point = (actor: typeof cover, name: string) =>
      actor.group.getObjectByName(name)!.getWorldPosition(new Vector3());
    const distance = (line: Line3, p: Vector3) =>
      line.closestPointToPoint(p, true, new Vector3()).distanceTo(p);
    try {
      for (const handedness of ["R", "L"] as const) {
        const runner = factory.createCharacter({
          role: "runner",
          id,
          name: "Runner",
          handedness,
          number: 6,
          color: "#986023",
        });
        const rear = handedness === "R" ? "right" : "left";
        const lead = handedness === "R" ? "left" : "right";
        let leg = Infinity,
          wrist = Infinity,
          leadHand = Infinity,
          arm = Infinity;
        try {
          for (let dt = 0; dt <= 1550; dt += 25) {
            const frame = sampleBroadcastPlay(play, attemptPhase("steal", touch + dt));
            const reaching = frame.players.find((p) => p.attempt)!;
            const fielding = frame.players.find((p) => p.defense?.role === "cover")!;
            if (!dt) expect(reaching.hands?.slide?.hook).toBe(true);
            for (const [actor, pose] of [
              [runner, reaching],
              [cover, fielding],
            ] as const) {
              actor.group.position.fromArray(pose.position);
              actor.group.rotation.y = pose.heading;
              actor.setAnimation(
                pose.motion,
                pose.motionProgress,
                pose.hands,
                pose.strideWeight,
                pose.defense,
              );
            }
            // Joint endpoints alone miss the folded calf crossing the
            // defender's near shin as both players start to rise.
            const shin = new Line3(point(cover, "leftShin"), point(cover, "leftFoot"));
            const calf = new Line3(point(runner, rear + "Shin"), point(runner, rear + "Foot"));
            const reach = new Line3(point(cover, "leftForearm"), point(cover, "leftHand"));
            const balance = new Line3(
              point(runner, rear + "Forearm"),
              point(runner, rear + "Hand"),
            );
            wrist = Math.min(wrist, distance(shin, balance.end));
            const finger = point(runner, lead + "Finger3_2");
            leadHand = Math.min(leadHand, distance(reach, finger), distance(shin, finger));
            for (let j = 0; j <= 8; j++) {
              leg = Math.min(leg, distance(shin, calf.at(j / 8, new Vector3())));
              arm = Math.min(arm, distance(reach, balance.at(j / 8, new Vector3())));
            }
          }
          expect.soft(leg, handedness + " folded calf").toBeGreaterThan(0.12);
          expect.soft(wrist, handedness + " hand to knee").toBeGreaterThan(0.15);
          expect.soft(leadHand, handedness + " lead fingers").toBeGreaterThan(0.15);
          expect.soft(arm, handedness + " forearms").toBeGreaterThan(0.11);
        } finally {
          runner.dispose();
        }
      }
    } finally {
      cover.dispose();
      factory.dispose();
    }
  },
);

it("rolls a caught runner's toes down outside the near edge after the tag", async () => {
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const factory = await loadCharacterFactory();
  const runner = factory.createCharacter({
    id: "p_fix_away_7",
    name: "Runner",
    role: "runner",
    handedness: "R",
    color: "#986023",
    number: 6,
  });
  const shoes = runner.group.getObjectByName("Footwear") as SkinnedMesh;
  const vertex = new Vector3();
  try {
    for (const p of [0.72, 0.84, 0.87, 0.91, 0.94, 0.98, 1]) {
      runner.setAnimation("slide", p, {
        slide: { style: "feet-first", stride: 0.7, onBag: false, hook: true },
      });
      runner.group.updateMatrixWorld(true);
      if (p === 0.72)
        expect(runner.group.getObjectByName("leftFoot")!.getWorldPosition(vertex).z).toBeCloseTo(
          -0.06,
          3,
        );
      // The root stops 36 cm short on a caught attempt. Measure the
      // actual toes through the height of the pad as the heel rolls down.
      let reach = -Infinity;
      for (let i = 0; i < shoes.geometry.attributes.position.count; i++) {
        shoes.getVertexPosition(i, vertex).applyMatrix4(shoes.matrixWorld);
        if (Math.abs(vertex.x) < BAG_SIZE / 2 && vertex.y >= BAG_TOP - 0.075 && vertex.y < BAG_TOP)
          reach = Math.max(reach, vertex.z);
      }
      expect(reach, "toe at " + p).toBeLessThan(0.36 - BAG_SIZE / 2);
    }
  } finally {
    runner.dispose();
    factory.dispose();
  }
});
