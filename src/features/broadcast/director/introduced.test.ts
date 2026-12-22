import type { State } from "@feat/gameplay/context/index";
import { describe, expect, it } from "vitest";

import { rememberIntroduced, wasIntroduced } from "./introduced";

const game = (gameInstanceId?: string) => ({ gameInstanceId }) as State;

describe("the introductions this tab has had", () => {
  it("are remembered for that game alone", () => {
    expect(wasIntroduced(game("a"))).toBe(false);
    rememberIntroduced(game("a"));
    expect(wasIntroduced(game("a"))).toBe(true);
    expect(wasIntroduced(game("b"))).toBe(false);
    rememberIntroduced(game(undefined));
    expect(wasIntroduced(game(undefined))).toBe(false);
  });
});
