import type { State } from "@feat/gameplay/context/index";
import { afterEach, describe, expect, it } from "vitest";

import { rememberIntroduced, wasIntroduced } from "./introduced";

const game = (gameInstanceId?: string) => ({ gameInstanceId }) as State;

describe("the introductions this device has had", () => {
  afterEach(() => localStorage.clear());

  it("are remembered for that game alone", () => {
    expect(wasIntroduced(game("a"))).toBe(false);
    rememberIntroduced(game("a"));
    expect(wasIntroduced(game("a"))).toBe(true);
    expect(wasIntroduced(game("b"))).toBe(false);
    rememberIntroduced(game(undefined));
    expect(wasIntroduced(game(undefined))).toBe(false);
  });

  it("still know an earlier game after a later one, but not every game ever", () => {
    rememberIntroduced(game("first"));
    rememberIntroduced(game("second"));
    expect(wasIntroduced(game("first"))).toBe(true);
    for (let i = 0; i < 40; i++) rememberIntroduced(game(`later-${i}`));
    expect(wasIntroduced(game("first"))).toBe(false);
    expect(wasIntroduced(game("later-39"))).toBe(true);
  });

  it("are simply had again when what was stored is broken", () => {
    localStorage.setItem("broadcastIntroduced", "not a list");
    expect(wasIntroduced(game("a"))).toBe(false);
  });
});
