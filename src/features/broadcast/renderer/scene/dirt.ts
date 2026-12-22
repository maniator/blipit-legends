import type { Dirt } from "@feat/broadcast/renderer/types";
import { defenseOf } from "@feat/broadcast/timeline/cast";
import { cosmeticFor } from "@feat/broadcast/timeline/cosmetic";
import type { ActorTrack, PlayScript } from "@feat/broadcast/timeline/types";

import { personId } from "./rosters";

/** Slides and dives: how much clay each leaves, and whether on the hip or on the chest. */
const FALLS: Partial<
  Record<ActorTrack["segments"][number]["motion"], { hip: number; chest: number }>
> = {
  slide_feet: { hip: 0.75, chest: 0 },
  slide_head: { hip: 0.1, chest: 0.75 },
  field_dive: { hip: 0.15, chest: 0.6 },
};
const CLEAN: Dirt = { worn: 0, hip: 0, chest: 0 };
/** Seconds into a slide or dive when the ground starts to mark a uniform, and when it is done. */
const GRAZED = 0.3;
const LANDED = 0.8;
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

/** Innings gone by when a play starts. */
const inningsAt = ({ event: { before } }: PlayScript): number =>
  Math.min(REGULATION, before.inning - 1 + (before.atBat ? 0.5 : 0));

interface Player {
  /** Some people keep a uniform cleaner than others. */
  careless: number;
  /** From which inning on they have had each job, in order. */
  jobs: { from: number; wear: number }[];
  /** Clay from slides and dives, by play. */
  falls: Map<number, { at: number; hip: number; chest: number }>;
}

/** Remembers who has been on the ground, and says how dirty everyone's uniform is by now. */
export class Laundry {
  private readonly players = new Map<string, Player>();
  private seen = -1;
  private innings = 0;

  private forget(): void {
    this.players.clear();
    this.seen = -1;
  }

  private player(name: string): Player {
    let player = this.players.get(name);
    if (!player) {
      const careless = 0.6 + 0.8 * cosmeticFor(`dirt:${name}`).next();
      this.players.set(name, (player = { careless, jobs: [], falls: new Map() }));
    }
    return player;
  }

  /** Notes who plays where, and the slides and dives of a play. Seeing it again adds nothing. */
  watch(script: PlayScript): void {
    const { seq, kind } = script.event;
    const innings = inningsAt(script);
    // Another game was loaded.
    if (kind === "session" || (seq > this.seen && innings < this.innings)) this.forget();
    if (seq > this.seen) this.noteJobs(script, innings);
    for (const track of script.actors) {
      const name = nameOf(script, track);
      if (!name) continue;
      const fall = track.segments.find(({ motion }) => FALLS[motion]);
      if (fall) this.player(name).falls.set(seq, { at: fall.t0, ...FALLS[fall.motion]! });
      else this.players.get(name)?.falls.delete(seq);
    }
  }

  private noteJobs(script: PlayScript, innings: number): void {
    const { before, seq } = script.event;
    // Whoever is out there at first sight is taken to have played from the start; anyone who
    // turns up later comes in clean.
    const from = this.seen < 0 ? 0 : innings;
    this.seen = seq;
    this.innings = innings;
    for (const team of [0, 1] as const) {
      const jobs = new Map<string, number>();
      for (const id of before.lineupOrder?.[team] ?? []) jobs.set(id, OTHERS);
      for (const [spot, id] of Object.entries(defenseOf(before, team)))
        if (id) jobs.set(id, WEAR[spot] ?? OTHERS);
      for (const [id, wear] of jobs) {
        const known = this.player(personId(before, team, id)).jobs;
        if (known.at(-1)?.wear !== wear) known.push({ from, wear });
      }
    }
  }

  /** A replay shows people as clean as they were. */
  dirtOf(script: PlayScript, track: ActorTrack, time: number): Dirt {
    const name = nameOf(script, track);
    const player = name && !track.role.startsWith("coach_") && this.players.get(name);
    if (!player) return CLEAN;
    const { seq } = script.event;
    const now = inningsAt(script);
    let worn = 0;
    player.jobs.forEach(({ from, wear }, i) => {
      const until = Math.min(now, player.jobs[i + 1]?.from ?? now);
      worn += wear * Math.max(0, until - from);
    });
    let [onHip, onChest] = [0, 0];
    for (const [when, { at, hip, chest }] of player.falls) {
      if (when > seq) continue;
      const down = when < seq ? 1 : (time - at - GRAZED) / (LANDED - GRAZED);
      const done = Math.min(1, Math.max(0, down));
      onHip += hip * done;
      onChest += chest * done;
    }
    return {
      worn: Math.min(1, (worn / REGULATION) * player.careless),
      hip: Math.min(1, onHip),
      chest: Math.min(1, onChest),
    };
  }
}
