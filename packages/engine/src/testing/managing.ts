import type { GameEvent, Setup, Side } from "../contract";
import { batSide, playerOf } from "../people";
import { playGame } from "./run";

/**
 * What the managers of the 2026 regular season did, for each team in a game unless a share or an
 * average. Counted from Retrosheet's play-by-play, release of December 13, 2026. The information
 * used here was obtained free of charge from and is copyrighted by Retrosheet, www.retrosheet.org.
 *
 * `low` and `high` are what counts as managing like the majors.
 */
export const MAJORS_MANAGING = {
  pinchHitters: { majors: 0.935, low: 0.6, high: 1.1 },
  pinchRunners: { majors: 0.197, low: 0.1, high: 0.28 },
  stealsOfSecond: { majors: 0.77, low: 0.6, high: 0.95 },
  stealsOfThird: { majors: 0.099, low: 0.04, high: 0.16 },
  relievers: { majors: 3.29, low: 2.8, high: 3.7 },
  /** Of the pitchers who start, on average. */
  starterPitches: { majors: 83.2, low: 78, high: 92 },
  starterOuts: { majors: 15.2, low: 14.5, high: 18 },
} as const;

export type Managing = keyof typeof MAJORS_MANAGING;

/** Counts what managers did, by the moment they did it in. */
export class ManagingTally {
  teams = 0;
  readonly counts: Record<string, number> = {};
  private readonly sums = { starterPitches: 0, starterOuts: 0 };

  private add(...names: string[]): void {
    for (const name of names) this.counts[name] = (this.counts[name] ?? 0) + 1;
  }

  play(setup: Setup): void {
    const { closed, book } = playGame(setup);
    this.teams += 2;
    book.teams.forEach((team, side) => {
      const { pitches, outs } = team.pitchers[setup.teams[side]!.startingPitcher]!;
      this.sums.starterPitches += pitches;
      this.sums.starterOuts += outs;
    });
    this.see(
      closed.flatMap((half) => half.events),
      setup,
    );
  }

  see(events: readonly GameEvent[], setup: Setup): void {
    let [inning, outs, started] = [1, 0, false];
    let batting: Side = 0;
    let bases: (string | null)[] = [null, null, null];
    let score: readonly [number, number] = [0, 0];
    const mound = setup.teams.map((team) => team.startingPitcher);
    for (const e of events) {
      const ahead = (side: Side) => score[side] - score[side === 0 ? 1 : 0];
      const when = `inning ${Math.min(inning, 10)}`;
      if (e.type === "halfStart") {
        ({ inning, batting } = e);
        [outs, started] = [0, false];
        bases = [null, e.runnerOnSecond, null];
      } else if (e.type === "playOver") {
        started = true;
        if (e.steal) {
          const from = e.steal.to === 2 ? "second" : "third";
          const margin = Math.max(-5, Math.min(5, ahead(batting)));
          this.add(`steal of ${from}`, `steal of ${from}, ${outs} out`, `steal, ${when}`);
          this.add(`steal, lead ${margin}`);
          if (e.steal.safe) this.add(`safe at ${from}`, `safe at ${from}, ${outs} out`);
        }
        if (e.ruling.batter) this.add("batters");
        ({ outs, score } = e.after);
        bases = e.after.bases.map((runner) => runner?.id ?? null);
      } else if (e.type === "changed") {
        const { as, side } = e;
        const margin = Math.max(-5, Math.min(5, ahead(side)));
        this.add(as, `${as}, ${when}`, `${as}, lead ${margin}`, `${as}, ${outs} out`);
        if (as === "bat") {
          const [on, off] = [e.in, e.out].map((id) => {
            const arm = playerOf(setup, side === 0 ? 1 : 0, mound[side === 0 ? 1 : 0]!);
            return batSide(playerOf(setup, side, id), arm) === arm.throws ? "same" : "opposite";
          });
          this.add(`bat, ${off} to ${on}`);
          this.add(
            bases[1] || bases[2] ? "bat, scoring position" : bases[0] ? "bat, first" : "bat, empty",
          );
          if (mound[side === 0 ? 1 : 0] === setup.teams[side === 0 ? 1 : 0].startingPitcher)
            this.add("bat, against the starter");
        }
        if (as === "pitch") {
          const first = e.out === setup.teams[side].startingPitcher;
          this.add(first ? "starter out" : "reliever out");
          if (started)
            this.add(first ? "starter out, in the inning" : "reliever out, in the inning");
          mound[side] = e.in;
          const ahead3 = ahead(side);
          if (inning === setup.rules.innings && !started && ahead3 >= 1 && ahead3 <= 3) {
            const { players, bullpen } = setup.teams[side];
            const stuff = (id: string) => {
              const { velocity, control, movement } = players[id]!.ratings;
              return velocity + control + movement;
            };
            this.add("save spots");
            if (bullpen.every((id) => stuff(id) <= stuff(e.in))) this.add("saves by the closer");
          }
        }
        bases = bases.map((id) => (id === e.out ? e.in : id));
      }
    }
  }

  rates(): Record<Managing, number> {
    const per = (name: string) => (this.counts[name] ?? 0) / this.teams;
    return {
      pinchHitters: per("bat"),
      pinchRunners: per("run"),
      stealsOfSecond: per("steal of second"),
      stealsOfThird: per("steal of third"),
      relievers: per("pitch"),
      starterPitches: this.sums.starterPitches / this.teams,
      starterOuts: this.sums.starterOuts / this.teams,
    };
  }
}
