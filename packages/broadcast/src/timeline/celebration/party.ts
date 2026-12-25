import { type SeriesStakes, wonWith } from "@blipit/league";
import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import type { ActorRole, Pacing, Shot } from "@blipit/scene3d/timeline/types";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";

import type { ScriptDraft } from "../scriptDraft";
import { recut, roar } from "./pile";

/** What the team that wins this game has won with it. */
export type Prize = ReturnType<typeof wonWith>;

/** What this play wins, if it ends the game. */
export const prizeOf = ({ after }: Pick<PlayEvent, "after">): Prize => {
  const { score } = after;
  const series: SeriesStakes | undefined = after.series;
  return score[0] === score[1] ? "game" : wonWith(series, score[0] > score[1] ? 0 : 1);
};

/** Seconds we stay with a team that has just won, once everybody is together. */
export const PARTY: Record<Prize, Record<Exclude<Pacing, "instant">, number>> = {
  game: { realistic: 10, brisk: 5, fast: 2 },
  series: { realistic: 17, brisk: 7, fast: 2 },
  title: { realistic: 26, brisk: 11, fast: 3 },
};
/** Seconds they jump up and down together: past the end of the broadcast. */
export const pileFor = (prize: Prize): number => PARTY[prize].realistic + 4;
/** How many come out of the dugout. For the title that is everyone there is. */
export const GUESTS: Record<Prize, number> = { game: 11, series: 14, title: 17 };

/** Seconds a picture of a long party stays. */
const TURN = 4.6;

/** What the cameras find while a party that is about more than a game goes on. */
export const showOn = (
  draft: ScriptDraft,
  {
    prize,
    from,
    until,
    middle,
    hero,
    team,
  }: {
    prize: Prize;
    from: number;
    until: number;
    middle: GroundPoint;
    hero: ActorRole;
    team: 0 | 1;
  },
): void => {
  if (prize === "game") return;
  const pile: Omit<Shot, "t"> = { kind: "gathering", subject: null, focus: middle };
  const rounds: Omit<Shot, "t">[] = [
    { kind: "face_close", subject: hero },
    pile,
    { kind: "crowd", subject: null },
    pile,
    ...(prize === "title" ? [{ kind: "scoreboard", subject: null } as const, pile] : []),
  ];
  // Somebody who has only just come up on the screen stays there for a moment.
  const count = Math.floor((until - from) / TURN);
  const shots = Array.from({ length: count }, (_, i) => ({
    t: from + i * TURN,
    ...rounds[i % rounds.length],
  }));
  if (shots.length) recut(draft, from, shots);
  // The stands get up again and again.
  for (let t = from; t < until - 3; t += 6.5) roar(draft, t, team);
};
