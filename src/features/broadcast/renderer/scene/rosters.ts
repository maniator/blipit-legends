import type { TeamRoster } from "@blipit/scene3d/renderer/types";
import { defenseOf } from "@feat/broadcast/timeline/cast";
import type { SavedPlayerLooks } from "@feat/broadcast/timeline/physique";
import type { State } from "@feat/gameplay/context/index";

/** Names a person the same way in every game their team plays. */
export const personId = (state: State, team: 0 | 1, player: string): string =>
  `${state.teams[team]}:${player}`;

/** Batters who come up soon enough to be wanted in the first picture. */
const SOON = 3;

/** Everyone on a team in this game, those who have left it included. */
export const squadOf = (state: State, team: 0 | 1): string[] => [
  ...new Set(
    [
      ...(state.lineupOrder?.[team] ?? []),
      ...(state.rosterPitchers?.[team] ?? []),
      ...(state.rosterBench?.[team] ?? []),
      ...(state.substitutedOut?.[team] ?? []),
    ].filter(Boolean),
  ),
];

/** Everyone who may appear for either side, and who of them is out there now. */
export const rostersOf = (state: State, saved: SavedPlayerLooks = {}): [TeamRoster, TeamRoster] => {
  const rosterOf = (team: 0 | 1): TeamRoster => {
    const lineup = state.lineupOrder?.[team] ?? [];
    const next = state.batterIndex?.[team] ?? 0;
    const playing =
      state.atBat === team
        ? [
            ...Array.from({ length: SOON }, (_, i) => lineup[(next + i) % lineup.length]),
            ...(state.baseRunnerIds ?? []),
          ]
        : Object.values(defenseOf(state, team));
    const ids = (players: readonly (string | null | undefined)[]) =>
      [...new Set(players)].flatMap((id) => (id ? [personId(state, team, id)] : []));
    const pitchers = state.rosterPitchers?.[team] ?? [];
    const pitching = pitchers[state.activePitcherIdx?.[team] ?? 0];
    const everyone = [...new Set([...squadOf(state, team), ...playing])];
    const looks = saved[state.teams[team]] ?? {};
    return {
      everyone: ids(everyone),
      bullpen: ids(pitchers.filter((id) => id !== pitching)),
      playing: ids(playing),
      looks: Object.fromEntries(
        everyone.flatMap((id) => (id && looks[id] ? [[personId(state, team, id), looks[id]]] : [])),
      ),
    };
  };
  return [rosterOf(0), rosterOf(1)];
};
