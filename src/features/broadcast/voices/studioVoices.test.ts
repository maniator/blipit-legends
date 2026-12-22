import type { PackState } from "@feat/broadcast/booth/voice/pack";
import { sendEvent } from "@shared/utils/analytics";
import { expect, it, vi } from "vitest";

import { downloadStudioVoices, stopStudioVoices, studioVoicePack } from "./studioVoices";

const fake = vi.hoisted(() => ({
  tell: (_state: unknown): void => {},
  finish: (): void => {},
}));

vi.mock("@shared/utils/analytics", () => ({ sendEvent: vi.fn() }));
vi.mock("@feat/broadcast/booth/voice/pack", () => ({
  createVoicePack: () => ({
    getState: () => ({ status: "available", bytes: 1 }),
    subscribe: (listener: (state: unknown) => void) => (fake.tell = listener),
    download: () => new Promise<void>((resolve) => (fake.finish = resolve)),
  }),
}));

const say = (status: PackState["status"]) => fake.tell({ status });
const steps = () => vi.mocked(sendEvent).mock.calls.map(([, params]) => params?.step);

it("does not take a late look at the files for a stopped download", async () => {
  studioVoicePack();
  const download = downloadStudioVoices();
  say("downloading");
  say("available");
  say("downloading");
  expect(steps()).toEqual(["started"]);
  stopStudioVoices();
  say("available");
  expect(steps()).toEqual(["started", "stopped"]);
  fake.finish();
  await download;
});
