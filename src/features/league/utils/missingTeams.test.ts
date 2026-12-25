import { describe, expect, it } from "vitest";

import { missingTeamsReason } from "./missingTeams";

describe("missingTeamsReason", () => {
  it("has nothing to say when every team exists", () => {
    expect(missingTeamsReason([{ exists: true }, { exists: true }])).toBeNull();
  });

  it("counts the teams that are gone", () => {
    expect(missingTeamsReason([{ exists: true }, { exists: false }])).toMatch(/^One of the/);
    expect(missingTeamsReason([{ exists: false }, { exists: false }])).toMatch(/^2 of the/);
  });
});
