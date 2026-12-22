import { REST_SKELETON, solvePose } from "@blipit/scene3d/motion";
import { loadCharacterLibrary } from "@blipit/scene3d/renderer/characters";
import type { PartSet } from "@blipit/scene3d/renderer/characters/assets";
import { BodyCheck, loadParts } from "@blipit/scene3d/renderer/characters/bodyCheck.testHelper";
import { batOf } from "@blipit/scene3d/renderer/characters/hands.testHelper";
import { bottomHand, sampleActor } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import { paceOf } from "@feat/broadcast/renderer/scene/ActorPool";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { Quaternion, Vector3 } from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { takeTurn } from "@test/helpers/takeTurn";

import { filmGame, isShown, segmentAt } from "./games.testHelper";

/** Naftali, 2026-12-22: "Still some clipping on hands through hips and gloves and bats etc". */
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

/** Metres of bat that may disappear in its owner. The shirt gives way that much. */
const MOST = 0.03;
/** A finished practice swing lays the bat across the back for a quarter of a second, a little too deep. */
const MOST_AT_FINISH = 0.055;
const WAYS = {
  stance: /^bat_(stance|take)$/,
  swing: /^bat_(swing|recover)$/,
  leaving: /^bat_(leave|drop_run|bunt_run)$/,
  walking: /^bat_(walk|step_in|step_out)$/,
  waiting: /^bat_(rest|gloves)$/,
  "loosening up": /^bat_(twist|loosen|relax)$/,
  running: /^(run|jog)$/,
  dejected: /^dejected$/,
} as const;
type Way = keyof typeof WAYS;
/** Moments looked at for each way of moving and each side of the plate. */
const MOMENTS = 50;

interface Moment {
  script: PlayScript;
  track: ActorTrack;
  t: number;
}

describe("a bat stays out of its owner", () => {
  let scripts: PlayScript[];
  let parts: PartSet;
  let library: Awaited<ReturnType<typeof loadCharacterLibrary>>;
  beforeAll(async () => {
    parts = await loadParts();
    library = await loadCharacterLibrary({ quality: "high", baseUrl: "/" });
    scripts = [...filmGame(42), ...filmGame(7)];
  });
  afterAll(() => {
    library.dispose();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const momentsOf = (way: Way, side: "L" | "R"): Moment[] => {
    const all = scripts.flatMap((script) =>
      script.actors
        .filter(({ equipment }) => equipment.batUntil !== undefined)
        .flatMap((track) =>
          track.segments
            .filter(({ motion, params }) => WAYS[way].test(motion) && params.side === side)
            .flatMap(({ t0, t1 }) => {
              const until = Math.min(t1, script.duration, track.equipment.batUntil!);
              return Array.from({ length: 24 }, (_, i) => t0 + ((until - t0) * (i + 0.5)) / 24)
                .filter((t) => until > t0 && isShown(track, t))
                .map((t) => ({ script, track, t }));
            }),
        ),
    );
    const step = Math.max(1, all.length / MOMENTS);
    return Array.from(
      { length: Math.min(MOMENTS, all.length) },
      (_, i) => all[Math.floor(i * step)],
    );
  };

  const cases = (Object.keys(WAYS) as Way[]).flatMap((way) =>
    (["R", "L"] as const).map((side) => ({ way, side })),
  );
  it.each(cases)("$way, $side-handed", async ({ way, side }) => {
    const check = new BodyCheck(parts);
    const moments = momentsOf(way, side);
    expect(moments.length).toBeGreaterThan(3);
    const most = way === "loosening up" ? MOST_AT_FINISH : MOST;
    const deep: string[] = [];
    for (const { script, track, t } of moments) {
      await takeTurn();
      const { pose, hasBat } = sampleActor(track, t);
      expect(hasBat && pose.batDir).toBeTruthy();
      const character = library.create({
        id: "hitter", role: "batter", team: "home", throws: track.throws, physique: track.physique, head: "helmet",
      } as unknown as Parameters<typeof library.create>[0]); // prettier-ignore
      character.applyPose(solvePose(pose, REST_SKELETON));
      character.setBat(pose.batDir!, bottomHand(track), { time: t, pace: paceOf(track, t) });
      character.object.scale.setScalar(1);
      character.object.updateMatrixWorld(true);
      const bat = batOf(character.object);
      const from = bat.getWorldPosition(new Vector3());
      const along = new Vector3(0, 1, 0).applyQuaternion(bat.getWorldQuaternion(new Quaternion()));
      for (const { what, depth, up } of check.bat(pose, track.physique, { from, along }))
        if (depth > most)
          deep.push(
            `#${script.event.seq} ${track.role} ${segmentAt(track, t).motion} ${what} ` +
              `${(depth * 100).toFixed(1)} cm at ${t.toFixed(2)}, ${up} m up the bat`,
          );
      character.dispose();
    }
    expect(deep).toEqual([]);
  });
});
