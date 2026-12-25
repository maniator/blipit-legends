import type { PitchEvent, StealEvent } from "@feat/gameplay/context/playEvents";
import { describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import type { ClipLibrary } from "../recorded/library";
import { makeNamedMatchup } from "../testing/transcript";
import { createCommentaryWriter } from "./index";

const initial = makeNamedMatchup(4);
const sample = playGame(4, initial).events.find((event) => event.kind === "pitch") as PitchEvent;

const asHitByPitch = (event: PitchEvent): PitchEvent => ({
  ...event,
  result: "walk",
  outcome: "ball",
  swung: false,
  contact: null,
  runs: 0,
  outs: 0,
  endsHalf: false,
  endsGame: false,
  moves: [{ playerId: event.batterId, from: "batter", to: 0 }],
  recorded: {
    flight: { spot: { x: 0.2, y: 0 } },
    call: "hitBatter",
  } as PitchEvent["recorded"],
});

const say = (event: PitchEvent | StealEvent, library?: ClipLibrary): string => {
  const writer = createCommentaryWriter(undefined, library);
  writer.reset(initial);
  return writer
    .write({
      beat: "result",
      event,
      presented: event.after,
      available: 8,
      style: "television",
      significance: 0.4,
    })
    .map(({ text }) => text)
    .join(" ");
};

const plateOut = (event: PitchEvent): PitchEvent => ({
  ...event,
  result: null,
  outcome: "ball",
  swung: false,
  contact: null,
  runs: 0,
  outs: event.before.outs === 2 ? 1 : event.outs || 1,
  endsHalf: event.before.outs === 2,
  endsGame: false,
  moves: [{ playerId: "r3", from: 2, to: "out", outAt: 3 }],
});

describe("a play at the plate the recordings never learned", () => {
  it("calls a runner out at home, and the third out", () => {
    const event = plateOut({ ...sample, before: { ...sample.before, outs: 2 } });
    expect(say(event)).toMatch(/home|plate/i);
    expect(say({ ...event, endsHalf: true, outs: 1 })).toMatch(/inning|three out|side/i);
  });

  it.each([
    {
      result: "strikeout" as const,
      outcome: "swinging_strike" as const,
      says: /strike|struck|swing|gone/i,
    },
    { result: "walk" as const, outcome: "ball" as const, says: /walk|ball four|free pass/i },
  ])("calls the $result and then the runner out at home", ({ result, outcome, says }) => {
    const event: PitchEvent = {
      ...plateOut({ ...sample, before: { ...sample.before, outs: 0 } }),
      result,
      outcome,
      swung: result === "strikeout",
      outs: 1,
      endsHalf: false,
      moves: [
        { playerId: "r3", from: 2, to: "out", outAt: 3 },
        { playerId: sample.batterId, from: "batter", to: 0 },
      ],
    };
    const text = say(event);
    expect(text).toMatch(says);
    expect(text.search(/home|plate/i)).toBeGreaterThan(text.search(says));
  });

  it("calls a hit by pitch, and does not call it a walk", () => {
    const text = say(asHitByPitch(sample));
    expect(text).toMatch(/hit by the pitch/i);
    expect(text).not.toMatch(/\bwalk\b/i);
  });

  it("still says a hit by pitch when only recorded lines are otherwise allowed", () => {
    const recorded = {
      covers: () => true,
      find: (_speaker: string, text: string) =>
        /they got the runner|out at the bag|three out|side is retired|ends the inning|do it for the inning|side retired/i.test(
          text,
        )
          ? ["clip"]
          : null,
    } as unknown as ClipLibrary;
    const event = asHitByPitch(sample);
    const writer = createCommentaryWriter(undefined, recorded);
    writer.reset({ ...initial, gameInstanceId: "hbp" });
    const lines = writer.write({
      beat: "result",
      event,
      presented: event.after,
      available: 8,
      style: "television",
      significance: 0.4,
    });
    expect(lines.some((line) => line.unrecorded && /hit by the pitch/i.test(line.text))).toBe(true);
  });

  it("names a failed steal of home", () => {
    const event = {
      ...sample,
      kind: "steal",
      success: false,
      runs: 0,
      outs: 1,
      endsHalf: sample.before.outs >= 2,
      endsGame: false,
      moves: [{ playerId: "r3", from: 2, to: "out", outAt: 3 }],
    } as StealEvent;
    expect(say(event)).toMatch(/home|plate/i);
  });
});
