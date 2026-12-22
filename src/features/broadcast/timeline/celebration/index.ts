import type { GroundPoint } from "@feat/broadcast/field/geometry";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";

import type { ScriptDraft } from "../scriptDraft";
import type { Stage } from "../stage";
import type { Pacing } from "../types";
import { makeRoom } from "./elbowRoom";
import type { Trot } from "./homeRun";
import { welcomeHome } from "./homeRun";
import { sideOf } from "./teammates";
import { chaseHero, pileAtPlate, recut, showPile } from "./walkOff";
import { winningLine } from "./win";

/**
 * What players do about the big moments. Everything here starts after `revealAt`, and only
 * realistic and brisk broadcasts stay long enough to show it.
 */

type FieldEvent = Extract<PlayEvent, { kind: "pitch" | "steal" }>;

/** Nothing left for the plate umpire to crouch for. */
const standUp = (draft: ScriptDraft): void => {
  const umpire = draft.actors.get("ump_plate");
  umpire?.loop("stand", Math.max(umpire.idleFrom, draft.revealAt + 1));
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
  const end = welcomeHome(draft, event, trot);
  makeRoom(draft, draft.revealAt);
  return end;
};

/** Seconds we stay with a team that has just won it at bat. */
const PARTY = 10;

/** Seconds of celebration that a shorter broadcast keeps, from the last out or the winning run. */
const KEEPS = { realistic: Infinity, brisk: 11, fast: 3 } as const;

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
  let end: number;
  if (homer) {
    showPile(draft, sideOf(winner));
    end = draft.plateAt + PARTY;
  } else if (walkOff) end = chaseHero(draft, event, stage) + PARTY;
  else {
    standUp(draft);
    const { shaken, meet, through } = winningLine(draft, event, stage);
    end = through + 1;
    const side = sideOf(winner);
    const mound: GroundPoint = [side * 0.5, -16];
    const line: GroundPoint = [side * 9.5, -7.6];
    recut(draft, from + 1.1, [
      { t: from + 1.1, kind: "pitcher_close", subject: "P" },
      { t: from + 3.4, kind: "gathering", subject: "P", focus: mound },
      { t: shaken + 0.8, kind: "crowd", subject: null },
      { t: Math.max(shaken + 3.4, meet - 2), kind: "greeting", subject: null, focus: line },
      { t: meet + 3.2, kind: "face_close", subject: "P" },
      { t: meet + 6, kind: "greeting", subject: null, focus: line },
    ]);
  }
  makeRoom(draft, from);
  end = Math.min(end, Math.max(over, from + KEEPS[pacing]));
  if (pacing === "fast") end = over + 3;
  draft.shot({ t: end - 0.1, kind: "overview", subject: null });
  const music = winner === 1 ? "victory" : "postgame";
  draft.cue({ t: from + 4, kind: "organ", piece: music, maxDuration: 30 });
  draft.cue({ t: from + 6, kind: "booth", beat: "final" });
  return end + (pacing === "realistic" ? 3 : 1);
};
