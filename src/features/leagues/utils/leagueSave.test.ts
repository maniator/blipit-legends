import { describe, expect, it } from "vitest";

import type { SaveRecord } from "@storage/types";

import { isLeagueSave, leagueCopyId, leagueGameIdOfSave } from "./leagueSave";

const saveOf = (gameInstanceId: string | undefined) =>
  ({ setup: {}, stateSnapshot: { state: { gameInstanceId } } }) as unknown as SaveRecord;

describe("saves made during a league game", () => {
  it.each(["sg_1", "s_1:final:2"])("names the league game %s", (id) => {
    expect(leagueGameIdOfSave(saveOf(id))).toBe(id);
    expect(isLeagueSave(saveOf(id))).toBe(true);
  });

  it.each(["sg_1", "s_1:final:2"])("knows a copy of %s, which counts for nothing", (id) => {
    const copy = saveOf(leagueCopyId("save_1", id));
    expect(leagueGameIdOfSave(copy)).toBeNull();
    expect(isLeagueSave(copy)).toBe(true);
  });

  it.each(["game_1", undefined])("leaves an ordinary save alone (%s)", (id) => {
    expect(leagueGameIdOfSave(saveOf(id))).toBeNull();
    expect(isLeagueSave(saveOf(id))).toBe(false);
  });
});
