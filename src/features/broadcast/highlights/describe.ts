import { ordinal, playerName } from "@feat/broadcast/components/gameFacts";
import { homeRunTitle, RESULT_TEXT } from "@feat/broadcast/components/graphics/playText";
import type { ScorebugView } from "@feat/broadcast/components/scorebugView";
import { scorebugView, thirdOutView } from "@feat/broadcast/components/scorebugView";

import type { Highlight } from "./bestPlays";

export interface HighlightText {
  /** "Bottom of the 5th" */
  inning: string;
  /** What happened. Null until the picture has shown it. */
  title: string | null;
  /** Who is up, then who did it. */
  detail: string;
}

const nameOf = (play: Highlight, team: 0 | 1, id: string | null): string =>
  playerName(play.before, team, id);

const lower = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

const titleOf = (play: Highlight): string => {
  const title =
    play.kind === "steal"
      ? play.success
        ? "Stolen base"
        : "Caught stealing"
      : play.result === "homerun"
        ? homeRunTitle(play.runs)
        : RESULT_TEXT[play.result!];
  if (!play.endsGame) return title;
  const [away, home] = play.after.score;
  const walkOff = play.battingTeam === 1 && home > away && play.runs > 0;
  return walkOff ? `Walk-off ${lower(title)}` : `Final out: ${lower(title)}`;
};

const detailOf = (play: Highlight): string => {
  const team = play.battingTeam;
  if (play.kind === "steal")
    return nameOf(play, team, play.moves.find((m) => m.to !== m.from)?.playerId ?? null);
  const batter = nameOf(play, team, play.batterId);
  if (play.result === "strikeout" && play.pitcherId)
    return `${nameOf(play, (1 - team) as 0 | 1, play.pitcherId)} strikes out ${batter}`;
  if (play.outs > 0) return `${batter} batting`;
  if (play.result === "homerun" || play.runs === 0) return batter;
  return `${batter}, ${play.runs} ${play.runs === 1 ? "run scores" : "runs score"}`;
};

export const describeHighlight = (play: Highlight, revealed: boolean): HighlightText => ({
  inning: `${play.battingTeam === 0 ? "Top" : "Bottom"} of the ${ordinal(play.inning)}`,
  title: revealed ? titleOf(play) : null,
  detail: revealed ? detailOf(play) : `${nameOf(play, play.battingTeam, play.batterId)} batting`,
});

/** The scorebug as it stood: before the play, then after its outcome was known. */
export const scorebugThen = (play: Highlight, revealed: boolean): ScorebugView =>
  revealed ? (thirdOutView(play) ?? scorebugView(play.after)) : scorebugView(play.before);
