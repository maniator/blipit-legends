import { afterEach, expect, it, vi } from "vitest";

import { createPicture, type Score } from "./picture";

const loaded: Score = {
  teamLabels: ["Grand Rapids Steamwhistles", "Grand Rapids Lake Michigan Whitecaps"],
  teamAbbreviations: ["STM", "WHT"],
  inning: 17,
  atBat: 1,
  score: [18, 12],
  balls: 3,
  strikes: 2,
  outs: 2,
  bases: [true, true, true],
  gameOver: false,
};

function setup() {
  const labels: string[] = [];
  const bases = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (
    this: HTMLCanvasElement,
  ) {
    return {
      canvas: this,
      scale: vi.fn(),
      fillRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: bases,
      rotate: vi.fn(),
      fillText: (text: string) => labels.push(text),
    } as unknown as CanvasRenderingContext2D;
  });
  return { picture: createPicture(vi.fn())!, labels, bases };
}

afterEach(() => vi.restoreAllMocks());

it("refreshes the settled score without covering it with a startup card", () => {
  const { picture, labels } = setup();
  picture.setStatus("PAUSED");
  picture.setScore(loaded);
  labels.length = 0;
  picture.drawFrame();
  expect(labels).toEqual(expect.arrayContaining(["STM", "WHT", "BOT 17", "PAUSED"]));
  expect(labels).not.toContain("Opening broadcast…");
});

it("keeps both scores and the full diamond beside a pending return action", () => {
  const { picture, labels, bases } = setup();
  picture.setStatus("DECIDE");
  picture.setScore(loaded);
  expect(labels).toEqual(
    expect.arrayContaining([
      "STM",
      "18",
      "WHT",
      "12",
      "BOT 17",
      "Return to decide",
      "B3",
      "S2",
      "O2",
    ]),
  );
  expect(bases).toHaveBeenCalledTimes(3);
  expect(picture.canvas).toHaveAccessibleName(
    /3 balls, 2 strikes, 2 outs, runners on 1, 2, 3.*Decision needed/,
  );
});

it("distinguishes same-city fallback labels and announces historical replay scores", () => {
  const { picture, labels } = setup();
  picture.setStatus("REPLAY");
  picture.setScore({ ...loaded, teamAbbreviations: undefined });
  expect(labels).toEqual(expect.arrayContaining(["STE", "WHI", "REPLAY"]));
  expect(picture.canvas).toHaveAccessibleName(
    /Grand Rapids Steamwhistles 18, Grand Rapids Lake Michigan Whitecaps 12.*Replay/,
  );
});
