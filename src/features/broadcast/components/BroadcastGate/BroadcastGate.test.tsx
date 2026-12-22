import * as React from "react";

import { fetchCode } from "@feat/broadcast/offline/fetchCode";
import { render, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import BroadcastGate from ".";

vi.mock("@feat/broadcast/offline/fetchCode", () => ({ fetchCode: vi.fn(async () => {}) }));
const imported = vi.hoisted(() => vi.fn());

vi.mock("../BroadcastStage", () => {
  imported();
  throw new TypeError("Failed to fetch dynamically imported module");
});

afterEach(() => vi.restoreAllMocks());

it("does not import code that could not be fetched, which some browsers would remember", async () => {
  vi.mocked(fetchCode).mockRejectedValueOnce(new TypeError("Failed to fetch"));
  const onUnavailable = vi.fn();
  const props = { onUnavailable, teams: ["away", "home"] } as unknown as React.ComponentProps<
    typeof BroadcastGate
  >;
  render(<BroadcastGate {...props} />);
  await waitFor(() => expect(onUnavailable).toHaveBeenCalledTimes(1));
  expect(imported).not.toHaveBeenCalled();
});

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
