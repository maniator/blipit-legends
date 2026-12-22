import type { GroundPoint } from "@feat/broadcast/field/geometry";
import { distance, dugoutSpot } from "@feat/broadcast/field/geometry";

import type { ActorDraft } from "../actorDraft";
import { FOREVER } from "../actorDraft";
import type { Cosmetic } from "../cosmetic";
import { keepApart } from "../keepApart";
import type { ScriptDraft } from "../scriptDraft";
import type { ActorRole } from "../types";
import { pullUp } from "./crossPlate";
import { goIn } from "./teammates";

/**
 * Seconds people stand there before they turn for the dugout: the pitcher longest of all. Runners
 * left on base are often the only ones out there to show it.
 */
const STARE = {
  pitcher: [4.2, 5.4],
  batter: [2.8, 3.8],
  runner: [1.4, 2.6],
  others: [0.6, 2.4],
} as const;

const stareOf = (role: ActorRole): readonly [number, number] => {
  if (role === "P") return STARE.pitcher;
  if (role === "batter") return STARE.batter;
  return role.startsWith("runner") ? STARE.runner : STARE.others;
};

/** When somebody has let go of the ball, or has had a moment with it in his glove. */
export const doneWithBall = (draft: ScriptDraft, role: ActorRole): number =>
  Math.max(
    0,
    ...draft.ball.map((part) =>
      part.kind !== "held" || part.by !== role
        ? 0
        : part.t1 === FOREVER
          ? part.t0 + 0.6
          : part.t1 + 0.7,
    ),
  );

/** The side that lost: hands on hips, heads down, then the long walk in. */
export const sulk = (
  draft: ScriptDraft,
  {
    team,
    from,
    vary,
    party,
    clear = false,
    trotting = [],
  }: {
    team: 0 | 1;
    from: number;
    vary: Cosmetic;
    /** Where the winners are. */
    party?: GroundPoint;
    /** The camera needs the infield soon: the pitcher doesn't stand there for long. */
    clear?: boolean;
    /** Winners still on their way round the bases. */
    trotting?: readonly ActorDraft[];
  },
): void => {
  const sent = new Set<ActorRole>();
  for (const actor of draft.actors.values()) {
    const { role, visible, team: his } = actor.track;
    // Whoever is already on the way in keeps going.
    if (his !== team || visible[1] < FOREVER || /^(bench|exit|mate|coach)_/.test(role)) continue;
    const range = stareOf(role);
    const t0 = pullUp(
      actor,
      Math.max(
        from + vary.range(0, 0.5),
        Math.min(actor.arrival, from + 1.5),
        doneWithBall(draft, role),
      ),
    );
    const hurries = clear && role === "P";
    const leaves = t0 + (hurries ? 2 : vary.range(range[0], range[1]));
    if (leaves - t0 > 1.2 && role !== "on_deck") actor.play("dejected", t0);
    // Round the winners, and round the camera when it is about to look at them from close by.
    const side = team === 1 ? 1 : -1;
    const crowd: { at: GroundPoint; radius: number } | undefined = clear
      ? { at: [side * 4, -4], radius: 13 }
      : party && { at: party, radius: 7 };
    const metres = distance(actor.where(leaves).at, dugoutSpot(team));
    goIn(actor, leaves, metres > 45 || hurries ? 2.2 : 1.5, crowd);
    sent.add(role);
  }
  // Round the umpires, each other and a trot. Other winners are planned around this already.
  const others = [...draft.actors.values()].filter(({ track }) => track.team !== 1 - team);
  const until = Math.max(from, ...[...sent].map((role) => draft.get(role).arrival));
  keepApart([...others, ...trotting], { since: from, until, movable: (role) => sent.has(role) });
};
