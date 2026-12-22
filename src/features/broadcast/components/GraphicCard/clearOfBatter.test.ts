import { CameraRig } from "@blipit/scene3d/renderer/cameras/CameraRig";
import { sampleActor, toWorld } from "@blipit/scene3d/timeline/sampling";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import type { Stage } from "@feat/broadcast/timeline/stage";
import { stageAfter } from "@feat/broadcast/timeline/stage";
import { PerspectiveCamera, Vector3 } from "three";
import { expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

vi.setConfig({ testTimeout: 300_000 });

/** Tallest a card gets, and the controls below it, in CSS pixels. The browser tests hold it to this. */
const CARD_AND_CONTROLS = { phone: 138, wide: 150 };
/** Share of the width a card may take where the picture is wider than a phone. */
const CARD_WIDTH = 0.36;

/** From the chest up; on wide pictures the whole body but the shoes, because there the card is beside it. */
const CHEST_UP = [1.3, 1.5, 1.75];
const WHOLE_BODY = [0.25, 0.5, 0.9, ...CHEST_UP];

it.each([
  ["small phone, in the page", 320, 400],
  ["phone, in the page", 390, 487],
  ["phone, full screen", 390, 844],
  ["phone, sideways", 844, 366],
  ["tablet, sideways", 1180, 640],
  ["desktop", 1920, 1080],
])("cards stay clear of a batter coming up (%s)", async (_, width, height) => {
  const phone = width <= 640;
  const camera = new PerspectiveCamera(30, width / height, 0.3, 900);
  const rig = new CameraRig(camera);
  const covered: string[] = [];
  let looks = 0;
  let stage: Stage | null = null;
  for (const event of playGame(42).events) {
    await takeTurn();
    const script = buildPlayScript(event, { stage, pacing: "realistic" });
    stage = stageAfter(script);
    const batter = script.actors.find(({ role }) => role === "batter");
    if (event.kind !== "pitch" || !batter) continue;
    script.shots.forEach((shot, i) => {
      // By the time he runs, the card about him coming up is long gone.
      if (shot.subject !== "batter" || shot.kind === "runner" || shot.t >= script.revealAt) {
        // Seen all the same: the next shot may swing over from it instead of cutting.
        rig.update({ script, time: shot.t, replaying: false }, "auto", 0.5);
        return;
      }
      const end = Math.min(script.shots[i + 1]?.t ?? script.duration, script.revealAt);
      // Someone on the move may brush the card's edge; it must not stay that way.
      let before = new Set<number>();
      for (let time = shot.t; time < end; time += 0.5) {
        const now = new Set<number>();
        rig.update({ script, time, replaying: false }, "auto", 0.5);
        camera.updateMatrixWorld();
        const { root, scale, pose } = sampleActor(batter, time);
        const [x, , z] = toWorld(root, scale, pose.pelvis);
        looks++;
        for (const y of phone ? CHEST_UP : WHOLE_BODY) {
          const seen = new Vector3(x, y, z).project(camera);
          const left = ((seen.x + 1) / 2) * width;
          const bottom = ((seen.y + 1) / 2) * height;
          const inCard =
            bottom < CARD_AND_CONTROLS[phone ? "phone" : "wide"] &&
            (phone || left < width * CARD_WIDTH);
          if (!inCard || bottom <= 0 || left <= 0) continue;
          now.add(y);
          if (before.has(y))
            covered.push(`${shot.kind} ${event.seq} at ${time.toFixed(1)}, ${y} m up`);
        }
        before = now;
      }
    });
  }
  expect(looks).toBeGreaterThan(50);
  expect(covered.slice(0, 10)).toEqual([]);
});
