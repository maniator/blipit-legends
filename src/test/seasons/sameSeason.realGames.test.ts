/**
 * One whole season, played pitch by pitch, on two devices that have only its seed in common. One
 * plays it straight through. The other plays the games of each day backwards and is closed and
 * opened again along the way. Everything must be the same: scores, stat lines, pitchers' rest,
 * standings, playoffs and champion. sameSeason.test.ts tells sooner which of them goes wrong.
 */
import { LeagueStore } from "@feat/league/storage/leagueStore";
import { expect, it, vi } from "vitest";

import {
  describeSeason,
  expectSameSeason,
  newDevice,
  playInOtherOrder,
  startSeason,
} from "@test/helpers/wholeSeason";

vi.mock("@storage/db", async (importActual) => ({
  ...(await importActual<typeof import("@storage/db")>()),
  getDb: vi.fn(),
}));

it("is the same season on two devices, whatever happens in between", async () => {
  const one = await newDevice();
  const { id } = await startSeason("two devices");
  await LeagueStore.playAhead({ seasonId: id, withPlayoffs: true });
  const straight = await describeSeason(one);
  expect(straight.champion).toBeTruthy();
  const statLines = straight.rows.filter((row) => row.startsWith("batterGameStats"));
  expect(statLines.length).toBeGreaterThan(1000);

  const other = await newDevice();
  const { id: otherId } = await startSeason("two devices");
  expect(otherId).not.toBe(id);
  expectSameSeason(await describeSeason(await playInOtherOrder(other)), straight);
  // Two seasons pitch by pitch take a minute, and a few on GitHub's slow machines.
}, 600_000);
