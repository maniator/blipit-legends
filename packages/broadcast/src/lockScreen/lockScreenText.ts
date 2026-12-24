import type { TeamLook } from "@blipit/scene3d/renderer/types";
import { spokenTeam } from "@feat/broadcast/booth/writer/names";
import { ordinal } from "@feat/broadcast/components/gameFacts";
import type { ScorebugView } from "@feat/broadcast/components/scorebugView";
import { yourCall } from "@feat/broadcast/floating/drawFloatingFrame";
import type { DecisionType } from "@feat/gameplay/context/index";

export interface LockScreenText {
  title: string;
  /** The second line, which every phone shows. */
  detail: string;
}

/** What an Android phone shows of a title before it cuts it off, and the home score with it. */
const TITLE_FITS = 22;

const scoreLine = (
  [away, home]: ScorebugView["score"],
  labels: readonly [string, string],
  looks: readonly [TeamLook, TeamLook],
): string => {
  const [visitors, hosts] = labels.map((label) => spokenTeam(label).bare);
  const named = `${visitors} ${away}, ${hosts} ${home}`;
  if (visitors !== hosts && named.length <= TITLE_FITS) return named;
  const [first, second] = looks.map(({ abbreviation }) => abbreviation);
  if (first !== second) return `${first} ${away}, ${second} ${home}`;
  // Two teams from one city: a title that may be cut off beats one that names the same team twice.
  return visitors !== hosts ? named : `${labels[0]} ${away}, ${labels[1]} ${home}`;
};

/** The game in the two lines a lock screen has for a song and its artist. */
export const lockScreenText = (
  view: ScorebugView,
  teamNames: readonly [string, string],
  looks: readonly [TeamLook, TeamLook],
  decision: DecisionType | null,
): LockScreenText => {
  const title = scoreLine(view.score, teamNames, looks);
  if (view.final) return { title, detail: "Final" };
  if (decision) return { title, detail: yourCall(decision) };
  const half = view.half === 0 ? "Top" : "Bottom";
  const outs = `${view.outs} ${view.outs === 1 ? "out" : "outs"}`;
  return { title, detail: `${half} of the ${ordinal(view.inning)}, ${outs}` };
};
