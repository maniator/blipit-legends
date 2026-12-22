import * as React from "react";

import { render, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import BroadcastGate from ".";

vi.mock("../BroadcastStage", () => {
  throw new TypeError("Failed to fetch dynamically imported module");
});

afterEach(() => vi.restoreAllMocks());

it("reports a 3D view that was never downloaded instead of breaking the game", async () => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  const onUnavailable = vi.fn();
  const props = { onUnavailable, teams: ["away", "home"] } as unknown as React.ComponentProps<
    typeof BroadcastGate
  >;
  const { container } = render(<BroadcastGate {...props} />);
  await waitFor(() => expect(onUnavailable).toHaveBeenCalledWith(expect.stringMatching(/offline/)));
  expect(container).toBeEmptyDOMElement();
});
