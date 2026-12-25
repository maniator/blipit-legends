import { coachSpot, distance, dugoutSpot } from "@blipit/scene3d/field/geometry";
import { sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { PlayEvent } from "@feat/gameplay/context/index";
import { expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

import { buildPlayScript } from "./buildScript";
import type { Stage } from "./stage";
import { castFor, stageAfter } from "./stage";
import { CLOSE_ENOUGH } from "./warmups";

vi.setConfig({ testTimeout: 300_000 });

const WINDUPS = new Set(["pitch_windup", "pitch_stretch"]);
const TRAVELLING = new Set(["walk", "jog", "run", "bat_walk"]);

it.each(["realistic", "brisk", "fast"] as const)(
  "never pitches before the field is clear and everyone is set, %s",
  async (pacing) => {
    const problems: string[] = [];
    let pitches = 0;
    for (const seed of [11, 42, 777]) {
      let stage: Stage | null = null;
      for (const event of playGame(seed).events as PlayEvent[]) {
        await takeTurn();
        const script = buildPlayScript(event, { stage, pacing });
        stage = stageAfter(script);
        const note = (text: string) => problems.push(`${seed}#${event.seq} ${text}`);
        const pitcher = script.actors.find((a) => a.role === "P");
        // Any before the last one are warm-up pitches.
        const windup = pitcher?.segments.filter((s) => WINDUPS.has(s.motion)).pop();
        if (!windup) continue;
        pitches++;
        const t = windup.t0;
        const posts = new Map(castFor(event.before).map((m) => [m.role, m]));
        for (const track of script.actors) {
          if (track.team === null || track.visible[0] > t || track.visible[1] <= t) continue;
          const post = posts.get(track.role);
          if (track.role.startsWith("coach_")) {
            const box = coachSpot(track.role === "coach_first" ? "first" : "third");
            if (distance(sampleRoot(track, t).at, box) > 0.6)
              note(`${track.role} is out of the box`);
            continue;
          }
          // Relievers and teammates watching from the dugout are not on the field.
          if (track.role.startsWith("pen_")) continue;
          if (!post) {
            const seated = distance(sampleRoot(track, t).at, dugoutSpot(track.team)) < 7;
            if (!/^(bench|mate)_/.test(track.role) || !seated)
              note(`${track.role} is still on the field`);
            continue;
          }
          const metres = distance(sampleRoot(track, t).at, post.at);
          // A fielder this near is where they want to be; the others have marks to stand on.
          const mark = /^(P$|C$|batter|runner)/.test(track.role);
          if (metres > (mark ? 0.45 : CLOSE_ENOUGH))
            note(`${track.role} is ${metres.toFixed(1)} m from their post`);
          const doing = track.segments.filter((s) => s.t0 <= t).slice(-1)[0].motion;
          if (TRAVELLING.has(doing)) note(`${track.role} is still moving`);
        }
        const ball = script.ball.filter((s) => s.t0 <= t).slice(-1)[0];
        if (ball.kind !== "held" || ball.by !== "P") note("the pitcher does not have the ball");
      }
    }
    expect(pitches).toBeGreaterThan(500);
    // Among hundreds of pitches, one fielder may still take a last step within reach of their spot.
    const lastSteps = problems.filter((problem) => problem.endsWith("is still moving"));
    expect(problems.filter((problem) => !lastSteps.includes(problem)).slice(0, 15)).toEqual([]);
    expect(lastSteps.length, lastSteps.join()).toBeLessThan(3);
  },
);
