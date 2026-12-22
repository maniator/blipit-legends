import { filmGame } from "@feat/broadcast/regressions/games.testHelper";
import type { PlayScript } from "@feat/broadcast/timeline/types";
import { describe, expect, it } from "vitest";

import { walkingUp, walkUpSong } from "./walkUps";

const PLACES = Array.from({ length: 9 }, (_, place) => place);

const batterOf = ({ event }: PlayScript): string => {
  const { lineupOrder, batterIndex } = event.before;
  return lineupOrder[1][batterIndex[1]];
};

describe("walk-up songs", () => {
  it.each(["Mesa Foxes", "Harbor Kites", "Dune Owls", "Lakeview Larks"])(
    "never return within three hitters at %s, and all of them are heard",
    (park) => {
      const songs = PLACES.map((place) => walkUpSong(park, place));
      songs.forEach((song, place) => {
        expect(song).not.toBe(songs[(place + 1) % 9]);
        expect(song).not.toBe(songs[(place + 2) % 9]);
      });
      expect(new Set(songs).size).toBe(4);
    },
  );

  it("go to the home hitter who comes up, once each time, and never to a visitor", () => {
    const scripts = filmGame(5);
    let last: string | null = null;
    let visits = 0;
    for (const script of scripts) {
      const { atBat, batterIndex } = script.event.before;
      const place = walkingUp(script);
      if (atBat === 0) {
        expect(place).toBeNull();
        last = null;
        continue;
      }
      if (place === null) {
        last = batterOf(script);
        continue;
      }
      visits++;
      expect(place).toBe(batterIndex[1]);
      expect(batterOf(script)).not.toBe(last);
      last = batterOf(script);
    }
    expect(visits).toBeGreaterThan(15);
    // Planning a whole game takes 13 seconds on a quiet machine, and twice that on a busy one.
  }, 120_000);
});
