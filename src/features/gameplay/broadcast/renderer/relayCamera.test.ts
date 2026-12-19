import { Vector3 } from "three";
import { expect, it } from "vitest";

import { sampleBroadcastPlay } from "../model";
import { assignments } from "../model/coverage";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "../model/play";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { fieldAngle } from "./actionShots";

it.each([true, false])(
  "stays with the thrower through each force before panning down the line (replay %s)",
  (replay) => {
    // Pitch 104 used to jump from a close shot of the shortstop's load
    // to a view covering the entire infield on the frame of release.
    for (const key of [11, 13, 24, 104]) {
      const play = event(
        game,
        { ...game, pitchKey: key },
        {
          kind: key === 104 ? "double-play" : key === 13 ? "fielder-choice" : "groundout",
          forceBase: key === 104 || key === 13 ? 2 : 1,
          contact: "ground",
          pitchType: key === 104 ? "changeup" : "fastball",
        },
      );
      play.before.teams = ["ct_fixture_away_00", "ct_fixture_home_00"];
      const fielders = assignments(play);
      for (const [i, thrower] of fielders.entries()) {
        if (!thrower.releaseAt) continue;
        const start = broadcastElapsedAtProgress(6500, play, thrower.releaseAt);
        const end = broadcastElapsedAtProgress(6500, play, fielders[i + 1].catchAt);
        let previous;
        for (let ms = start - 100; ms <= end + 30; ms += 1000 / 60) {
          const frame = sampleBroadcastPlay(play, broadcastProgressAtElapsed(6500, play, ms));
          const pose = fieldAngle(frame.ball, frame.players, { outfield: false, replay });
          const label = key + "/" + thrower.player.slot + " " + Math.round(ms - start);
          const target = new Vector3(...pose.target);
          if (previous) {
            expect(target.distanceTo(previous.target), label).toBeLessThan(1.6);
            expect(Math.abs(pose.fov - previous.fov), label).toBeLessThan(2.6);
          }
          if (Math.abs(ms - start) < 83 || Math.abs(end - ms) < 83) {
            const subject = ms - start < 83 ? thrower : fielders[i + 1];
            const actor = frame.players.find((p) => p.id === subject.player.id)!;
            const chest = new Vector3(...actor.position);
            chest.y += 1;
            expect(target.distanceTo(chest), label).toBeLessThan(2.9);
          }
          previous = { target, fov: pose.fov };
        }
      }
    }
  },
);
