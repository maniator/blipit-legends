/** The seasons of `seasonOverlap.test.ts`, with their games on the new engine. */
import "./seasonOverlap.test";

import { NEW_ENGINE_KEY } from "@feat/gameplay/engineAdapter/switch";
import { afterAll, beforeAll, vi } from "vitest";

vi.mock("@feat/gameplay/sim/headless", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@feat/gameplay/sim/headless")>()),
  runHeadlessGameSim: () => {
    throw new Error("A game was played on the old engine");
  },
}));

beforeAll(() => localStorage.setItem(NEW_ENGINE_KEY, "1"));
afterAll(() => localStorage.removeItem(NEW_ENGINE_KEY));
