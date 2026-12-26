import type { TimeOfDay } from "@blipit/scene3d/renderer/types";
import { renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { makeState } from "@test/testHelpers";

import { BroadcastScene } from "../renderer/scene/BroadcastScene";
import { teamLooks } from "../renderer/scene/teamLooks";
import { useBroadcastScene } from "./useBroadcastScene";

vi.mock("../offline/fetchCode", () => ({ fetchCode: async () => {} }));

it("builds the park for the time of day the game is played at, not the one in the settings", async () => {
  const create = vi
    .spyOn(BroadcastScene, "create")
    .mockImplementation(
      async () => ({ dispose: vi.fn(), setReducedMotion: vi.fn() }) as unknown as BroadcastScene,
    );
  const canvas = { current: document.body.appendChild(document.createElement("canvas")) };
  const settings = { quality: "low", timeOfDay: "day" };
  const at = (timeOfDay: TimeOfDay) =>
    ({
      ...{ canvas, settings, timeOfDay },
      looks: teamLooks(makeState()),
      identity: "park",
      state: () => makeState(),
    }) as unknown as Parameters<typeof useBroadcastScene>[0];
  const { result, rerender, unmount } = renderHook(useBroadcastScene, {
    initialProps: at("night"),
  });
  const built = () => create.mock.calls.map(([{ timeOfDay }]) => timeOfDay);
  // All of the 3D code is imported for real, which a busy machine takes a while over.
  await waitFor(() => expect(result.current.phase).toBe("ready"), { timeout: 20_000 });
  expect(built()).toEqual(["night"]);
  // The next game in the same park is played at another time.
  rerender(at("sunset"));
  await waitFor(() => expect(built()).toEqual(["night", "sunset"]), { timeout: 20_000 });
  unmount();
}, 300_000);
