import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { distance, yawToward } from "@blipit/scene3d/field/geometry";
import type { Pacing } from "@blipit/scene3d/timeline/types";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";

import type { ScriptDraft } from "../scriptDraft";
import type { Stage } from "../stage";
import { chaseHero } from "./chase";
import { makeRoom } from "./elbowRoom";
import type { Trot } from "./homeRun";
import { welcomeHome } from "./homeRun";
import { mobTheMound } from "./mound";
import { PARTY, prizeOf, showOn } from "./party";
import { recut } from "./pile";
import { sideOf } from "./teammates";
import { pileAtPlate, showPile } from "./walkOff";
import { winningLine } from "./win";

/**
 * What players do about the big moments. Everything here starts after `revealAt`. A brisk broadcast
 * leaves sooner; a fast one shows only how a game is won.
 */

type FieldEvent = Extract<PlayEvent, { kind: "pitch" | "steal" }>;

/** Nothing left for the plate umpire to crouch for. */
const standUp = (draft: ScriptDraft): void => {
  const umpire = draft.actors.get("ump_plate");
  umpire?.loop("stand", Math.max(umpire.idleFrom, draft.revealAt + 1));
};

/** The catcher leaves the plate to those who are coming home. Four runs, and he goes to the mound. */
const stepAside = (draft: ScriptDraft, side: 1 | -1, slam: boolean): void => {
  const catcher = draft.get("C");
  const t0 = Math.max(catcher.idleFrom, draft.revealAt + 3);
  const to: GroundPoint = slam ? [0.5, -13] : [side * -2.7, 2];
  const metres = distance(catcher.where(t0).at, to);
  catcher.go({
    t0,
    t1: t0 + Math.max(2.6, metres / 1.8),
    via: [to],
    yaw: yawToward(to, [0, slam ? -18 : -10]),
  });
};

/** Once a home run hitter is on his way round. Returns when the picture may move on. */
export const celebrateHomeRun = (
  draft: ScriptDraft,
  event: Extract<PlayEvent, { kind: "pitch" }>,
  trot: Trot,
): number => {
  draft.plateAt = trot.home;
  standUp(draft);
  if (event.endsGame) return pileAtPlate(draft, event, trot);
  stepAside(draft, sideOf(event.battingTeam), trot.runners.length === 3);
  const end = welcomeHome(draft, event, trot);
  makeRoom(draft, draft.revealAt);
  return end;
};

/** Seconds from the last out until the booth goes on talking. */
const QUIET = { series: 9, title: 11 } as const;
/** No picture is shorter than this just because the broadcast is about to end. */
const GLANCE = 1.2;

/** The game is over. Returns when the script may end. */
export const celebrateWin = (
  draft: ScriptDraft,
  event: FieldEvent,
  {
    over,
    pacing,
    stage,
  }: { over: number; pacing: Exclude<Pacing, "instant">; stage: Stage | null },
): number => {
  const { score } = event.after;
  const winner = score[0] > score[1] ? 0 : 1;
  const walkOff = winner === event.battingTeam;
  const homer = walkOff && event.kind === "pitch" && event.result === "homerun";
  const from = draft.revealAt;
  // A fast broadcast doesn't wait for the trot: it leaves the team waiting at the plate.
  const trotting = homer && pacing !== "fast";
  const prize = prizeOf(event);
  const seconds = PARTY[prize][pacing];
  let end: number;
  if (homer) {
    showPile(draft, sideOf(winner), trotting);
    end = trotting ? draft.plateAt + seconds : over + 1;
    if (trotting) {
      const [middle, home] = [[sideOf(winner) * 0.5, -0.5] as const, draft.plateAt];
      showOn(draft, { prize, from: home + 10, until: end, middle, hero: "batter", team: winner });
    }
  } else if (walkOff) end = chaseHero(draft, event, { stage, prize, seconds }) + seconds;
  else if (prize !== "game") {
    standUp(draft);
    end = mobTheMound(draft, event, { stage, prize, seconds }) + seconds;
  } else {
    standUp(draft);
    const { shaken, meet, through } = winningLine(draft, event, stage);
    end = { realistic: through + 1, brisk: meet + 4, fast: shaken + 0.5 }[pacing];
    const side = sideOf(winner);
    const mound: GroundPoint = [side * -1.8, -16];
    const line: GroundPoint = [side * 9.5, -7.6];
    recut(draft, from + 1.1, [
      { t: from + 1.1, kind: "player_close", subject: "P" },
      { t: from + 3.4, kind: "gathering", subject: "P", focus: mound },
      // The catcher has far to go: a look at the bench that lost meanwhile.
      ...(shaken - from > 9
        ? [
            { t: from + 6.2, kind: "dugout", subject: null } as const,
            { t: from + 8.4, kind: "gathering", subject: "P", focus: mound } as const,
          ]
        : []),
      { t: shaken + 0.8, kind: "crowd", subject: null },
      { t: Math.max(shaken + 3.4, meet - 2), kind: "greeting", subject: null, focus: line },
      { t: meet + 3.2, kind: "face_close", subject: "P" },
      { t: meet + 6, kind: "greeting", subject: null, focus: line },
    ]);
  }
  makeRoom(draft, from);
  recut(draft, end - GLANCE, [{ t: end - 0.1, kind: "overview", subject: null }]);
  const music = winner === 1 ? "victory" : "postgame";
  // After a home run it is not over until he has touched the plate.
  const won = trotting ? draft.plateAt - 2 : from;
  draft.cue({ t: Math.min(won + 4, end - 0.5), kind: "organ", piece: music, maxDuration: 30 });
  // The call of a title is let sink in, with nothing but the crowd. A home run has had its trot.
  const quiet = pacing === "fast" || prize === "game" ? 6 : homer ? 2.6 : QUIET[prize];
  draft.cue({ t: Math.min(won + quiet, end), kind: "booth", beat: "final" });
  return end + (pacing === "realistic" ? 3 : 1);
};
