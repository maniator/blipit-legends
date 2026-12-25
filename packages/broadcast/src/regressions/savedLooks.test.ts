/** Saving looks must not change how anybody looked, and nothing may change them afterwards. */
import { generateLeagueTeams, type PlayerLook, playerLooks } from "@blipit/league";
import { Casting } from "@blipit/scene3d/renderer/characters/casting";
import { createIdentity } from "@blipit/scene3d/renderer/characters/identity";
import {
  customTeamToBenchRoster,
  customTeamToLineupOrder,
  customTeamToPitcherRoster,
  customTeamToPlayerOverrides,
} from "@feat/customTeams/adapters/customTeamAdapter";
import type { State } from "@feat/gameplay/context/index";
import { buildResolvedMods } from "@feat/gameplay/context/resolvePlayerMods";
import { describe, expect, it } from "vitest";

import type { TeamWithRoster } from "@storage/types";
import { makeState } from "@test/testHelpers";

import { personId, rostersOf } from "../renderer/scene/rosters";
import { buildPlayScript } from "../timeline/buildScript";
import { physiqueOf, type SavedPlayerLooks } from "../timeline/physique";

const [first, second] = generateLeagueTeams({
  count: 4,
  theme: "classic",
  parity: "mixed",
  masterSeed: "looks",
  autogenSubSeed: "1",
  rosterMinimums: { lineup: 9, bench: 4, startingPitchers: 5, reliefPitchers: 5 },
  idFactory: { teamId: () => "ct_new" },
}).map((team, i) => ({ ...team, id: `ct_${i}` })) as unknown as TeamWithRoster[];

const stateOf = (teams: readonly [TeamWithRoster, TeamWithRoster]): State => {
  const both = <T>(read: (team: TeamWithRoster) => T): [T, T] => [read(teams[0]), read(teams[1])];
  const overrides = both(customTeamToPlayerOverrides);
  return makeState({
    teams: both(({ id }) => id),
    lineupOrder: both(customTeamToLineupOrder),
    rosterBench: both(customTeamToBenchRoster),
    rosterPitchers: both(customTeamToPitcherRoster),
    playerOverrides: overrides,
    resolvedMods: [buildResolvedMods(overrides[0]), buildResolvedMods(overrides[1])],
  });
};
const playersOf = ({ roster: { lineup, bench = [], pitchers } }: TeamWithRoster) => [
  ...lineup,
  ...bench,
  ...pitchers,
];
const looksFor = (
  { id, roster: { lineup, bench = [], pitchers } }: TeamWithRoster,
  options?: { seenBefore: boolean },
) => Object.fromEntries(playerLooks(id, { hitters: [...lineup, ...bench], pitchers }, options));

/** What 3D shows of everyone on one side, by player id. */
const shown = (state: State, team: 0 | 1, ids: readonly string[], saved?: SavedPlayerLooks) => {
  const casting = new Casting(rostersOf(state, saved));
  return ids.map((playerId) => {
    const spec = {
      id: personId(state, team, playerId),
      kind: "player" as const,
      physique: physiqueOf(state, { team, playerId, role: "batter" }, saved),
    };
    return createIdentity(spec, casting.lookOf(spec));
  });
};

const idsOf = (team: TeamWithRoster) => playersOf(team).map(({ id }) => id);

describe("saved looks in 3D", () => {
  it("are the ones that players had before looks were saved", () => {
    // Beyond 20 players, faces had to be shared, and depended on who pitched.
    const pitchers = first.roster.pitchers.slice(0, 7);
    const team = { ...first, roster: { ...first.roster, pitchers } };
    const state = stateOf([team, second]);
    const before = shown(state, 0, idsOf(team));
    const after = shown(state, 0, idsOf(team), {
      [team.id]: looksFor(team, { seenBefore: true }),
    });
    expect(after).toHaveLength(20);
    after.forEach(({ scale, shapes, beard, ...look }, i) => {
      const { scale: height, shapes: build, beard: grown, ...rest } = before[i];
      expect(look).toEqual(rest);
      expect(scale).toBeCloseTo(height, 3);
      for (const shape of Object.keys(build)) expect(shapes[shape]).toBeCloseTo(build[shape], 1);
      beard.forEach((amount, kind) => expect(amount).toBeCloseTo(grown[kind], 1));
    });
  });

  it("stay the same for a player who changed teams, position and ratings", () => {
    const looks = looksFor(first);
    const [traded] = first.roster.lineup;
    const [before] = shown(stateOf([first, second]), 0, [traded.id], { [first.id]: looks });
    const { batting } = traded;
    const changed = { ...traded, position: "1B", batting: { ...batting!, power: 99, speed: 1 } };
    const lineup = [changed, ...second.roster.lineup.slice(1)] as typeof second.roster.lineup;
    const other = { ...second, roster: { ...second.roster, lineup } };
    const theirs: Record<string, PlayerLook> = {
      ...looksFor(second),
      [traded.id]: looks[traded.id],
    };
    const [after] = shown(stateOf([first, other]), 1, [traded.id], { [other.id]: theirs });
    expect(after).toEqual(before);
  });

  it("keep others on the team from getting the same face", () => {
    const looks = looksFor(first);
    const some = Object.fromEntries(Object.entries(looks).slice(0, 9));
    const hitters = [...first.roster.lineup, ...(first.roster.bench ?? [])].map(({ id }) => id);
    const faces = shown(stateOf([first, second]), 0, hitters, { [first.id]: some });
    expect(new Set(faces.map(({ face }) => face)).size).toBe(hitters.length);
  });

  it("decide the bodies in a play", () => {
    const state = stateOf([first, second]);
    const looks = looksFor(second);
    const [pitcher] = second.roster.pitchers;
    const saved = {
      [second.id]: { ...looks, [pitcher.id]: { ...looks[pitcher.id], height: 201 } },
    };
    const event = {
      kind: "session" as const,
      seq: 0,
      before: state,
      after: state,
      inning: 1,
      battingTeam: 0 as const,
    };
    const script = buildPlayScript(event, { stage: null, pacing: "realistic", saved });
    const onMound = script.actors.find(({ role }) => role === "P")!;
    expect(onMound.playerId).toBe(pitcher.id);
    expect(onMound.physique.height).toBeCloseTo(201 / 183);
  });
});
