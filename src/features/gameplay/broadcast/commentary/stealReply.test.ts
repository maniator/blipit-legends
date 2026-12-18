import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { expect, it } from "vitest";

import { buildCommentary } from "./plan";
import type { Conversation } from "./types";

const first = createFreshGameState(["ct_away", "ct_home"]);
first.inning = 8;
first.atBat = 1;
first.outs = 1;
first.score = [2, 1];
first.baseLayout = [1, 0, 0];
first.baseRunnerIds = ["hunt", null, null];
first.lineupOrder = [["away"], ["bat", "hunt", "sub"]];
first.playerOverrides = [{}, { hunt: { nickname: "Lee Hunt" }, sub: { nickname: "Ben West" } }];
function take(
  targetBase: 2 | 3,
  conversation: Conversation,
  changes: Partial<typeof first> = {},
  style: "tv" | "radio" = "tv",
) {
  const second = targetBase === 2;
  const before: typeof first = {
    ...first,
    pitchKey: second ? 193 : 194,
    baseLayout: second ? [1, 0, 0] : [0, 1, 0],
    baseRunnerIds: second ? first.baseRunnerIds : [null, "hunt", null],
    ...changes,
  };
  const after: typeof first = {
    ...before,
    pitchKey: before.pitchKey + 1,
    baseLayout: second ? [0, 1, 0] : [0, 0, 1],
    baseRunnerIds: second
      ? [null, before.baseRunnerIds[0], null]
      : [null, null, before.baseRunnerIds[1]],
  };
  return buildCommentary(
    [{ before, after, outcome: { kind: "steal", targetBase }, sequence: targetBase }],
    { conversation, speed: 6500, recorded: true, style },
  )!;
}
it.each(["tv", "radio"] as const)(
  "uses the heard steal of second to set up a different call at third in %s",
  (style) => {
    const memory: Conversation = {};
    const a = take(2, memory, {}, style);
    expect(a.recordings).toEqual({ call: "steal", detail: "Lee Hunt is the tying run." });
    const single = take(3, memory, {}, style);
    expect(single.call).not.toContain("too");
    a.afterReply?.();
    const b = take(3, memory, {}, style);
    expect(b.call).toBe("Lee Hunt takes third, too!");
    expect(b.recordings?.call).not.toBe(a.recordings?.call);
    expect(b.analysis).toBe("A fly ball could tie it.");
    expect(b.recordings?.detail).toBe(b.call + " " + b.analysis);
    expect(b.delayMs).toEqual(single.delayMs);
    expect(take(3, memory, { outs: 2 }).analysis).not.toMatch(/could tie/);
    for (const changes of [
      { gameInstanceId: "new" },
      { pitchKey: 195 },
      { inning: 9 },
      { baseRunnerIds: [null, "sub", null] as typeof first.baseRunnerIds },
    ])
      expect(take(3, memory, changes).call).not.toContain("too!");
  },
);
it("says a fly ball can win it only for the winning run in the home ninth or later", () => {
  for (const inning of [7, 9, 10]) {
    const memory: Conversation = {};
    const tied = { inning, score: [2, 2] as [number, number] };
    take(2, memory, tied).afterReply?.();
    expect(take(3, memory, tied).analysis).toBe(
      inning === 7 ? "A fly ball could give them the lead." : "A fly ball could win it.",
    );
  }
});
