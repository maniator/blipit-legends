import { Group, PerspectiveCamera } from "three";
import { expect, it, vi } from "vitest";

import { filmGame } from "../../regressions/games.testHelper";
import type { Character, CharacterLibrary, CharacterSpec, TeamLook } from "../types";
import { ActorPool } from "./ActorPool";

const look = { primary: "#123456", secondary: "#ffffff", home: true } as TeamLook;

it("takes the head from the one person the camera looks out of, and gives it back", () => {
  const people = new Map<string, { object: Group; setHeadless: ReturnType<typeof vi.fn> }>();
  const library = {
    create: (spec: CharacterSpec): Character => {
      const person = { object: new Group(), setHeadless: vi.fn() };
      people.set(spec.id, person);
      const rest = { setDistance() {}, applyPose() {}, setBat() {}, dispose() {} };
      return { ...person, ...rest } as unknown as Character;
    },
  } as unknown as CharacterLibrary;
  const pool = new ActorPool(new Group(), library, [look, look]);
  const camera = new PerspectiveCamera(60, 1.78, 0.3, 900);
  camera.position.set(0, 3, 20);
  camera.updateMatrixWorld();
  const script = filmGame(11).find(({ event }) => event.kind === "pitch")!;
  while (pool.prepare(script));
  const batter = script.actors.find(({ role }) => role === "batter")!;
  const headless = () =>
    [...people.values()].filter(({ setHeadless }) => setHeadless.mock.lastCall?.[0]);

  pool.update(script, script.revealAt, camera, { track: batter, unseen: false });
  expect(headless()).toHaveLength(1);
  const [own] = headless();
  expect(own!.object.visible).toBe(true);

  pool.update(script, script.revealAt, camera, { track: batter, unseen: true });
  expect(own!.object.visible).toBe(false);

  // A replay, or the camera for the big screen.
  pool.update(script, script.revealAt, camera);
  expect(headless()).toEqual([]);
  expect(own!.object.visible).toBe(true);
});
