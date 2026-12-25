import { CameraRig } from "@blipit/scene3d/renderer/cameras/CameraRig";
import { bodyAt, sampleRoot, toWorld } from "@blipit/scene3d/timeline/sampling";
import { PerspectiveCamera } from "three";
import { expect, it } from "vitest";

import { takeTurn } from "@test/helpers/takeTurn";

import { filmGame, isShown, label } from "./games.testHelper";

const CLOSE = new Set(["player_close", "face_close", "batter_close", "pitcher_close"]);
/** Half the width of a body, in metres. */
const BODY = 0.3;
/** Height of a cap. A camera high above the wall looks over a player's head. */
const HEAD = 1.9;
/** What the close-up is about, metres above the ground. */
const CHEST = 1.2;
/** Moments of a close-up to look at. Somebody may walk past, but not stand there. */
const MOMENTS = 5;
const WALKS_PAST = 1;

/** Reported by a review: close-ups that showed somebody else's back. */
it.each([11, 42])(
  "nobody stands in front of the player a close-up is about, seed %s",
  async (seed) => {
    const camera = new PerspectiveCamera(30, 1.78, 0.3, 900);
    const blocked: string[] = [];
    let looks = 0;
    for (const script of filmGame(seed)) {
      await takeTurn();
      script.shots.forEach((shot, i) => {
        const subject = script.actors.find(({ role }) => role === shot.subject);
        const end = Math.min(script.shots[i + 1]?.t ?? Infinity, script.duration);
        if (!CLOSE.has(shot.kind) || !subject || end - shot.t < 0.6) return;
        looks++;
        const hidden = new Map<string, number>();
        for (let moment = 0.5; moment < MOMENTS; moment++) {
          const time = shot.t + ((end - shot.t) * moment) / MOMENTS;
          new CameraRig(camera).update({ script, time, replaying: false }, "auto", 1 / 30);
          const { pelvis } = bodyAt(subject, time);
          const [x, , z] = toWorld(sampleRoot(subject, time), subject.physique.height, pelvis);
          const { x: cx, y: height, z: cz } = camera.position;
          const length = Math.hypot(x - cx, z - cz);
          for (const other of script.actors) {
            if (other === subject || !isShown(other, time)) continue;
            const [ox, oz] = sampleRoot(other, time).at;
            const along = ((ox - cx) * (x - cx) + (oz - cz) * (z - cz)) / length;
            const aside = ((ox - cx) * (z - cz) - (oz - cz) * (x - cx)) / length;
            const line = height + ((CHEST - height) * along) / length;
            if (along > 0 && along < length - 0.2 && line < HEAD && Math.abs(aside) < BODY)
              hidden.set(other.role, (hidden.get(other.role) ?? 0) + 1);
          }
        }
        for (const [role, moments] of hidden)
          if (moments > WALKS_PAST)
            blocked.push(`${label(script, `${shot.subject}`, shot.t)}: ${role} ${moments}`);
      });
    }
    expect(looks).toBeGreaterThan(100);
    expect(blocked).toEqual([]);
  },
  300_000,
);
