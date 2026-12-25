import { renderHook } from "@testing-library/react";
import { expect, it } from "vitest";

import { makeBlankBatter } from "./blankPlayers";
import { usePlayerLooks } from "./usePlayerLooks";

it("keeps a new player's face while their body follows their ratings", () => {
  const player = makeBlankBatter("SS");
  const roster = (lineup: (typeof player)[]) => ({ lineup, bench: [], pitchers: [] });
  const { result, rerender } = renderHook((state) => usePlayerLooks("ct_a", state), {
    initialProps: roster([player]),
  });
  const before = result.current.get(player.id)!;
  const others = Array.from({ length: 5 }, () => makeBlankBatter("1B"));
  const slugger = { ...player, position: "DH", power: 100, speed: 0, contact: 20 };
  rerender(roster([...others, slugger]));
  const after = result.current.get(player.id)!;
  expect(after.face).toBe(before.face);
  expect(after.bulk).not.toBe(before.bulk);
  expect(result.current.size).toBe(6);
});
