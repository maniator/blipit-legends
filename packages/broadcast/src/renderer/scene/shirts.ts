import {
  shirtNumbers,
  type StaffMember,
  type StaffRole,
  surnameOf,
  teamStaff,
} from "@blipit/league";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import type { State } from "@feat/gameplay/context/index";

import { seatIn } from "../../timeline/bench";
import type { PlayScript } from "../../timeline/playScript";
import { squadOf } from "./rosters";

interface Shirt {
  jerseyName: string;
  jerseyNumber: string;
}

/** Numbers saved with players, by team id and then by player id. */
export type SavedNumbers = Readonly<Record<string, Readonly<Record<string, number>> | undefined>>;

/**
 * Who sits in the dugout places that no player fills, by seat: the manager and a coach at the rail,
 * the others on the bench. The last place is the one most often free, so the manager has it.
 */
const DUGOUT: Readonly<Record<number, StaffRole>> = {
  4: "pitching_coach",
  5: "bench_coach",
  6: "hitting_coach",
  7: "manager",
};

const staffRole = (role: ActorTrack["role"]): StaffRole | undefined => {
  if (role === "coach_first") return "first_base_coach";
  if (role === "coach_third") return "third_base_coach";
  const seat = seatIn(role);
  return seat === null ? undefined : DUGOUT[seat];
};

interface Club {
  id: string;
  numbers: Map<string, number>;
  staff: Record<StaffRole, StaffMember>;
}

/** Names and numbers for everybody's back. */
export class Shirts {
  private readonly clubs = new Map<string, Club>();

  constructor(private readonly saved: SavedNumbers = {}) {}

  private wearer(team: string, id: string) {
    return { id, jerseyNumber: this.saved[team]?.[id] };
  }

  private clubOf(state: State, team: 0 | 1): Club {
    const id = state.teams[team];
    let club = this.clubs.get(id);
    if (!club) {
      const numbers = shirtNumbers(
        id,
        squadOf(state, team).map((player) => this.wearer(id, player)),
      );
      const names = Object.values(state.playerOverrides?.[team] ?? {}).flatMap(
        ({ nickname }) => nickname ?? [],
      );
      club = { id, numbers, staff: teamStaff(id, { names, numbers: numbers.values() }) };
      this.clubs.set(id, club);
    }
    return club;
  }

  /** Someone the lineups don't mention, such as a runner in an old save, gets a free number. */
  private numberOf({ id, numbers, staff }: Club, person: string): number {
    const known = numbers.get(person);
    if (known !== undefined) return known;
    const others = [
      ...[...numbers].map(([player, jerseyNumber]) => ({ id: player, jerseyNumber })),
      ...Object.entries(staff).map(([role, { number }]) => ({ id: role, jerseyNumber: number })),
    ];
    const number = shirtNumbers(id, [...others, this.wearer(id, person)]).get(person)!;
    numbers.set(person, number);
    return number;
  }

  fanShirts(state: State, team: 0 | 1) {
    const { numbers } = this.clubOf(state, team);
    return Array.from(numbers, ([id, number]) => ({
      name: surnameOf(state.playerOverrides?.[team]?.[id]?.nickname ?? "").toUpperCase(),
      number,
    }));
  }

  wornBy({ team, playerId, role }: ActorTrack, { event }: PlayScript): Shirt {
    // Umpires have nothing on their backs.
    if (team === null) return { jerseyName: "", jerseyNumber: "" };
    const club = this.clubOf(event.before, team);
    const post = playerId ? undefined : staffRole(role);
    const nameIn = (state: State) =>
      playerId ? state.playerOverrides?.[team]?.[playerId]?.nickname : undefined;
    const { name, number } = post
      ? club.staff[post]
      : {
          name: nameIn(event.before) ?? nameIn(event.after) ?? "",
          number: this.numberOf(club, playerId ?? role),
        };
    return { jerseyName: surnameOf(name).toUpperCase(), jerseyNumber: String(number) };
  }
}
