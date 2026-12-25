import type { TeamPlayer, TeamWithRoster } from "@storage/types";

import { demoTeamInput } from "../generation/demoRoster";
import { DEMO_TEAMS } from "../generation/demoTeams";
import type { DemoPlayerDef, DemoTeamDef } from "../generation/demoTeamTypes";
import type { makeCustomTeamStore } from "./customTeamStore";
import { CustomTeamLockedError } from "./errors";

type Store = Pick<ReturnType<typeof makeCustomTeamStore>, "getCustomTeam" | "updateCustomTeam">;

/** The demo teams of up to version 1.4 had 17 players, listed as they still are today. */
const FIRST_PITCHERS = 4;
/** Who played elsewhere then. */
const FIRST_POSITIONS: Readonly<Record<string, string>> = {
  "Mike Garcia": "3B",
  "Chris Baker": "LF",
  "Justin Lee": "LF",
};

const ratingsOf = ({ batting, pitching }: Pick<TeamPlayer, "batting" | "pitching">) =>
  batting
    ? [batting.contact, batting.power, batting.speed, batting.stamina]
    : [pitching?.velocity, pitching?.control, pitching?.movement, pitching?.stamina];

/** What the player can change about somebody and earlier versions wrote down. */
const factsOf = (player: Omit<DemoPlayerDef, "role"> & { role: string }) => {
  const { name, position, handedness, role, pitchingRole, throwingHand } = player as TeamPlayer & {
    throwingHand?: string;
  };
  const ratings = ratingsOf(
    role === "pitcher" ? { pitching: player.pitching } : { batting: player.batting },
  );
  const fielding = (player.batting ?? player.pitching)?.fielding;
  return [name, position, handedness, role, pitchingRole, throwingHand, fielding, ...ratings];
};

const firstRoster = ({ lineup, bench, pitchers }: DemoTeamDef) =>
  [lineup, bench, pitchers.slice(0, FIRST_PITCHERS)].map((section) =>
    section.map((player) => ({
      ...player,
      position: FIRST_POSITIONS[player.name] ?? player.position,
    })),
  );

/**
 * Whether a team is still just as an earlier version added it. Every change a player makes is saved
 * with a new `updatedAt`, so one that was changed and changed back counts as changed.
 */
const isUntouched = (team: TeamWithRoster, def: DemoTeamDef): boolean => {
  const { lineup, bench = [], pitchers } = team.roster;
  const facts = (sections: Parameters<typeof factsOf>[0][][]) =>
    JSON.stringify(sections.map((section) => section.map(factsOf)));
  return (
    team.createdAt === team.updatedAt &&
    team.metadata?.archived !== true &&
    team.name === def.name &&
    team.city === def.city &&
    team.abbreviation === def.abbreviation &&
    !team.colors &&
    !team.logo &&
    !team.jersey &&
    facts([lineup, bench, pitchers]) === facts(firstRoster(def))
  );
};

/** The players of today with the ids of those who are saved, which career stats go by. */
const withSavedIds = (now: readonly TeamPlayer[], saved: readonly TeamPlayer[] = []) =>
  now.map((player, i) => ({ ...player, id: saved[i]?.id ?? player.id }));

/**
 * Brings a demo team that an earlier version added, and that nobody changed since, up to what new
 * players get today: the same 26, who look the same on every device.
 *
 * @returns Whether it did.
 * @throws CustomTeamLockedError while the team plays in a league.
 */
export async function updateDemoTeam(store: Store, id: string): Promise<boolean> {
  const def = DEMO_TEAMS.find(({ demoId }) => demoId === id);
  const team = def && (await store.getCustomTeam(id));
  if (!team || !isUntouched(team, def)) return false;
  const { colors, logo, jersey, roster } = demoTeamInput(def);
  await store.updateCustomTeam(id, {
    ...{ colors, logo, jersey },
    roster: {
      lineup: withSavedIds(roster.lineup, team.roster.lineup),
      bench: withSavedIds(roster.bench, team.roster.bench),
      pitchers: withSavedIds(roster.pitchers, team.roster.pitchers),
    },
  });
  return true;
}

/** Kept once no demo team on this device is waiting for the players of today. */
const DEMO_ROSTERS_KEY = "ballgame:demoRosters";
const NEWEST = "26";

const isDone = (): boolean => {
  try {
    return localStorage.getItem(DEMO_ROSTERS_KEY) === NEWEST;
  } catch {
    return false;
  }
};

/**
 * Does the above for all demo teams. One that plays in a league stays as it is, and gets its turn
 * the first time the app opens after that season.
 *
 * @returns Whether any team changed.
 */
export async function updateDemoTeams(store: Store): Promise<boolean> {
  if (isDone()) return false;
  let hasChanged = false;
  let isWaiting = false;
  for (const { demoId } of DEMO_TEAMS) {
    try {
      hasChanged = (await updateDemoTeam(store, demoId)) || hasChanged;
    } catch (err) {
      if (!(err instanceof CustomTeamLockedError)) throw err;
      isWaiting = true;
    }
  }
  try {
    if (!isWaiting) localStorage.setItem(DEMO_ROSTERS_KEY, NEWEST);
  } catch {
    // Storage is blocked. A team that is up to date is told from its players next time.
  }
  return hasChanged;
}
