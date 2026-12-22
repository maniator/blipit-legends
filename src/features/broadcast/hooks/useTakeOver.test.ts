import type { EyesChoice } from "@feat/broadcast/renderer/eyes/roles";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useTakeOver } from "./useTakeOver";

const change = (patch: object) =>
  ({ kind: "pinch_hitter", team: 0, outId: "old", inId: "new", ...patch }) as PlayEvent;
const old: EyesChoice = { kind: "player", team: 0, id: "old" };

const reveal = (event: PlayEvent, eyes: EyesChoice | null) => {
  const onChange = vi.fn();
  const { rerender } = renderHook(({ shown }) => useTakeOver(shown, eyes, onChange), {
    initialProps: { shown: null as PlayEvent | null },
  });
  expect(onChange).not.toHaveBeenCalled();
  rerender({ shown: event });
  return onChange;
};

describe("when a player is replaced", () => {
  it.each(["pinch_hitter", "pinch_runner", "pitching_change"])("goes on after a %s", (kind) => {
    expect(reveal(change({ kind }), old)).toHaveBeenCalledExactlyOnceWith({ ...old, id: "new" });
  });

  it("leaves everybody else's eyes alone", () => {
    expect(reveal(change({ outId: "other" }), old)).not.toHaveBeenCalled();
    expect(reveal(change({ team: 1 }), old)).not.toHaveBeenCalled();
    expect(reveal(change({}), { kind: "role", role: "batter" })).not.toHaveBeenCalled();
    expect(reveal(change({}), null)).not.toHaveBeenCalled();
    expect(reveal({ kind: "steal" } as PlayEvent, old)).not.toHaveBeenCalled();
  });
});
