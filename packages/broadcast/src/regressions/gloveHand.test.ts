import type {
  Character,
  CharacterLibrary,
  CharacterSpec,
  TeamLook,
} from "@blipit/scene3d/renderer/types";
import { sampleActor, sampleBall, toWorld } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import { ActorPool } from "@feat/broadcast/renderer/scene/ActorPool";
import { pitchingHand } from "@feat/broadcast/timeline/cast";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { Group, PerspectiveCamera } from "three";
import { describe, expect, it } from "vitest";

import { takeTurn } from "@test/helpers/takeTurn";

import { filmGame, isShown, jointsOf, label } from "./games.testHelper";

/** Naftali, 2026-12-22: "I just got a bug report that a lhp had his glove on his left hand in 3d!" */

const look = {
  primary: "#123456",
  secondary: "#ffffff",
  home: true,
  abbreviation: "HOM",
} as TeamLook;

/** People who remember which hand their glove was built onto. */
const library = {
  create: ({ throws }: CharacterSpec): Character => {
    const object = new Group();
    object.userData.throws = throws;
    return {
      object,
      setDistance: () => {},
      applyPose: () => {},
      setBat: () => {},
      dispose: () => {},
    } as unknown as Character;
  },
} as unknown as CharacterLibrary;

/** High over the plate, with everybody from one bullpen to the other in the picture. */
const overhead = (): PerspectiveCamera => {
  const camera = new PerspectiveCamera(100, 1.78, 0.3, 900);
  camera.position.set(0, 150, 0);
  camera.lookAt(0, 0, -45);
  camera.updateMatrixWorld();
  return camera;
};

const drawn = (root: Group, { team, playerId, equipment }: ActorTrack) =>
  root.children.filter(
    ({ name, visible }) =>
      visible && name.startsWith(`actor:${team}:${playerId}:${equipment.head}:${equipment.glove}:`),
  );

/** The arm that the game gives a pitcher, wherever in the field or on the way there he is. */
const pitcherOf = ({ event }: PlayScript, { role, team, playerId }: ActorTrack) =>
  role === "P" || role === "relief"
    ? pitchingHand(event.after, team as 0 | 1, playerId)
    : undefined;

describe("the hand with the glove", () => {
  it("is the one a player does not throw with, from the bullpen to the last out", async () => {
    const wrong = new Set<string>();
    const seen = new Set<string>();
    for (const seed of [42, 7, 11, 23]) {
      const root = new Group();
      const pool = new ActorPool(root, library, [look, look]);
      const camera = overhead();
      const pitchers = new Map<string, "L" | "R">();
      for (const script of filmGame(seed)) {
        await takeTurn();
        const t = script.duration / 2;
        pool.update(script, t, camera);
        for (const track of script.actors) {
          const { equipment, playerId, role, team, throws } = track;
          if (equipment.glove === "none" || !playerId) continue;
          const who = `${seed} ${label(script, role, t)} ${playerId}`;
          // Pitchers keep their arm on the way off. A fielder's may change with the position.
          const pitches = pitcherOf(script, track);
          if (pitches) pitchers.set(`${team} ${playerId}`, pitches);
          const arm = pitchers.get(`${team} ${playerId}`) ?? throws;
          if (throws !== arm) wrong.add(`${who} throws ${throws}, not ${arm}`);
          if (!isShown(track, t)) continue;
          for (const { userData } of drawn(root, track)) {
            seen.add(`${role.replace(/_\d+$/, "")} ${arm}`);
            if (userData.throws !== arm) wrong.add(`${who} is drawn throwing ${userData.throws}`);
          }
        }
      }
      pool.dispose();
    }
    expect([...wrong]).toEqual([]);
    for (const role of ["P", "relief", "exit", "C", "1B", "LF", "CF", "RF"])
      expect(
        [...seen].some((s) => s.startsWith(`${role} `)),
        role,
      ).toBe(true);
    // Without left-handers this would not say much.
    for (const role of ["P L", "relief L", "exit L"]) expect(seen).toContain(role);
  }, 300_000);

  /** Naftali, the same day: "A lhp also need to throw with left and glove on right". */
  it.each(["realistic", "brisk", "fast"] as const)(
    "is never the one the ball leaves from, and every movement is that arm's, %s",
    async (pacing) => {
      const wrong = new Set<string>();
      const seen = new Map<string, number>();
      for (const script of filmGame(42, pacing)) {
        await takeTurn();
        for (const track of script.actors) {
          const { equipment, playerId, role, segments, throws } = track;
          if (equipment.glove === "none" || !playerId) continue;
          for (const { motion, params, t0 } of segments)
            // Everybody shakes hands with the right one.
            if (params.side !== throws && motion !== "walk_greet")
              wrong.add(`${label(script, role, t0)} ${motion} is done by the ${params.side} arm`);
          for (const held of script.ball) {
            if (held.kind !== "held" || held.by !== role) continue;
            // As it leaves: by then it has settled in the hand.
            const t = Math.min(held.t1, script.duration) - 0.02;
            const ball = sampleBall(script, t);
            if (t < held.t0 || !isShown(track, t) || !ball) continue;
            const { pose, root, scale } = sampleActor(track, t);
            const joints = jointsOf(pose);
            const [left, right] = (["hand_l", "hand_r"] as const).map((hand) => {
              const [x, y, z] = toWorld(root, scale, joints[hand]);
              return Math.hypot(x - ball[0], y - ball[1], z - ball[2]);
            });
            // Glove and hand are together: either may be the nearer one.
            if (Math.abs(left - right) < 0.12) continue;
            const arm = (held.hand === "throwing") === left < right ? "L" : "R";
            const kind = `${role === "P" ? "pitcher" : "fielder"} ${throws} ${held.hand}`;
            seen.set(kind, (seen.get(kind) ?? 0) + 1);
            if (arm !== throws)
              wrong.add(
                `${label(script, role, t)} ball in the ${held.hand} hand on the wrong side`,
              );
          }
        }
      }
      expect([...wrong]).toEqual([]);
      // At Fast a play is often over before the ball comes back to the glove.
      expect(seen.get("pitcher L glove") ?? 0).toBeGreaterThan(pacing === "fast" ? 0 : 20);
      for (const kind of ["pitcher L throwing", "pitcher R throwing"])
        expect(seen.get(kind) ?? 0, kind).toBeGreaterThan(20);
    },
    300_000,
  );

  it("changes with the position, when an outfielder is moved to where only right arms play", () => {
    const [script] = filmGame(42);
    const fielder = script.actors.find(({ role }) => role === "LF")!;
    const root = new Group();
    const pool = new ActorPool(root, library, [look, look]);
    for (const throws of ["L", "R"] as const) {
      const moved = { ...fielder, throws };
      pool.update({ ...script, actors: [moved] }, 1, overhead());
      expect(drawn(root, moved).map(({ userData }) => userData.throws)).toEqual([throws]);
    }
    pool.dispose();
  }, 60_000);
});
