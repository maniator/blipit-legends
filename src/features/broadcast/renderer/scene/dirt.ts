import { defenseOf } from "@feat/broadcast/timeline/cast";
import { cosmeticFor } from "@feat/broadcast/timeline/cosmetic";
import type { ActorTrack, PlayScript } from "@feat/broadcast/timeline/types";

import { personId } from "./rosters";

/** Slides and dives, and how much clay each leaves on a uniform. */
const FALLS: Partial<Record<ActorTrack["segments"][number]["motion"], number>> = {
  slide_feet: 0.4,
  slide_head: 0.5,
  field_dive: 0.45,
};
/** Seconds into a slide or dive until the uniform is marked. */
const LANDED = 0.5;
/** Clay from a whole game of standing, kneeling and running at each spot. */
const WEAR: Record<string, number> = {
  C: 0.5,
  P: 0.18,
  "1B": 0.34,
  "2B": 0.4,
  "3B": 0.4,
  SS: 0.42,
};
const OTHERS = 0.18;
const REGULATION = 9;

const nameOf = (script: PlayScript, { team, playerId }: ActorTrack): string | null =>
  team === null || !playerId ? null : personId(script.event.before, team, playerId);

/** Remembers who has been on the ground, and says how dirty everyone's uniform is by now. */
export class Laundry {
  private readonly wear = new Map<string, number>();
  private readonly falls = new Map<string, Map<number, { at: number; clay: number }>>();

  /** Notes the slides and dives of a play; showing it again adds nothing. */
  watch(script: PlayScript): void {
    const { before } = script.event;
    for (const team of [0, 1] as const)
      for (const [spot, id] of Object.entries(defenseOf(before, team))) {
        if (!id) continue;
        // Changing positions leaves the clay of the old one on.
        const name = personId(before, team, id);
        this.wear.set(name, Math.max(this.wear.get(name) ?? 0, WEAR[spot] ?? OTHERS));
      }
    for (const track of script.actors) {
      const name = nameOf(script, track);
      const fall = track.segments.find(({ motion }) => FALLS[motion]);
      if (!name || !fall) continue;
      const known = this.falls.get(name) ?? new Map();
      known.set(script.event.seq, { at: fall.t0 + LANDED, clay: FALLS[fall.motion]! });
      this.falls.set(name, known);
    }
  }

  /** 0 for fresh from the wash, 1 for filthy. A replay shows people as clean as they were. */
  dirtOf(script: PlayScript, track: ActorTrack, time: number): number {
    const name = nameOf(script, track);
    if (!name || track.role.startsWith("coach_")) return 0;
    const { before, seq } = script.event;
    const innings = Math.min(1, (before.inning - 1 + (before.atBat ? 0.5 : 0)) / REGULATION);
    const careless = 0.6 + 0.8 * cosmeticFor(`dirt:${name}`).next();
    let dirt = innings * (this.wear.get(name) ?? OTHERS) * careless;
    for (const [when, { at, clay }] of this.falls.get(name) ?? [])
      if (when < seq || (when === seq && time >= at)) dirt += clay;
    return Math.min(1, dirt);
  }
}
