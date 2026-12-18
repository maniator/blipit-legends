import { createFreshGameState } from "@feat/gameplay/context/initialState";
import type { SimulationEvent } from "@feat/gameplay/context/simulationEvents";
import { expect, it } from "vitest";

import { buildCommentary } from "./plan";
import { parsePronunciations, spokenName, updatePronunciation } from "./pronunciation";

function play(): SimulationEvent {
  const before = createFreshGameState(["ct_east", "ct_west"], ["Quay Pilots", "Owls"]);
  before.lineupOrder = [["a"], ["d"]];
  before.rosterPitchers = [[], ["p"]];
  before.playerOverrides = [
    { a: { nickname: "José Peña, Jr." } },
    { p: { nickname: "A.J. Crane" } },
  ];
  return {
    before,
    after: { ...before, balls: 1, pitchKey: 4 },
    sequence: 1,
    outcome: { kind: "ball", pitchType: "fastball", swung: false },
  };
}

it("uses pronunciation overrides only in speech, with intact roster names and accents", () => {
  const event = play();
  const snapshot = structuredClone(event);
  const player = updatePronunciation("", ["José Peña, Jr.", "Ho-zay Pen-ya Junior"]);
  const list = updatePronunciation(player, ["Quay Pilots", "Key Pilots"]);
  const options = {
    speed: 700,
    style: "radio",
    pronunciations: parsePronunciations(list),
  } as const;
  expect(buildCommentary([event], options)?.analysis).toMatch(/A J Crane.*Ho-zay Pen-ya Junior/);
  expect(event).toEqual(snapshot);
  expect(
    buildCommentary(
      [
        {
          ...event,
          outcome: { kind: "home-run", contact: "deep" },
          after: { ...event.before, score: [1, 0] },
        },
      ],
      options,
    )?.analysis,
  ).toMatch(/Key Pilots/);
  const cleared = updatePronunciation(list, ["José Peña, Jr.", ""]);
  expect(
    buildCommentary([event], { ...options, pronunciations: parsePronunciations(cleared) })
      ?.analysis,
  ).toMatch(/José Peña Junior/);
});

it("normalizes whitespace, combining accents, initials and suffixes without changing surnames", () => {
  const list = updatePronunciation("", [" José  Peña  ", "ho-zay pen-ya"]);
  const dictionary = parsePronunciations(list);
  expect(spokenName("José Peña".normalize("NFD"), dictionary)).toBe("ho-zay pen-ya");
  expect(spokenName("A. O’Neil III")).toBe("A. O’Neil the Third");
  expect(spokenName("C.J. Howe, Sr.")).toBe("C J Howe Senior");
  expect(spokenName("José Peña Jr.", dictionary)).toBe("José Peña Junior");
  expect(parsePronunciations(1).size).toBe(0);
  expect(parsePronunciations("incorrect\nname\t<script>\n").size).toBe(0);
});
