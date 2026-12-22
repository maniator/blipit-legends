import type { Character, CharacterLibrary, CharacterSpec } from "@blipit/scene3d/renderer/types";
import { sampleActor } from "@blipit/scene3d/timeline/sampling";
import { filmGame } from "@feat/broadcast/regressions/games.testHelper";
import { Group, PerspectiveCamera } from "three";
import { expect, it } from "vitest";

import { ActorPool } from "./ActorPool";

type Looks = ConstructorParameters<typeof ActorPool>[2];

/** What the pitchers of a game are told about the ball in their hand, by the arm they throw with. */
it("closes the throwing hand on a ball, and only while there is one", () => {
  const told = new Map<string, { hand: "l" | "r"; share: number }>();
  const library = {
    create: ({ id }: CharacterSpec) =>
      ({
        object: new Group(),
        scale: 1,
        applyPose: () => {},
        setBat: () => {},
        setBall: (hand: "l" | "r", share: number) => told.set(id, { hand, share }),
        setDistance: () => {},
        dispose: () => {},
      }) as unknown as Character,
  } as unknown as CharacterLibrary;
  const seen = new Set<string>();
  for (const script of filmGame(42)) {
    const pitcher = script.actors.find(({ role }) => role === "P");
    const [from, to] = pitcher?.ballInHand?.[0] ?? [0, 0];
    if (!pitcher || to - from < 0.5 || seen.has(pitcher.throws)) continue;
    seen.add(pitcher.throws);
    const pool = new ActorPool(new Group(), library, [null, null] as unknown as Looks);
    const alone = { ...script, actors: [pitcher] };
    const camera = new PerspectiveCamera(60);
    const shareAt = (t: number) => {
      const { root, scale } = sampleActor(pitcher, t);
      camera.position.set(root.at[0], 1 * scale, root.at[1] + 8);
      camera.lookAt(root.at[0], 1 * scale, root.at[1]);
      camera.updateMatrixWorld();
      told.clear();
      while (pool.prepare(alone));
      pool.update(alone, t, camera);
      return [...told.values()][0];
    };
    expect(shareAt((from + to) / 2)).toEqual({ hand: pitcher.throws.toLowerCase(), share: 1 });
    const after = pitcher.ballInHand!.at(-1)![1] + 0.3;
    if (after < Math.min(script.duration, pitcher.visible[1])) expect(shareAt(after).share).toBe(0);
    pool.dispose();
  }
  expect([...seen].sort()).toEqual(["L", "R"]);
});
