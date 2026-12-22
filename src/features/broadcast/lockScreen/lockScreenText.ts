import { ordinal } from "@feat/broadcast/components/gameFacts";
import type { ScorebugView } from "@feat/broadcast/components/scorebugView";
import { yourCall } from "@feat/broadcast/floating/drawFloatingFrame";
import type { DecisionType } from "@feat/gameplay/context/index";

export interface LockScreenText {
  title: string;
  /** The second line, which every phone shows. */
  detail: string;
}

/** The game in the two lines a lock screen has for a song and its artist. */
export const lockScreenText = (
  view: ScorebugView,
  teamNames: readonly [string, string],
  decision: DecisionType | null,
): LockScreenText => {
  const title = `${teamNames[0]} ${view.score[0]}, ${teamNames[1]} ${view.score[1]}`;
  if (view.final) return { title, detail: "Final" };
  if (decision) return { title, detail: yourCall(decision) };
  const half = view.half === 0 ? "Top" : "Bottom";
  const outs = `${view.outs} ${view.outs === 1 ? "out" : "outs"}`;
  return { title, detail: `${half} of the ${ordinal(view.inning)}, ${outs}` };
};
