import * as React from "react";

import type { PackState, VoicePack } from "@feat/broadcast/booth/voice/pack";
import { theme } from "@shared/theme";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const pack = vi.hoisted(() => {
  const listeners = new Set<(state: PackState) => void>();
  let state: PackState = { status: "available", bytes: 40_000_000 };
  const set = (next: PackState) => {
    state = next;
    listeners.forEach((listener) => listener(next));
  };
  return {
    set,
    download: vi.fn(
      (signal: AbortSignal) =>
        new Promise<PackState>((resolve) => {
          set({ status: "downloading", loaded: 10_000_000, bytes: 40_000_000 });
          signal.addEventListener("abort", () => {
            set({ status: "available", bytes: 40_000_000 });
            resolve(state);
          });
        }),
    ),
    api: {
      getState: () => state,
      subscribe: (listener: (state: PackState) => void) => {
        listeners.add(listener);
        return () => void listeners.delete(listener);
      },
      check: async () => state,
      remove: async () => set({ status: "available", bytes: 40_000_000 }),
    },
  };
});
vi.mock("@feat/broadcast/booth/voice/pack", () => ({
  createVoicePack: () => ({ ...pack.api, download: pack.download }) as unknown as VoicePack,
}));
const booth = vi.hoisted(() => ({ recorded: false }));
vi.mock("@feat/broadcast/booth/recorded/index", () => ({
  recordings: () => ({
    ready: async () => undefined,
    all: () => ["a.mp3"],
    covers: () => booth.recorded,
  }),
}));

import { stopStudioVoices } from "@feat/broadcast/voices/studioVoices";

import VoiceQuestion from ".";

const connect = (connection?: { type?: string; saveData?: boolean }) => {
  const source = connection && Object.assign(new EventTarget(), connection);
  Object.defineProperty(navigator, "connection", { value: source, configurable: true });
  return (type: string) =>
    act(async () => {
      Object.assign(source!, { type });
      source!.dispatchEvent(new Event("change"));
    });
};
const show = async () => {
  render(
    <ThemeProvider theme={theme}>
      <VoiceQuestion />
    </ThemeProvider>,
  );
  await act(async () => undefined);
};
const press = (name: RegExp) =>
  act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const answer = () => JSON.parse(localStorage.getItem("broadcastSettings") ?? "{}").studioVoices;

describe("asking about the studio voices", () => {
  beforeEach(() => {
    localStorage.clear();
    pack.download.mockClear();
    pack.set({ status: "available", bytes: 40_000_000 });
    connect();
  });
  afterEach(async () => {
    stopStudioVoices();
    await Promise.resolve();
  });

  it("does not ask where the announcers are recorded", async () => {
    booth.recorded = true;
    await show();
    expect(screen.queryByTestId("voice-question")).toBeNull();
    booth.recorded = false;
  });

  it("downloads nothing before an answer, even on Wi-Fi", async () => {
    connect({ type: "wifi" });
    await show();
    expect(screen.getByRole("button", { name: "Download (40 MB)" })).toBeInTheDocument();
    expect(pack.download).not.toHaveBeenCalled();
  });

  it("goes away for good after Not now", async () => {
    await show();
    // Without connection details, waiting for Wi-Fi would be an empty promise.
    expect(screen.queryByRole("button", { name: /wi-fi/i })).toBeNull();
    await press(/not now/i);
    expect(screen.queryByTestId("voice-question")).toBeNull();
    expect(answer()).toBe("no");
  });

  it("shows the download it started, and stops it", async () => {
    await show();
    await press(/^download/i);
    expect(screen.getByRole("progressbar")).toHaveAttribute("value", "10000000");
    await press(/stop/i);
    expect(pack.api.getState().status).toBe("available");
    expect(screen.queryByTestId("voice-question")).toBeNull();
    expect(answer()).toBe("no");
  });

  it("waits for Wi-Fi, and pauses when it is lost", async () => {
    const change = connect({ type: "cellular" });
    await show();
    await press(/wi-fi/i);
    expect(pack.download).not.toHaveBeenCalled();
    await change("wifi");
    expect(pack.download).toHaveBeenCalledTimes(1);
    await change("cellular");
    expect(pack.api.getState().status).toBe("available");
    expect(answer()).toBe("wifi");
  });

  it("does not treat Wi-Fi with data saver on as free", async () => {
    connect({ type: "wifi", saveData: true });
    await show();
    await press(/wi-fi/i);
    expect(pack.download).not.toHaveBeenCalled();
  });
});
