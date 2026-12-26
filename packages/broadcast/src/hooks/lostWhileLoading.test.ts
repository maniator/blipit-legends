import { sendEvent } from "@shared/utils/analytics";
import { renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { makeState } from "@test/testHelpers";

import { GraphicsLost } from "../downloadProblem";
import { BroadcastScene } from "../renderer/scene/BroadcastScene";
import { teamLooks } from "../renderer/scene/teamLooks";
import { useBroadcastScene } from "./useBroadcastScene";

vi.mock("../offline/fetchCode", () => ({ fetchCode: async () => {} }));
vi.mock("@shared/utils/analytics", () => ({ sendEvent: vi.fn() }));

it("reports graphics lost while loading once, though loading fails as well", async () => {
  const error = new GraphicsLost("WebGL context lost");
  vi.spyOn(BroadcastScene, "create").mockImplementation(async ({ onContextLost }) => {
    onContextLost();
    throw error;
  });
  const host = document.body.appendChild(document.createElement("canvas"));
  const options = {
    canvas: { current: host },
    settings: { quality: "low" },
    timeOfDay: "day",
    looks: teamLooks(makeState()),
    identity: "park",
    state: () => makeState(),
  } as unknown as Parameters<typeof useBroadcastScene>[0];
  const { result, unmount } = renderHook(() => useBroadcastScene(options));
  // All of the 3D code is imported for real, which a busy machine takes a while over.
  await waitFor(() => expect(result.current.phase).toBe("failed"), { timeout: 20_000 });
  await Promise.resolve();
  expect(vi.mocked(sendEvent).mock.calls.filter(([name]) => name === "broadcast_failed")).toEqual([
    ["broadcast_failed", { reason: "graphics_lost" }],
  ]);
  unmount();
}, 300_000);
