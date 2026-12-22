import { describe, expect, it } from "vitest";

import { buildIssueUrl, buildReportEmailUrl, describeReport } from "./reportLinks";

describe("report links", () => {
  it("keeps a long error short, and survives an emoji cut in two", () => {
    const details = describeReport({
      source: "test",
      error: `${"x".repeat(299)}⚾🧢${"y".repeat(9)}`,
    });
    const cut = describeReport({ source: "test", error: `${"x".repeat(299)}🧢` });

    expect(details).toContain("x⚾");
    expect(details).not.toContain("yy");
    expect(cut).toMatch(/x{299}$/);
    expect(() => buildReportEmailUrl(cut)).not.toThrow();
  });

  it("leaves out facts it doesn't have", () => {
    expect(describeReport({ source: "test" })).not.toMatch(/Problem code|Error/);
    expect(buildIssueUrl("feature_request.yml")).toBe(
      "https://github.com/maniator/blipit-legends/issues/new?template=feature_request.yml",
    );
  });
});
