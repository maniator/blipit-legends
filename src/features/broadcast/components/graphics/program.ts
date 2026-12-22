import { isUntouched } from "@feat/broadcast/timeline/pregame";
import type { PlayEvent, State } from "@feat/gameplay/context/index";
import { isSubstitution } from "@feat/gameplay/context/playEvents";

import type { AtBatHistory } from "./atBatHistory";
import { dueUpGraphic, inningGraphic } from "./breakGraphics";
import { buildGraphics, careerGraphic } from "./buildGraphics";
import type { CareerBook } from "./careerBook";
import type { BroadcastGraphic } from "./graphic";

/** What the audience has just seen, and what that interrupted. */
export interface Program {
  revealed: PlayEvent | null;
  /** The latest event that was not a manager's move; null before the first pitch. */
  play: PlayEvent | null;
}

const isManagersMove = (event: PlayEvent): boolean =>
  isSubstitution(event) || event.kind === "defensive_shift";

/** A manager's move is a note in the program; everything else starts a new one. */
export const nextProgram = (program: Program, revealed: PlayEvent | null): Program => ({
  revealed,
  play: revealed && isManagersMove(revealed) ? program.play : revealed,
});

const boardsAround = (play: PlayEvent | null, state: State): BroadcastGraphic[] => {
  const ended = play && (play.kind === "pitch" || play.kind === "steal") && play.endsHalf;
  return ended ? [inningGraphic(play), dueUpGraphic(state, play.seq)] : [];
};

const introduces = (graphic: BroadcastGraphic): boolean =>
  graphic.kind === "career" || graphic.kind === "matchup";

/**
 * Everything to show, in order. A manager's move during a break comes first, and
 * then the boards it interrupted, with the new player in them.
 */
export const programGraphics = (
  { revealed, play }: Program,
  { state, history, careers }: { state: State; history: AtBatHistory; careers: CareerBook },
): BroadcastGraphic[] => {
  if (!revealed) {
    const career = isUntouched(state) ? careerGraphic(state, careers) : null;
    return career ? [career] : [];
  }
  const own = buildGraphics(revealed, history, careers);
  if (revealed === play) return own;
  const boards = boardsAround(play, revealed.after);
  const opening = play === null && isUntouched(revealed.after);
  if (boards.length === 0 && !opening) return own;
  const intro = own.find(introduces) ?? careerGraphic(revealed.after, careers);
  return [...own.filter((graphic) => !introduces(graphic)), ...boards, ...(intro ? [intro] : [])];
};
