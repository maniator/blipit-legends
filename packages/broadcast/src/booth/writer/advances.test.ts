import type { GreatPlay } from "@blipit/scene3d/timeline/types";
import { repositoryPath } from "@blipit/testing/paths";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it, vi } from "vitest";

import type { PlayedGame } from "@test/helpers/broadcast";
import { playGame } from "@test/helpers/broadcast";

import { isTagUp } from "../../timeline/tagUps";
import type { ClipLibrary } from "../recorded/library";
import { createClipLibrary } from "../recorded/library";
import { makeNamedMatchup } from "../testing/transcript";
import { hasAdvance, outOnFly } from "./advances";
import { createCommentaryWriter } from "./index";
import { RUNNER_ARRIVES, RUNNER_GOES } from "./phrases/advances";
import { GREAT_PLAY } from "./phrases/greatPlays";

const initial = makeNamedMatchup(4);
let games: PlayedGame[];
beforeAll(() => {
  games = Array.from({ length: 24 }, (_, i) => playGame(i + 1, initial));
});

const eachPlay = () =>
  games.flatMap(({ events }) => events.filter((e): e is PitchEvent => e.kind === "pitch"));

const call = (
  event: PitchEvent,
  beat: "result" | "aftermath" = "result",
  great: GreatPlay | null = null,
): string => {
  const writer = createCommentaryWriter();
  writer.reset(initial);
  const lines = writer.write({
    beat,
    event,
    presented: event.after,
    // As on the air, where a run gets more time.
    available: event.runs > 0 ? 7 : 5.5,
    style: "television",
    significance: 0.4,
    ball: { toward: "center", fielder: "CF", great },
  });
  return lines.map(({ text }) => text).join(" ");
};

describe("what the runners do with an out", () => {
  it("tells every time a runner tags up", () => {
    const tagged = eachPlay().filter((e) => isTagUp(e) && hasAdvance(e) && e.runs === 0);
    expect(tagged.length).toBeGreaterThan(3);
    for (const event of tagged) expect(call(event)).toMatch(/\btags?\b.*third|over to third/);
  });

  it("tells when a ground ball moves a runner over", () => {
    const moved = eachPlay().filter((e) => e.result === "ground_out" && hasAdvance(e) && !e.runs);
    expect(moved.length).toBeGreaterThan(3);
    for (const event of moved) {
      expect(call(event)).toMatch(/third|second|both runners/);
      expect(call(event)).not.toMatch(/\btag/);
    }
  });

  it("says nothing about runners who stayed where they were", () => {
    const quiet = eachPlay().filter((e) => e.result === "fly_out" && !hasAdvance(e));
    for (const event of quiet) expect(call(event)).not.toMatch(/\btag|moves? (up|over)/);
  });

  it("calls a runner out on a fly ball for what it was", () => {
    const fly = eachPlay().find((e) => e.result === "fly_out" && e.before.outs === 0)!;
    const caughtOff = (outAt: 1 | 2): PitchEvent => ({
      ...fly,
      result: "double_play",
      outs: 2,
      moves: [
        { playerId: fly.batterId, from: "batter", to: "out" },
        { playerId: null, from: 1, to: "out", outAt },
      ],
    });
    expect(call(caughtOff(2))).toMatch(/(out|in time)! Double play/);
    expect(call(caughtOff(1))).toMatch(/can't get back|double off/);
    expect(outOnFly(fly)).toBeNull();
    // The engine files these under the catch, and the catch may have been a great one.
    const asLiner: PitchEvent = { ...caughtOff(1), result: "line_out", contact: "line_drive" };
    expect(call(asLiner, "result", "snag")).toMatch(/can't get back|double off/);
    const noBase = {
      ...caughtOff(1),
      moves: caughtOff(1).moves.map((m) => ({ ...m, outAt: undefined })),
    };
    expect(call(noBase)).toMatch(/can't get back|double off/);
    // A run is the bigger news, and three outs are no double play.
    expect(outOnFly({ ...caughtOff(2), runs: 1 })).toBeNull();
    expect(outOnFly({ ...caughtOff(2), outs: 3 })).toBeNull();
  });

  it("calls a catch when it is made, and the runner when he gets there", () => {
    const [event] = eachPlay().filter((e) => isTagUp(e) && hasAdvance(e) && e.runs === 0);
    const writer = createCommentaryWriter();
    writer.reset(initial);
    const say = (beat: "caught" | "result") =>
      writer
        .write({
          beat,
          event,
          presented: beat === "caught" ? event.before : event.after,
          available: 4.5,
          style: "television",
          significance: 0.4,
          ball: { toward: "center", fielder: "CF", great: "run" },
        })
        .map(({ text }) => text)
        .join(" ");
    const [caught, result] = [say("caught"), say("result")];
    expect(GREAT_PLAY.run).toContain(caught);
    expect(result).toMatch(/\btags?\b.*third|over to third/);
    expect(result).not.toMatch(/catch|caught/i);
  });

  /** A fly ball called as it is made, and then the runner, as in the 3D view. */
  const callInSteps = (event: PitchEvent, recordings?: ClipLibrary) => {
    const writer = createCommentaryWriter(undefined, recordings);
    writer.reset(initial);
    return (["caught", "result"] as const).map((beat) =>
      writer.write({
        beat,
        event,
        presented: beat === "caught" ? event.before : event.after,
        available: 5,
        style: "television",
        significance: 0.4,
        ball: { toward: "center", fielder: "CF", great: null },
      }),
    );
  };
  const wordsOf = (lines: { text: string }[]) => lines.map(({ text }) => text).join(" ");

  it("calls the race as it is run: the runner leaving, and then what came of it", () => {
    const tagged = eachPlay().filter((e) => isTagUp(e) && hasAdvance(e) && e.runs === 0);
    for (const event of tagged) {
      const [leaves, arrives] = callInSteps(event);
      expect(RUNNER_GOES.any).toContain(wordsOf(leaves));
      expect(leaves[0].energy).toBe("electric");
      expect(arrives[0].energy).toBe("excited");
      expect(wordsOf(arrives)).toMatch(/^(Safe at|And safe at|Made it to|Got there!|And the)/);
    }
  });

  it("calls the runner home on a sacrifice fly, and the run in once", () => {
    const [leaves, arrives] = callInSteps(sacrifice());
    expect([...RUNNER_GOES.home, ...RUNNER_GOES.any]).toContain(wordsOf(leaves));
    expect(wordsOf(arrives).match(/plate|run scores|that's a run/gi)).not.toBeNull();
  });

  it("calls the throw that gets him, without the catch over again", () => {
    const fly = eachPlay().find((e) => e.result === "fly_out" && e.before.outs === 0)!;
    // The engine files it under the catch, and the rules of old under a double play.
    for (const result of ["fly_out", "double_play"] as const) {
      const [leaves, arrives] = callInSteps({
        ...fly,
        result,
        outs: 2,
        moves: [
          { playerId: fly.batterId, from: "batter", to: "out" },
          { playerId: null, from: 1, to: "out", outAt: 2 },
        ],
      });
      expect(RUNNER_GOES.any).toContain(wordsOf(leaves));
      expect(RUNNER_ARRIVES.out).toContain(arrives[0].text);
      expect(arrives[0].energy).toBe("excited");
    }
  });

  it("sees the runner go with what is recorded today", async () => {
    const folder = repositoryPath("public/broadcast/booth");
    vi.stubGlobal("fetch", async () => new Response(readFileSync(`${folder}/manifest.json`)));
    const library = createClipLibrary("/");
    await library.ready();
    vi.unstubAllGlobals();
    const plays = [sacrifice(), eachPlay().find((e) => isTagUp(e) && hasAdvance(e) && !e.runs)!];
    for (const event of plays) {
      const [leaves, arrives] = callInSteps(event, library);
      expect(wordsOf(leaves)).toMatch(/here comes the runner|runner's going|There goes the runner/);
      expect(leaves.concat(arrives).filter(({ clips }) => !clips)).toEqual([]);
      expect(arrives.length).toBeGreaterThan(0);
    }
  });

  const sacrifice = (): PitchEvent => {
    const fly = eachPlay().find((e) => e.result === "sacrifice_fly" && e.outs === 1)!;
    const score = (us: number, them: number): [number, number] =>
      fly.battingTeam === 0 ? [us, them] : [them, us];
    const before = { ...fly.before, score: score(2, 1) };
    return { ...fly, runs: 1, before, after: { ...fly.after, score: score(3, 1) } };
  };

  it("tells a run that wins the game also after calling the catch", () => {
    const fly = sacrifice();
    const before: PitchEvent["before"] = { ...fly.before, inning: 9, atBat: 1, score: [2, 2] };
    const event: PitchEvent = {
      ...fly,
      battingTeam: 1,
      inning: 9,
      endsGame: true,
      endsHalf: true,
      before,
      after: { ...before, score: [2, 3], gameOver: true },
    };
    const writer = createCommentaryWriter();
    writer.reset(before);
    const say = (beat: "caught" | "result") =>
      writer.write({
        beat,
        event,
        presented: beat === "caught" ? event.before : event.after,
        available: 4.5,
        style: "television",
        significance: 1,
        ball: { toward: "center", fielder: "CF", great: null },
      });
    expect(say("caught").length).toBeGreaterThan(0);
    expect(say("result").length).toBeGreaterThan(0);
  });

  it("tells the second out behind a run", () => {
    const fly = sacrifice();
    const event: PitchEvent = {
      ...fly,
      outs: 2,
      endsHalf: false,
      moves: [
        ...fly.moves.filter(({ from }) => from !== 0),
        { playerId: null, from: 0, to: "out", outAt: 1 },
      ],
    };
    expect(call(event)).toMatch(/other runner! Double play/);
  });

  it("gives the outs once when the next hitter is only known by his position", () => {
    const event = eachPlay().find(
      (e) => e.result === "ground_out" && !e.endsHalf && !e.after.baseLayout.some(Boolean),
    )!;
    // Everything is recorded but the hitters' names.
    const nameless = {
      covers: () => true,
      find: (_: string, text: string) =>
        /Here's|is next|Here comes [A-Z]|digs|steps|up\b.*[A-Z]\w+\.$/.test(text) ? null : ["x"],
    } as unknown as ClipLibrary;
    for (let i = 0; i < 12; i++) {
      const writer = createCommentaryWriter(undefined, nameless);
      writer.reset({ ...initial, gameInstanceId: `outs-${i}` });
      const said = (["result", "matchup"] as const)
        .flatMap((beat) =>
          writer.write({
            beat,
            event,
            presented: event.after,
            available: 6,
            style: "television",
            significance: 0.1,
          }),
        )
        .map(({ text }) => text)
        .join(" ");
      expect(said.match(/\b(one|two) (outs?|down)\b/gi)?.length ?? 0, said).toBeLessThan(2);
    }
  });
});
