import type { CreateCustomTeamInput, TeamPlayer } from "@storage/types";

import type { DemoPlayerDef, DemoTeamDef } from "./demoTeamTypes";

const demoPlayer = (def: DemoTeamDef, player: DemoPlayerDef, id: string): TeamPlayer => {
  const { name, position, handedness } = player;
  const { fielding, jerseyNumber, look, throwingHand } = def.looks[name];
  const base = { id, name, position, handedness, jerseyNumber, look };
  return player.role === "pitcher"
    ? {
        ...base,
        role: "pitcher",
        pitching: { ...player.pitching!, fielding },
        pitchingRole: player.pitchingRole,
      }
    : { ...base, role: "batter", batting: { ...player.batting!, fielding }, throwingHand };
};

/**
 * A demo team's players as they are saved. Everything about them is written down, ids included, so
 * that they are the same on every device, and two tabs adding the same team write the same players.
 */
export const demoRoster = (def: DemoTeamDef) => {
  const map = (players: DemoPlayerDef[], section: string) =>
    players.map((player, i) => demoPlayer(def, player, `${def.demoId}_${section}${i}`));
  return {
    lineup: map(def.lineup, "lineup"),
    bench: map(def.bench, "bench"),
    pitchers: map(def.pitchers, "pitcher"),
  };
};

/** A demo team as it is saved. */
export const demoTeamInput = (def: DemoTeamDef) => {
  const { name, city, abbreviation, colors, logo, jersey } = def;
  return {
    name,
    city,
    abbreviation,
    colors,
    logo,
    jersey,
    roster: demoRoster(def),
  } satisfies CreateCustomTeamInput;
};
