import { drawBody, type PlayerLook } from "@blipit/league";
import { type Physique, REFERENCE_HEIGHT, shapeOf } from "@blipit/scene3d/motion/physique";
import { cosmeticFor } from "@blipit/scene3d/timeline/cosmetic";
import type { State } from "@feat/gameplay/context/index";
import { generateRoster } from "@shared/utils/roster";

/** The largest rating adjustment a player can have. */
const FULL = 20;

/** The position on the team sheet, which moving someone around mid-game does not change. */
const listedAt = (state: State, team: 0 | 1, id: string): string => {
  if (state.rosterPitchers?.[team]?.includes(id)) return "P";
  const position =
    state.playerOverrides?.[team]?.[id]?.position ??
    generateRoster(state.teams[team]).batters.find((p) => p.id === id)?.position ??
    "";
  return position;
};

/** A repeatable value from −1 to 1 that is usually near 0. */
const own = (id: string, name: string): number => {
  const vary = cosmeticFor(`${name}:${id}`);
  return vary.next() + vary.next() - 1;
};

/** Umpires and coaches: ordinary heights, and a few more years around the middle. */
const official = (id: string): Physique => ({
  height: (182 + 9 * own(id, "height")) / REFERENCE_HEIGHT,
  heavy: 0.6 + 0.2 * own(id, "bulk"),
  lean: 0,
  power: 0,
});

/** Saved with the players of both teams, by team id and then by player id. */
export type SavedPlayerLooks = Readonly<
  Record<string, Readonly<Record<string, PlayerLook>> | undefined>
>;

/** How tall and how solidly built someone is: as saved, or else drawn from their id. */
export const physiqueOf = (
  state: State,
  { team, playerId: known, role }: { team: 0 | 1 | null; playerId: string | null; role: string },
  saved: SavedPlayerLooks = {},
): Physique => {
  if (team === null) return official(known ?? role);
  if (role.startsWith("coach_")) return official(`${state.teams[team]}:${known ?? role}`);
  // Someone without a name on the bench still has a body of their own.
  const playerId = known ?? `${state.teams[team]}:${role}`;
  const look = saved[state.teams[team]]?.[playerId];
  if (look) return shapeOf(look);
  const mods = state.resolvedMods?.[team]?.[playerId];
  const { powerMod = 0, speedMod = 0, velocityMod = 0, staminaMod = 0 } = mods ?? {};
  return shapeOf(
    drawBody(playerId, {
      position: listedAt(state, team, playerId),
      power: powerMod / FULL,
      speed: speedMod / FULL,
      velocity: velocityMod / FULL,
      stamina: staminaMod / FULL,
    }),
  );
};
