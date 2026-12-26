import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useSaveStore } from "./useSaveStore";

const queryState = vi.hoisted(() => ({ engineLoading: true }));

vi.mock("rxdb/plugins/react", () => ({
  useLiveRxQuery: ({ collection }: { collection: string }) =>
    collection === "saves"
      ? {
          results: [{ toJSON: () => ({ id: "classic", updatedAt: 1 }) }],
          loading: false,
          error: null,
        }
      : { results: [], loading: queryState.engineLoading, error: null },
}));

describe("useSaveStore loading", () => {
  it("does not show a partial list when a pending query returns a new empty array", () => {
    const { result, rerender } = renderHook(() => useSaveStore());
    expect(result.current.saves).toHaveLength(0);

    rerender();
    expect(result.current.saves).toHaveLength(0);

    queryState.engineLoading = false;
    rerender();
    expect(result.current.saves.map(({ id }) => id)).toEqual(["classic"]);
  });
});
