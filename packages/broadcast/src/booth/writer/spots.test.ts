import { expect, it } from "vitest";

import type { Booth } from "./context";
import { RADIO_SHOWS, TV_SHOWS } from "./phrases/promos";
import { readSpot, type Spot } from "./spots";

const read = (spot: Spot, { available = 60, missing = "" } = {}) => {
  const deck = { offers: ([text]: string[]) => text !== missing };
  return readSpot({ deck, available } as unknown as Booth, spot).map(({ text }) => text);
};

it.each([...TV_SHOWS, ...RADIO_SHOWS].map(({ lines }) => lines))(
  "is read whole or not at all: %s",
  (...spot) => {
    expect(read(spot)).toEqual(spot);
    // The recorded announcers have only two of the three.
    for (const missing of spot) expect(read(spot, { missing })).toEqual([]);
    expect(read(spot, { available: 5 })).toEqual([]);
  },
);
