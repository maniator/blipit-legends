import { gateSteps, PEN, penPoint, penSpotAt } from "@feat/broadcast/field/bullpen";
import { distance } from "@feat/broadcast/field/geometry";
import { distanceToWall } from "@feat/broadcast/renderer/ballpark/layout";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import { gateOpen } from "@feat/broadcast/timeline/bullpen";
import { sampleRoot, sampleSpareBall } from "@feat/broadcast/timeline/sampling";
import type { Stage } from "@feat/broadcast/timeline/stage";
import { stageAfter } from "@feat/broadcast/timeline/stage";
import type { ActorTrack, Pacing, PlayScript } from "@feat/broadcast/timeline/types";
import type { PlayEvent } from "@feat/gameplay/context/index";
import { beforeAll, describe, expect, it } from "vitest";

import { playUntil } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

/** Reported: nobody in the bullpen, and a new pitcher out of thin air on the outfield grass. */

const isChange = ({ kind }: PlayEvent): boolean => kind === "pitching_change";
const inPen = ({ role }: ActorTrack): boolean => role.startsWith("pen_");
const teamInPen = (script: PlayScript, team: 0 | 1): ActorTrack[] =>
  script.actors.filter((track) => inPen(track) && track.team === team);

/** The plays round each pitching change of a few games, seen from the stands. */
const filmChanges = async (
  pacing: Exclude<Pacing, "instant">,
  { fromStands = true, lead = 8, count = 5 } = {},
): Promise<PlayScript[][]> => {
  const reels: PlayScript[][] = [];
  for (const events of playUntil(4100, { wanted: isChange, count })) {
    await takeTurn();
    for (const [i, event] of events.entries()) {
      if (!isChange(event)) continue;
      let stage: Stage | null = null;
      reels.push(
        events.slice(Math.max(0, i - lead), i + 3).map((one) => {
          const script = buildPlayScript(one, { stage, pacing, fromStands });
          stage = stageAfter(script);
          return script;
        }),
      );
    }
  }
  return reels.slice(0, count);
};
/** The change itself, and the play before it. */
const changeIn = (reel: PlayScript[]): { before: PlayScript | undefined; change: PlayScript } => {
  const i = reel.findLastIndex(({ event }) => isChange(event));
  return { before: reel[i - 1], change: reel[i] };
};
const reliefOf = ({ actors }: PlayScript): ActorTrack =>
  actors.find(({ role }) => role === "relief")!;

const threwIn = (script: PlayScript, playerId: string | null): boolean =>
  script.actors.some(
    (track) =>
      inPen(track) &&
      track.playerId === playerId &&
      track.segments.some(({ motion, t0 }) => motion === "pitch_stretch" && t0 < script.duration),
  );

describe("the bullpens from the stands", () => {
  let reels: PlayScript[][] = [];
  beforeAll(async () => {
    reels = await filmChanges("realistic");
  }, 120_000);

  it("are never empty", () => {
    for (const script of reels.flat())
      for (const team of [0, 1] as const)
        // Two catchers, and at least one more. Relievers get fewer as a game goes on.
        expect(teamInPen(script, team).length).toBeGreaterThanOrEqual(3);
  });

  it("send in whoever was throwing there", () => {
    expect(reels.length).toBeGreaterThanOrEqual(5);
    const warm = reels.filter((reel) => {
      const { playerId } = reliefOf(changeIn(reel).change);
      return reel.slice(0, -3).some((script) => threwIn(script, playerId));
    });
    // The game picks by the hitter's side, and both of its picks are up in time.
    expect(warm.length).toBe(reels.length);
  });

  it("let the new pitcher set off from exactly where they were", () => {
    for (const reel of reels) {
      const { before, change } = changeIn(reel);
      const relief = reliefOf(change);
      const was = before!.actors.find((t) => inPen(t) && t.playerId === relief.playerId);
      const from = sampleRoot(was!, before!.duration).at;
      expect(distance(from, relief.path[0].at)).toBeLessThan(0.05);
      expect(change.actors.filter((t) => t.playerId === relief.playerId)).toHaveLength(1);
    }
  });

  it("are left only by the gate, while it is open", () => {
    for (const reel of reels) {
      const { change } = changeIn(reel);
      const relief = reliefOf(change);
      const team = relief.team!;
      const { inside, outside } = gateSteps(team);
      const gate = [(inside[0] + outside[0]) / 2, (inside[1] + outside[1]) / 2] as const;
      let crossings = 0;
      let last = distanceToWall(...relief.path[0].at);
      expect(last).toBeLessThan(0);
      for (let t = 0; t <= change.duration; t += 0.02) {
        const { at } = sampleRoot(relief, t);
        const now = distanceToWall(...at);
        if (last < 0 !== now < 0) {
          crossings += 1;
          expect(distance(at, gate)).toBeLessThan(0.45);
          expect(gateOpen(change, team, t)).toBe(1);
        }
        last = now;
      }
      expect(crossings).toBe(1);
      expect(gateOpen(change, team, 0)).toBeLessThan(0.5);
      expect(gateOpen(change, team, change.duration)).toBe(0);
    }
  });

  it("have nobody else waiting near the mound meanwhile", () => {
    for (const reel of reels) {
      const { change } = changeIn(reel);
      const others = change.actors.filter(
        ({ role, visible }) => !/^(P|relief|ump_.*)$/.test(role) && visible[1] > change.duration,
      );
      for (const track of others)
        expect(
          distance(sampleRoot(track, change.duration).at, [0, -18]),
          `#${change.event.seq} ${track.role}`,
        ).toBeGreaterThan(8);
    }
  });

  it("have the new pitcher at the mound by the end", () => {
    for (const reel of reels) {
      const { change } = changeIn(reel);
      const { at } = sampleRoot(reliefOf(change), change.duration);
      expect(distance(at, [0.9, -17.6])).toBeLessThan(0.1);
      expect(change.duration).toBeLessThan(31);
    }
  });

  it("keep everybody where they were from one play to the next", () => {
    for (const reel of reels)
      for (const [i, script] of reel.entries()) {
        const next = reel[i + 1];
        if (!next) continue;
        for (const track of script.actors.filter(inPen)) {
          const later = next.actors.find((t) => inPen(t) && t.role === track.role);
          if (!later) continue;
          expect(later.playerId).toBe(track.playerId);
          expect(distance(sampleRoot(track, script.duration).at, later.path[0].at)).toBeLessThan(
            0.05,
          );
        }
      }
  });

  it("keep people from walking through each other", () => {
    for (const script of reels.flat())
      for (const team of [0, 1] as const) {
        const people = [
          ...teamInPen(script, team),
          ...script.actors.filter((t) => t.role === "relief" && t.team === team),
        ];
        for (let t = 0; t < script.duration; t += 0.25) {
          const spots = people.map((track) => sampleRoot(track, t).at);
          spots.forEach((a, i) =>
            spots
              .slice(i + 1)
              .forEach((b, k) =>
                expect(
                  distance(a, b),
                  `#${script.event.seq} at ${t}: ${people[i].role}, ${people[i + 1 + k].role}`,
                ).toBeGreaterThan(0.5),
              ),
          );
        }
      }
  });

  it("have balls that go from hand to glove along the lanes and nowhere else", () => {
    let flights = 0;
    for (const script of reels.flat()) {
      expect(script.spareBalls.length).toBeLessThanOrEqual(7);
      for (const [n, ball] of script.spareBalls.entries()) {
        const first = ball[0];
        if (first.kind !== "held" || !first.by.startsWith("pen_")) continue;
        const team = script.actors.find(({ role }) => role === first.by)!.team!;
        for (const { kind, t0, t1 } of ball) {
          if (kind !== "flight") continue;
          flights += 1;
          for (const t of [t0, (t0 + t1) / 2, t1]) {
            const [x, y, z] = sampleSpareBall(script, n, t)!;
            const { along, out } = penSpotAt(team, [x, z]);
            const lanes = PEN.lanes.map((lane) => Math.abs(lane - out));
            expect(Math.min(...lanes)).toBeLessThan(1);
            expect(Math.abs(along)).toBeLessThan(12);
            expect(y).toBeGreaterThan(0.3);
          }
          // Nothing is left hanging in the air as the next play begins.
          expect(t1).toBeLessThan(script.duration);
        }
      }
    }
    expect(flights).toBeGreaterThan(50);
  });
});

describe("a pitching change on television", () => {
  it.each(["realistic", "brisk", "fast"] as const)(
    "starts in the bullpen at %s",
    async (pacing) => {
      for (const reel of await filmChanges(pacing, { fromStands: false, lead: 1, count: 2 })) {
        const { change } = changeIn(reel);
        const relief = reliefOf(change);
        expect(distanceToWall(...relief.path[0].at)).toBeLessThan(0);
        const shot = change.shots.find(({ kind }) => kind === "bullpen")!;
        expect(shot.subject).toBe("relief");
        // They are still in there when the picture comes up.
        expect(distanceToWall(...sampleRoot(relief, shot.t).at)).toBeLessThan(0);
      }
    },
  );
});

it("a pitcher nobody expected gets up from the bench and goes", async () => {
  const [events] = playUntil(4100, { wanted: isChange, count: 1 });
  const event = events.find(isChange)!;
  if (event.kind !== "pitching_change") throw new Error("not a change");
  const fresh = { ...event.before, pitcherPitchCount: [3, 3] as [number, number] };
  const script = buildPlayScript(
    { ...event, before: fresh },
    { stage: null, pacing: "realistic", fromStands: true },
  );
  const relief = reliefOf(script);
  const from = penSpotAt(event.team, relief.path[0].at);
  expect(Math.abs(from.along)).toBeLessThan(5.5);
  expect(["sit_bench", "rail_lean"]).toContain(relief.segments[0].motion);
  expect(
    script.actors.some(({ playerId, role }) => playerId === event.inId && role !== "relief"),
  ).toBe(false);
  expect(distance(sampleRoot(relief, script.duration).at, [0.9, -17.6])).toBeLessThan(0.1);
});

it("nobody is up while the pitchers are fresh, and starters are not in the bullpen", () => {
  const [events] = playUntil(4100, { wanted: isChange, count: 1 });
  const event = events[2];
  const [starter, ...others] = event.before.rosterPitchers![1];
  const plans = {
    aggressiveness: 50,
    roles: [{}, { [starter]: "SP", [others[0]]: "SP", [others[1]]: "RP" }] as const,
  };
  const script = buildPlayScript(event, {
    stage: null,
    pacing: "realistic",
    fromStands: true,
    plans,
  });
  const pen = teamInPen(script, 1);
  expect(pen.map(({ playerId }) => playerId)).toContain(others[1]);
  expect(pen.map(({ playerId }) => playerId)).not.toContain(others[0]);
  expect(
    pen.flatMap(({ segments }) => segments).some(({ motion }) => motion.startsWith("pitch")),
  ).toBe(false);
  // Somebody without a name fills the starter's empty place on the bench.
  expect(pen.length).toBeGreaterThanOrEqual(5);
});

it("the two bullpens are mirror images", () => {
  const [a, b] = ([0, 1] as const).map((team) => penPoint(team, { along: 9.2, out: 2.7 }));
  expect(a[0]).toBeCloseTo(-b[0], 2);
  expect(a[1]).toBeCloseTo(b[1], 2);
});
