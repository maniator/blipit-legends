import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { makeTeam } from "@test/helpers/customTeams";

import { initEditorState } from "./editorState";
import { useKeptMascot } from "./useKeptMascot";

describe("useKeptMascot", () => {
  it("resolves the saved automatic mascot before a fast rename save", async () => {
    const saved = initEditorState(
      makeTeam({ id: "ct_eagles", name: "Eagles", abbreviation: "EAG" }),
    );
    const renamed = { ...saved, name: "Foxes" };
    const { result } = renderHook(() => useKeptMascot("ct_eagles", renamed, saved));

    expect(result.current.state.mascot).toBeUndefined();
    await expect(result.current.resolve()).resolves.toMatchObject({ mascot: "eagle" });
  });
});
