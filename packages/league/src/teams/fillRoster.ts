import type { SanitizePlayerOptions } from "./checkRoster";
import {
  type CustomTeamDraft,
  generateDefaultCustomTeamDraft,
  type GeneratedPlayer,
} from "./generateDefaultTeam";
import { countMissing, type MissingPlayers, missingPlayers } from "./missingPlayers";
import type { TeamPlayer, TeamRoster } from "./types";

interface Named {
  name: string;
}
interface NamedTeam {
  lineup: readonly Named[];
  bench?: readonly Named[];
  pitchers: readonly Named[];
}

const nameOf = ({ name }: Named): string => name.trim().toLowerCase();

/**
 * Takes the players that a team is missing from a generated one. Nobody gets a name that somebody
 * on the team has already, so there can be fewer than were asked for.
 */
export function newcomersFrom(
  { roster }: Pick<CustomTeamDraft, "roster">,
  { lineup, bench = [], pitchers }: NamedTeam,
  missing: MissingPlayers,
): CustomTeamDraft["roster"] {
  const names = new Set([...lineup, ...bench, ...pitchers].map(nameOf));
  const free = (players: readonly GeneratedPlayer[]) =>
    players.filter((player) => !names.has(nameOf(player)));
  const take = (
    from: GeneratedPlayer[],
    fits: (player: GeneratedPlayer) => boolean,
  ): GeneratedPlayer | undefined => {
    const at = Math.max(0, from.findIndex(fits));
    return from.splice(at, 1)[0];
  };
  const starters = free(roster.lineup);
  const substitutes = free(roster.bench);
  const staff = free(roster.pitchers);
  const hitterFor = (position: string, from: GeneratedPlayer[], others: GeneratedPlayer[]) => {
    const player = take(from.length > 0 ? from : others, (one) => one.position === position);
    return player ? [{ ...player, position }] : [];
  };
  return {
    lineup: missing.lineup.flatMap((position) => hitterFor(position, starters, substitutes)),
    bench: missing.bench.flatMap((position) => hitterFor(position, substitutes, starters)),
    pitchers: missing.pitchers.flatMap((role) => {
      const player = take(staff, ({ position }) => position === role);
      if (!player) return [];
      const asWanted = player.position === role ? {} : { position: role, pitchingRole: role };
      return [{ ...player, ...asWanted }];
    }),
  };
}

const toTeamPlayer = (player: GeneratedPlayer): TeamPlayer => {
  const { id, name, position = "DH", handedness = "R", batting, pitching, pitchingRole } = player;
  const person = { id, name, position, handedness };
  return player.role === "pitcher"
    ? { ...person, role: "pitcher", pitching: pitching!, pitchingRole }
    : { ...person, role: "batter", batting };
};

/** Two teams in a row could share a few names, never this many. */
const MOST_DRAFTS = 20;

export interface FillRosterOptions extends Pick<SanitizePlayerOptions, "newPlayerId"> {
  /** The same seed and the same team always give the same newcomers, but for their ids. */
  seed: number;
}

/**
 * Fills a team to 26 with generated players. Everybody who is there stays, in the same place and
 * with the same id and ratings, and the newcomers come after them.
 */
export function fillRoster(
  roster: TeamRoster,
  { seed, newPlayerId }: FillRosterOptions,
): TeamRoster {
  let { lineup, bench = [], pitchers } = roster;
  for (let i = 0; i < MOST_DRAFTS; i++) {
    const team = { lineup, bench, pitchers };
    const missing = missingPlayers(team);
    if (countMissing(missing) === 0) break;
    const added = newcomersFrom(generateDefaultCustomTeamDraft(seed + i), team, missing);
    const join = (players: GeneratedPlayer[]) =>
      players.map((player) => ({ ...toTeamPlayer(player), id: newPlayerId() }));
    lineup = [...lineup, ...join(added.lineup)];
    bench = [...bench, ...join(added.bench)];
    pitchers = [...pitchers, ...join(added.pitchers)];
  }
  return { ...roster, lineup, bench, pitchers };
}
