import { describe, expect, it } from "vitest";

import { BASES, distanceXZ, HOME } from "./field";
import {
  createBroadcastSnapshot,
  createFieldTransition,
  deriveBroadcastPlay,
  fieldTransitionCue,
  fieldTransitionDuration,
  sampleBroadcastIdle,
  sampleBroadcastPlay,
  sampleFieldTransition,
} from "./index";
import { game, sequence } from "./transitionFixtures.testHelpers";

describe("game presentation on the broadcast clock", () => {
  it("introduces the opening lineup and preserves the actual on-deck identity", () => {
    const start = createBroadcastSnapshot(game);
    const intro = createFieldTransition(start)!;
    expect(intro.kind).toBe("pregame");
    expect(fieldTransitionDuration(6500, intro)).toBe(12500);
    expect(sampleFieldTransition(intro, 0.55).transition?.phase).toBe("establishing");
    expect(sampleFieldTransition(intro, 0).transition?.phase).toBe("establishing");
    const lineup = sampleFieldTransition(intro, 0.8);
    expect(lineup.transition?.phase).toBe("lineup");
    expect(lineup.players.find((p) => p.role === "batter")).toMatchObject({
      id: "a0",
      motion: "run",
    });
    const idle = sampleBroadcastIdle(start);
    expect(idle.players.find((p) => p.role === "on-deck")?.id).toBe("a1");
    expect(idle.players.filter((p) => p.role === "coach")).toHaveLength(3);
    expect(sampleFieldTransition(intro, 1).players).toEqual(idle.players);
    expect(createFieldTransition({ ...start, pitchKey: 1 })).toBeNull();
    expect(createFieldTransition({ ...start, inning: 7 })).toBeNull();
    expect(createFieldTransition({ ...start, gameOver: true })).toBeNull();
  });

  it.each([0, 150, 700, 4500, Infinity, NaN])("omits cutaways at %d", (speed) => {
    const change = sequence({ ...game, inning: 7 }, { ...game, inning: 7, atBat: 1 });
    expect(fieldTransitionDuration(speed, change)).toBe(0);
  });

  it("uses only top to bottom seven for the stretch, with over nine seconds of crowd time", () => {
    const before = { ...game, inning: 7, outs: 2 };
    const stretch = sequence(before, { ...game, inning: 7, atBat: 1 });
    expect(stretch.seventhInningStretch).toBe(true);
    expect(fieldTransitionDuration(6500, stretch)).toBe(18000);
    expect(fieldTransitionDuration(9000, stretch)).toBeGreaterThan(18000);
    for (const p of [0.24, 0.76]) expect(fieldTransitionCue(stretch, p).phase).toBe("stretch");
    expect(fieldTransitionCue(stretch, 0.5).progress).toBeCloseTo(0.5);
    const ordinary = sequence({ ...before, atBat: 1 }, { ...game, inning: 8 });
    expect(ordinary.seventhInningStretch).toBe(false);
    expect(fieldTransitionCue(ordinary, 0.5).phase).toBe("entertainment");
    const extras = sequence({ ...before, inning: 9, atBat: 1 }, { ...game, inning: 10 });
    expect(extras.extraInnings).toBe(true);
    expect(extras.seventhInningStretch).toBe(false);
  });

  it("takes the old defense off the field and brings the other team on from its own dugout", () => {
    const change = sequence({ ...game, outs: 2 }, { ...game, atBat: 1 });
    const outgoing = sampleFieldTransition(change, 0.2);
    const incoming = sampleFieldTransition(change, 0.8);
    expect(outgoing.transition?.phase).toBe("leaving");
    expect(incoming.transition?.phase).toBe("entering");
    expect(outgoing.players.find((p) => p.role === "pitcher")).toMatchObject({
      team: 1,
      id: "starterH",
    });
    expect(incoming.players.find((p) => p.role === "pitcher")).toMatchObject({
      team: 0,
      id: "starterA",
    });
    expect(outgoing.players.find((p) => p.role === "pitcher")!.position[0]).toBeLessThan(0);
    expect(incoming.players.find((p) => p.role === "pitcher")!.position[0]).toBeGreaterThan(0);
    expect(sampleFieldTransition(change, 0.2)).toEqual(outgoing);
    expect(sampleFieldTransition(change, 1).players).toEqual(
      sampleBroadcastIdle(change.snapshot).players,
    );
  });

  it.each([
    { kind: "groundout", contact: "ground", forceBase: 1 },
    { kind: "flyout", contact: "fly" },
  ] as const)(
    "breaks on a two-out $kind and leaves from the last stride, never the cleared bag",
    (outcome) => {
      const change = sequence(
        { ...game, outs: 2, baseLayout: [1, 1, 1], baseRunnerIds: ["a6", "a7", "a8"] },
        { ...game, atBat: 1, pitchKey: 1 },
        outcome,
      );
      for (const base of [1, 2, 3]) {
        const runnerAt = (p: number) =>
          sampleBroadcastPlay(change.play!, p).players.find((actor) => actor.base === base)!;
        expect(runnerAt(0.55).motion).toBe("run");
        const end = runnerAt(0.99999);
        expect(distanceXZ(end.position, BASES[base])).toBeGreaterThan(8);
        expect(distanceXZ(end.position, BASES[base + 1])).toBeGreaterThan(1.5);
        const exit = sampleFieldTransition(change, 0.001).players.find((p) => p.id === end.id)!;
        expect(distanceXZ(exit.position, end.position)).toBeLessThan(0.1);
      }
      expect(change.snapshot.players.some((actor) => actor.role === "runner")).toBe(false);
      expect(change.snapshot.score).toEqual([0, 0]);
    },
  );

  it("brings the next hitter in from the circle while the retired batter clears the plate", () => {
    const change = sequence(game, { ...game, outs: 1, batterIndex: [1, 0] });
    expect(change.kind).toBe("next-batter");
    const position = (p: number, id: string) =>
      sampleFieldTransition(change, p).players.find((actor) => actor.id === id)!.position;
    expect(position(0, "a1")).toEqual(
      change.source?.players.find((p) => p.role === "on-deck")?.position,
    );
    expect(distanceXZ(position(0.55, "a0"), HOME)).toBeGreaterThan(4);
    expect(distanceXZ(position(0.8, "a1"), HOME)).toBeLessThan(4);
    expect(position(1, "a1")).toEqual(
      change.snapshot.players.find((p) => p.role === "batter")?.position,
    );
  });

  it("celebrates at home and keeps the hitter on base following an ordinary hit", () => {
    const after = { ...game, batterIndex: [1, 0] as [number, number] };
    const homer = sequence(
      game,
      { ...after, score: [1, 0] },
      { kind: "home-run", contact: "deep" },
    );
    expect(sampleFieldTransition(homer, 0.1).players.find((p) => p.id === "a0")).toMatchObject({
      motion: "celebrate",
      position: HOME,
    });
    const single = sequence(
      game,
      { ...after, baseLayout: [1, 0, 0], baseRunnerIds: ["a0", null, null] },
      { kind: "single", contact: "line" },
    );
    const people = sampleFieldTransition(single, 0.6).players;
    expect(people.filter((p) => p.id === "a0")).toMatchObject([{ base: 1, role: "runner" }]);
    expect(people.filter((p) => p.id === "a1")).toHaveLength(1);
  });

  // A deficit means the first runner through home may only tie it.
  it.each([
    ["single", 2, 3, "h7", ["h0", "h8", null]],
    ["double", 3, 4, "h7", [null, "h0", "h8"]],
    ["double", 2, 5, "h6", [null, "h0", null]],
    ["triple", 2, 5, "h6", [null, null, "h0"]],
    ["triple", 4, 5, "h8", [null, null, "h0"]],
    ["home-run", 2, 6, "h6", [null, null, null]],
  ] as const)(
    "keeps the winning runner with the hitter throughout a walk-off %s against %i runs",
    (kind, visitors, home, winner, remaining) => {
      const single = kind === "single";
      const before: typeof game = {
        ...game,
        atBat: 1,
        inning: 9,
        outs: 2,
        score: [visitors, 2],
        baseLayout: [1, 1, single ? 0 : 1],
        baseRunnerIds: ["h8", "h7", single ? null : "h6"],
      };
      const after: typeof game = {
        ...before,
        batterIndex: [0, 1],
        gameOver: true,
        score: [visitors, home],
        baseLayout: remaining.map((id) => (id ? 1 : 0)) as typeof game.baseLayout,
        baseRunnerIds: [...remaining],
      };
      const snapshot = createBroadcastSnapshot(after, [], {
        before,
        after,
        sequence: 1,
        outcome: { kind, contact: single ? "ground" : kind === "home-run" ? "deep" : "line" },
      });
      const play = deriveBroadcastPlay(createBroadcastSnapshot(before), snapshot)!;
      const finish = createFieldTransition(snapshot, play)!;
      const runner = finish.source!.players.find((p) => p.id === winner)!;
      expect(snapshot.victoryLine?.slice(0, 2).map((p) => p.id)).toEqual(["h0", winner]);
      expect(play.after.victoryLine).toEqual(snapshot.victoryLine);
      const lineup = snapshot.victoryLine!.map((p) => p.id);
      expect(new Set(lineup).size).toBe(6);
      let previous = finish.source!.players;
      let space = Infinity;
      let peakSpeed = 0;
      let shookHands = false;
      for (let i = 1; i <= 9 * 30; ++i) {
        const current = sampleFieldTransition(finish, i / 270).players;
        const scoring = current.filter((p) => p.id === runner.id);
        expect(scoring).toMatchObject([{ role: "runner", number: runner.number }]);
        const hand = scoring[0].hands?.throwing;
        const mate = current.find((p) => p.id === "h0")?.hands?.throwing;
        if (hand && mate && hand.every((v, k) => v === mate[k])) shookHands = true;
        for (const actor of current.filter((p) => lineup.includes(p.id))) {
          const prior = previous.find((p) => p.id === actor.id);
          if (prior)
            peakSpeed = Math.max(peakSpeed, 30 * distanceXZ(actor.position, prior.position));
          for (const other of current) {
            if (actor !== other)
              space = Math.min(space, distanceXZ(actor.position, other.position));
          }
        }
        previous = current;
      }
      expect(space).toBeGreaterThan(0.8);
      expect(peakSpeed).toBeLessThan(9.5);
      expect(shookHands).toBe(true);
      expect(sampleFieldTransition(finish, 1)).toEqual(sampleBroadcastIdle(snapshot));
    },
  );

  it("never promotes an unidentified scorer or a runner still on base", () => {
    const before: typeof game = {
      ...game,
      inning: 10,
      atBat: 1,
      baseLayout: [1, 1, 0],
      baseRunnerIds: ["h8", null, null],
    };
    const finish = sequence(
      before,
      {
        ...before,
        score: [0, 1],
        gameOver: true,
        baseRunnerIds: ["h0", "h8", null],
      },
      { kind: "single", contact: "line" },
    );
    expect(finish.snapshot.victoryLine?.slice(0, 2).map((p) => p.id)).toEqual(["h0", "h1"]);
  });

  it.each([true, false])(
    "pairs the winning roster for handshakes after a walk-off (%s)",
    (walkOff) => {
      const gameEnd = sequence(
        { ...game, atBat: 1, inning: 9 },
        { ...game, atBat: 1, gameOver: true, inning: 9, score: walkOff ? [0, 1] : [1, 0] },
        walkOff ? { kind: "home-run", contact: "deep" } : undefined,
      );
      expect(gameEnd.kind).toBe("postgame");
      const shake = sampleFieldTransition(gameEnd, 0.5);
      expect(shake.transition?.phase).toBe("handshake");
      expect(shake.players.every((p) => p.team === Number(walkOff))).toBe(true);
      expect(shake.players[0].hands?.throwing).toBeDefined();
      expect(shake.players[0].hands?.throwing).toEqual(shake.players[1].hands?.throwing);
      expect(shake.players.every((p) => !p.hands?.holding)).toBe(true);
      const sample = (seconds: number) => sampleFieldTransition(gameEnd, seconds / 9).players;
      const after = sample(6.4);
      expect(new Set(after.map((p) => p.hands?.celebration)).size).toBeGreaterThanOrEqual(3);
      const contacts = after.map(() => 0);
      let previous = sample(4.2);
      for (let i = 1; i <= 144; ++i) {
        const current = sample(4.2 + i / 30);
        for (const [j, actor] of current.entries()) {
          const hand = actor.hands?.throwing;
          const mate = current[j ^ 1].hands?.throwing;
          if (hand && mate && hand.every((v, k) => v === mate[k])) contacts[j]++;
          const angle = actor.heading - previous[j].heading;
          expect(Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)))).toBeLessThan(0.19);
          expect(actor.position).toEqual(after[j].position);
        }
        previous = current;
      }
      expect(Math.min(...contacts)).toBeGreaterThan(5);
      expect(new Set(contacts).size).toBeGreaterThan(1);
      expect(sample(6.4)).toEqual(after);
      expect(sampleFieldTransition(gameEnd, 1)).toEqual(sampleBroadcastIdle(gameEnd.snapshot));
    },
  );
});
