import type { GreatPlay } from "@blipit/scene3d/timeline/types";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";
import { beforeAll, describe, expect, it } from "vitest";

import type { PlayedGame } from "@test/helpers/broadcast";
import { playGame } from "@test/helpers/broadcast";

import { makeNamedMatchup } from "../testing/transcript";
import { hasAdvance, isTagUp, outOnFly } from "./advances";
import { createCommentaryWriter } from "./index";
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
    available: 5.5,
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
});
