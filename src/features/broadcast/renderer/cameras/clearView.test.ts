import { buildBowl } from "@blipit/scene3d/renderer/ballpark/bowl";
import { designFor } from "@blipit/scene3d/renderer/ballpark/design";
import { buildDugouts } from "@blipit/scene3d/renderer/ballpark/dugouts";
import { distanceToWall } from "@blipit/scene3d/renderer/ballpark/layout";
import { MeshBuilder } from "@blipit/scene3d/renderer/ballpark/meshBuilder";
import type { CameraMode } from "@blipit/scene3d/renderer/cameras/CameraRig";
import { CameraRig } from "@blipit/scene3d/renderer/cameras/CameraRig";
import type { ShotKind } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { PlayEvent } from "@feat/gameplay/context/index";
import { Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, Vector2 } from "three";
import { beforeAll, expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

import { buildPlayScript } from "../../timeline/buildScript";
import type { Stage } from "../../timeline/stage";
import { stageAfter } from "../../timeline/stage";

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

const team = { abbreviation: "HOM", primary: "#123456", secondary: "#abcdef" };
const SCREENS = { upright: 0.46, tablet: 0.72, wide: 1.6, sideways: 2.2 };
/** Manual choices in the camera menu. */
const CHOICES: ShotKind[] = ["center_field", "behind_plate", "infield_action", "wide", "overview"];
/** Where in the picture to look for something standing in the way. */
const SPOTS = [[0, 0], [-0.5, 0], [0.5, 0], [0, 0.4], [0, -0.4], [-0.5, -0.4], [0.5, -0.4]]; // prettier-ignore
/** Anything this close is the building the camera is standing in, not something in the shot. */
const IN_THE_WAY = 4;

const structure = (): Mesh[] => {
  const parts = {
    masonry: new MeshBuilder(),
    painted: new MeshBuilder(),
    metal: new MeshBuilder(),
    glow: new MeshBuilder(),
  };
  const design = designFor("clear-view", team as never);
  buildBowl(parts, design);
  buildDugouts([team, team] as never, parts, design);
  return [parts.masonry, parts.painted].map((part) => {
    const mesh = new Mesh(part.build(), new MeshBasicMaterial({ side: 2 }));
    mesh.updateMatrixWorld();
    return mesh;
  });
};

const scriptsOf = (seed: number): PlayScript[] => {
  let stage: Stage | null = null;
  return (playGame(seed).events as PlayEvent[]).map((event) => {
    const script = buildPlayScript(event, { stage, pacing: "realistic" });
    stage = stageAfter(script);
    return script;
  });
};

let park: Mesh[];
let scripts: PlayScript[];
beforeAll(() => {
  park = structure();
  scripts = scriptsOf(42);
});

it("notices a camera buried under the seats behind home plate", () => {
  const ray = new Raycaster();
  const buried = new PerspectiveCamera(45, SCREENS.upright, 0.3, 900);
  buried.position.set(0, 2, 27);
  buried.updateMatrixWorld();
  ray.setFromCamera(new Vector2(0, -0.4), buried);
  expect(ray.intersectObjects(park, false)[0].distance).toBeLessThan(IN_THE_WAY * 2);
});

// One screen at a time, and a turn between plays, so a slow machine still answers the test runner.
it.each(Object.entries(SCREENS))(
  "never puts a camera inside the building (%s)",
  async (_, aspect) => {
    const ray = new Raycaster();
    const problems = new Set<string>();
    const seen = new Set<string>();
    const look = (script: PlayScript, time: number, mode: CameraMode, label: string): void => {
      const camera = new PerspectiveCamera(30, aspect, 0.3, 900);
      new CameraRig(camera).update({ script, time, replaying: false }, mode, 1);
      camera.updateMatrixWorld();
      // Out on the field there is nothing to be inside of.
      if (distanceToWall(camera.position.x, camera.position.z) > IN_THE_WAY + 3) return;
      const at = camera.position.toArray().map((v) => v.toFixed(0));
      const turn = [camera.rotation.x, camera.rotation.y].map((v) => v.toFixed(1));
      const key = [...at, ...turn].join();
      if (seen.has(key)) return;
      seen.add(key);
      for (const [x, y] of SPOTS) {
        ray.setFromCamera(new Vector2(x, y), camera);
        const hit = ray.intersectObjects(park, false)[0];
        if (hit && hit.distance < IN_THE_WAY)
          problems.add(`${label}: ${hit.distance.toFixed(1)} m at ${x},${y}`);
      }
    };
    for (const script of scripts) {
      await takeTurn();
      script.shots.forEach((shot, i) => {
        const end = script.shots[i + 1]?.t ?? script.duration;
        for (const k of [0.05, 0.6]) look(script, shot.t + (end - shot.t) * k, "auto", shot.kind);
      });
    }
    const live = scripts.filter(({ hit }) => hit).slice(0, 12);
    for (const script of live) {
      await takeTurn();
      for (const kind of CHOICES)
        for (const time of [1, script.revealAt]) look(script, time, kind, `chosen ${kind}`);
    }
    expect([...problems].slice(0, 20)).toEqual([]);
  },
);
