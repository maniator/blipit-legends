import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { assignments } from "../model/coverage";
import { sampleBroadcastPlay } from "../model/movement";
import { broadcastElapsedAtProgress } from "../model/play";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each([
  [30, "groundout", "fastball", "1B", "P", "p_fix_away_2", "L"],
  [216, "groundout", "fastball", "1B", "P", "p_fix_away_2", "R"],
  [128, "double-play", "changeup", "2B", "SS", "p_fix_away_3", "R"],
] as const)(
  "flips a short feed underhand to the cover on pitch %i",
  async (pitchKey, kind, pitchType, slot, to, id, handedness) => {
    const first = kind === "groundout";
    const play = event(
      game,
      { ...game, pitchKey },
      { kind, pitchType, contact: "ground", forceBase: first ? 1 : 2 },
    );
    play.before.teams = first ? ["LAK", "RIV"] : ["ct_fixture_away_00", "ct_fixture_home_00"];
    const player = play.before.players.find((p) => p.slot === slot)!;
    Object.assign(player, { id, handedness });
    const [from, cover] = assignments(play);
    expect(from.player.id).toBe(id);
    expect(cover.player.slot).toBe(to);
    expect(cover.catchAt).toBe(0.82);
    const release = from.releaseAt!;
    const touch = cover.catchAt;
    for (const pace of [6500, 9000]) {
      const ms = (phase: number) => broadcastElapsedAtProgress(pace, play, phase);
      const flight = ms(touch) - ms(release);
      expect(flight).toBeGreaterThan(260);
      expect(flight).toBeLessThan(500);
    }
    const send = sampleBroadcastPlay(play, release);
    const receive = sampleBroadcastPlay(play, touch);
    const high = sampleBroadcastPlay(play, (touch + release) / 2);
    expect(high.players.some((p) => p.hands?.holding)).toBe(false);
    expect(send.ball[1]).toBeLessThan(1.16);
    expect(high.ball[1]).toBeGreaterThan((send.ball[1] + receive.ball[1]) / 2 + 0.06);
    expect(high.ball[1]).toBeLessThan(1.65);
    expect(receive.ball).toEqual(cover.pocket);
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      for (const [a, phase] of [
        [from, release],
        [cover, touch],
      ] as const) {
        const actor = factory.createCharacter(a.player);
        const frame = sampleBroadcastPlay(play, phase);
        const row = frame.players.find((r) => r.id === a.player.id)!;
        actor.group.position.fromArray(row.position);
        actor.group.rotation.y = row.heading;
        actor.setAnimation(
          row.motion,
          row.motionProgress,
          row.hands,
          row.strideWeight,
          row.defense,
        );
        actor.group.updateMatrixWorld(true);
        expect(row.hands?.holding).toBe(a === from ? "throwing" : "glove");
        expect(
          new Vector3(...actor.ballPosition!()!).distanceTo(new Vector3(...frame.ball)),
        ).toBeLessThan(0.008);
        for (const offset of [-1e-6, 1e-6]) {
          const next = sampleBroadcastPlay(play, phase + offset);
          expect(new Vector3(...frame.ball).distanceTo(new Vector3(...next.ball))).toBeLessThan(
            0.001,
          );
        }
      }
    } finally {
      factory.dispose();
    }
  },
);
