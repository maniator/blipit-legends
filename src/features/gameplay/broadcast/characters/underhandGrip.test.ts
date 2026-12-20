import { Quaternion, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { assignments } from "../model/coverage";
import { sampleBroadcastPlay } from "../model/movement";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "../model/play";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { BROADCAST_REALISTIC_PACE_MS } from "../pacingConstants";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each([
  [30, "groundout", "p_fix_away_2", "L", true, 0],
  [128, "double-play", "p_fix_away_3", "R", true, 0],
  [209, "groundout", "p_fix_away_3", "R", false, 0],
  [104, "double-play", "p_fix_away_5", "R", false, 1],
  [104, "double-play", "p_fix_away_5", "L", false, 1],
] as const)(
  "releases the bare fingers after the ball on #%i (%s, %s, %s)",
  async (pitchKey, kind, id, handedness, flip, leg) => {
    const play = event(
      game,
      { ...game, pitchKey },
      {
        kind,
        contact: "ground",
        forceBase: kind === "groundout" ? 1 : 2,
      },
    );
    play.before.teams =
      kind === "groundout" ? ["LAK", "RIV"] : ["ct_fixture_away_00", "ct_fixture_home_00"];
    Object.assign(assignments(play)[leg].player, { id, handedness });
    const { player, releaseAt, flipSeconds } = assignments(play)[leg];
    expect(Boolean(flipSeconds)).toBe(flip);
    const pace = BROADCAST_REALISTIC_PACE_MS;
    const release = broadcastElapsedAtProgress(pace, play, releaseAt!);
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const actor = factory.createCharacter(player);
    const side = handedness === "L" ? "left" : "right";
    const joint = (name: string) => actor.group.getObjectByName(name)!;
    const index = joint(side + "Finger2_1");
    const hand = joint(side + "Hand");
    const other = joint((side === "left" ? "right" : "left") + "Finger2_1");
    function curl(ms: number) {
      const p = ms === 0 ? releaseAt! : broadcastProgressAtElapsed(pace, play, release + ms);
      const frame = sampleBroadcastPlay(play, p);
      const f = frame.players.find((x) => x.id === id)!;
      actor.group.position.fromArray(f.position);
      actor.group.rotation.y = f.heading;
      actor.setAnimation(f.motion, f.motionProgress, f.hands, f.strideWeight, f.defense);
      const angle = index.quaternion.angleTo(new Quaternion());
      if (!ms) {
        expect(f.hands?.holding).toBe("throwing");
        expect(
          new Vector3(...actor.ballPosition!()!).distanceTo(new Vector3(...frame.ball)),
        ).toBeLessThan(0.008);
      }
      const wrist = hand.getWorldPosition(new Vector3());
      const roll = hand.quaternion.clone();
      const gloved = other.quaternion.clone();
      actor.setAnimation(
        f.motion,
        f.motionProgress,
        { ...f.hands, flipOpen: undefined },
        f.strideWeight,
        f.defense,
      );
      expect(hand.getWorldPosition(new Vector3())).toEqual(wrist);
      expect(hand.quaternion.equals(roll)).toBe(true);
      expect(other.quaternion.equals(gloved)).toBe(true);
      return angle;
    }
    try {
      const closed = curl(0);
      expect(closed).toBeGreaterThan(0.8);
      expect(curl(-5)).toBeCloseTo(closed, 6);
      if (flip) {
        const middle = curl(27.5);
        expect(middle).toBeGreaterThan(0.4);
        expect(middle).toBeLessThan(0.6);
        expect(curl(55)).toBeLessThan(0.2);
        expect(curl(200)).toBeLessThan(0.2);
        expect(curl(500)).toBeLessThan(0.4);
        const rest = curl(1200);
        expect(rest).toBeGreaterThan(0.35);
        expect(rest).toBeLessThan(0.55);
        expect(curl(27.5)).toBeCloseTo(middle, 6);
      } else {
        // Protect the pivot as well as the original throw. The ball is
        // already gone when the index finger extends into the finish.
        const opening = curl(12);
        expect(opening).toBeLessThan(closed);
        expect(opening).toBeGreaterThan(curl(55));
        expect(curl(55)).toBeLessThan(0.2);
        expect(curl(110)).toBeLessThan(0.22);
        expect(curl(1200)).toBeGreaterThan(0.35);
        expect(curl(1200)).toBeLessThan(0.55);
        expect(curl(12)).toBeCloseTo(opening, 6);
      }
    } finally {
      actor.dispose();
      factory.dispose();
    }
  },
);
