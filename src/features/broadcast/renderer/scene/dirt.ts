import type { Dirt } from "@blipit/scene3d/renderer/types";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";

import { personId } from "./rosters";

type Motion = ActorTrack["segments"][number]["motion"];
/**
 * What gets a uniform dirty, and where: `worn` is for knees and hems, `hip` for one side and the
 * seat, `chest` for the front. Nothing else does, so whoever only stood around stays clean.
 */
const MARKS: Partial<Record<Motion, Partial<Dirt>>> = {
  slide_feet: { hip: 0.75, worn: 0.08 },
  slide_head: { hip: 0.1, chest: 0.75, worn: 0.08 },
  field_dive: { hip: 0.15, chest: 0.6, worn: 0.08 },
  field_layout: { hip: 0.05, chest: 0.7, worn: 0.08 },
  field_ground: { worn: 0.05 },
  field_backhand: { worn: 0.05 },
  field_tag: { worn: 0.05 },
  // A knee on the ground at every pitch: about 140 of them in a game.
  catcher_receive: { worn: 0.0035 },
  // The back knee drags over the mound.
  pitch_windup: { worn: 0.0016 },
  pitch_stretch: { worn: 0.0016 },
};
const CLEAN: Dirt = { worn: 0, hip: 0, chest: 0 };
/** Seconds into a movement when the ground starts to mark a uniform, and when it is done. */
const GRAZED = 0.3;
const LANDED = 0.8;
const nameOf = (script: PlayScript, { team, playerId }: ActorTrack): string | null =>
  team === null || !playerId ? null : personId(script.event.before, team, playerId);

/** Innings gone by when a play starts. */
const inningsAt = ({ event: { before } }: PlayScript): number =>
  before.inning - 1 + (before.atBat ? 0.5 : 0);

interface Mark extends Dirt {
  at: number;
}

/** Remembers what happened to everyone's uniform, and says how dirty it is by now. */
export class Laundry {
  /** Everyone's marks, by play. */
  private readonly players = new Map<string, Map<number, Mark[]>>();
  private game: string | undefined;
  private seen = -1;
  private innings = 0;

  /** Notes what a play does to the uniforms in it. Seeing it again adds nothing. */
  watch(script: PlayScript): void {
    const { seq, before } = script.event;
    const innings = inningsAt(script);
    const another = before.gameInstanceId !== this.game;
    if (another || seq > this.seen) {
      // Another game was loaded, or an earlier moment of this one.
      if (another || innings < this.innings) this.players.clear();
      this.game = before.gameInstanceId;
      this.seen = seq;
      this.innings = innings;
    }
    for (const track of script.actors) {
      const name = nameOf(script, track);
      if (!name) continue;
      const marks = track.segments.flatMap(({ motion, t0 }): Mark[] =>
        MARKS[motion] ? [{ ...CLEAN, ...MARKS[motion], at: t0 }] : [],
      );
      const plays = this.players.get(name) ?? new Map<number, Mark[]>();
      this.players.set(name, plays);
      if (marks.length) plays.set(seq, marks);
      else plays.delete(seq);
    }
  }

  /** A replay shows people as clean as they were. */
  dirtOf(script: PlayScript, track: ActorTrack, time: number): Dirt {
    const name = nameOf(script, track);
    const plays = name && !track.role.startsWith("coach_") && this.players.get(name);
    if (!plays) return CLEAN;
    const { seq } = script.event;
    const sum = { ...CLEAN };
    for (const [when, marks] of plays) {
      if (when > seq) continue;
      for (const mark of marks) {
        const down = when < seq ? 1 : (time - mark.at - GRAZED) / (LANDED - GRAZED);
        const done = Math.min(1, Math.max(0, down));
        for (const part of ["worn", "hip", "chest"] as const) sum[part] += mark[part] * done;
      }
    }
    return {
      worn: Math.min(1, sum.worn),
      hip: Math.min(1, sum.hip),
      chest: Math.min(1, sum.chest),
    };
  }
}
