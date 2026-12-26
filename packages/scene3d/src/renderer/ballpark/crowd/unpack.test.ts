import "./inflate.testHelper";

import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";

import { bytesFrom, inflate, wordsFrom } from "./unpack";

describe("unpack", () => {
  it("inflates what gzip packed", async () => {
    const packed = Uint8Array.from(gzipSync(Uint8Array.of(1, 2, 3)));
    expect([...(await inflate(packed))]).toEqual([1, 2, 3]);
  });

  it("adds up bytes column by column, wrapping past 255", () => {
    // Rows (250, 1) and (4, 3) are stored as columns of steps.
    expect([...bytesFrom(Uint8Array.of(99, 250, 10, 1, 2), 1, 2, 2)]).toEqual([250, 1, 4, 3]);
  });

  it("joins low and high bytes, wrapping past 65535", () => {
    // 65535, then a step of 2; low bytes first, then high ones.
    expect([...wordsFrom(Uint8Array.of(255, 2, 255, 0), 0, 2, 1)]).toEqual([65535, 1]);
  });
});
