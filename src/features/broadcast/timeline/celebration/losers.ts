import type { GroundPoint } from "@feat/broadcast/field/geometry";
import { distance, dugoutSpot } from "@feat/broadcast/field/geometry";

import { FOREVER } from "../actorDraft";
import type { Cosmetic } from "../cosmetic";
import type { ScriptDraft } from "../scriptDraft";
import { goIn } from "./teammates";

/** Seconds people stand there before they turn for the dugout: the pitcher longest of all. */
const STARE = { pitcher: [4.2, 5.4], batter: [2.8, 3.8], others: [0.6, 2.4] } as const;

/** The side that lost: hands on hips, heads down, then the long walk in. */
export const sulk = (
  draft: ScriptDraft,
  {
    team,
    from,
    vary,
    party,
  }: {
    team: 0 | 1;
    from: number;
    vary: Cosmetic;
    /** Where the winners are. */ party?: GroundPoint;
  },
): void => {
  for (const actor of draft.actors.values()) {
    const { role, visible, team: his } = actor.track;
    // Whoever is already on the way in keeps going.
    if (his !== team || visible[1] < FOREVER || /^(bench|exit|mate|coach)_/.test(role)) continue;
    const range = role === "P" ? STARE.pitcher : role === "batter" ? STARE.batter : STARE.others;
    const t0 = Math.max(from + vary.range(0, 0.5), Math.min(actor.arrival, from + 1.5));
    const leaves = t0 + vary.range(range[0], range[1]);
    if (leaves - t0 > 1.2 && role !== "on_deck") actor.play("dejected", t0);
    const metres = distance(actor.where(leaves).at, dugoutSpot(team));
    goIn(actor, leaves, metres > 45 ? 2.1 : 1.5, party && { at: party, radius: 7 });
  }
};
