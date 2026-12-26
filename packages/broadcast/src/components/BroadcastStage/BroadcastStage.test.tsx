import * as React from "react";

import type { ContextValue } from "@feat/gameplay/context/index";
import { GameContext } from "@feat/gameplay/context/index";
import { DEFAULT_MANAGER_DECISION_VALUES } from "@feat/gameplay/context/managerDecisionValues";
import { theme } from "@shared/theme";
import { act, render } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { makeMatchupState } from "@test/helpers/broadcast";

import { useBroadcastAnalytics } from "../../analytics/useBroadcastAnalytics";
import { useBroadcastScene } from "../../hooks/useBroadcastScene";
import type { BroadcastScene } from "../../renderer/scene/BroadcastScene";
import BroadcastStage, { type BroadcastStageProps } from ".";

const heard = vi.hoisted(() => ({ line: undefined as 0 | 1 | 2 | null | undefined }));
const setScoreboard = vi.hoisted(() => vi.fn((_: object) => false));

vi.mock("../../hooks/useBroadcastSound", () => ({
  useBroadcastSound: () => ({
    ...{ caption: null, voice: "silent", voiceReason: null },
    ...{ audio: () => null, commercialLine: () => heard.line },
    ...{ whenReady: () => Promise.resolve(), readsLineups: () => false },
    ...{ onScript: vi.fn(), onTalk: vi.fn(), onCue: vi.fn(), onRevised: vi.fn(), onFlush: vi.fn() },
  }),
}));
vi.mock("../../hooks/useBroadcastScene", () => ({
  autoQuality: () => "low",
  useBroadcastLoop: () => {},
  useBroadcastScene: vi.fn(),
}));
vi.mock("../../analytics/useBroadcastAnalytics", () => ({ useBroadcastAnalytics: vi.fn() }));
vi.mock("../BroadcastOverlay/index", () => ({ default: () => null }));

const props: BroadcastStageProps = {
  savedLooks: {},
  manager: {
    controls: null,
    tuning: { values: DEFAULT_MANAGER_DECISION_VALUES, onChange: vi.fn(), onReset: vi.fn() },
  },
  alerts: { volume: 0.5, onVolumeChange: vi.fn(), onToggleMute: vi.fn() },
  paused: false,
  onPausedChange: vi.fn(),
  onPlaysUnseenChange: vi.fn(),
  isCommitting: false,
  bestPlays: { plays: [], partial: false },
  onUnavailable: vi.fn(),
};
const context: ContextValue = {
  ...makeMatchupState(),
  log: [],
  dispatchLog: vi.fn(),
  dispatch: vi.fn(),
};
/** The same `game` twice means that nothing in it has changed. */
const stage = (game = context) => (
  <ThemeProvider theme={theme}>
    <GameContext.Provider value={game}>
      <BroadcastStage {...props} />
    </GameContext.Provider>
  </ThemeProvider>
);

beforeEach(() => {
  heard.line = undefined;
  const scene = {
    ...{ setScoreboard, resize: vi.fn(), react: vi.fn(), keepTime: vi.fn() },
    seat: { sit: vi.fn() },
    eyes: { choose: vi.fn() },
  } as unknown as BroadcastScene;
  const canvas = document.createElement("canvas");
  vi.mocked(useBroadcastScene).mockReturnValue({ phase: "ready", scene, canvas });
});
afterEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

it("tells the big screen how far the commercial has been read, line by line", async () => {
  const { rerender } = await act(async () => render(stage()));
  for (const line of [null, 0, 1, 2] as const) {
    heard.line = line;
    await act(async () => rerender(stage()));
    expect(setScoreboard.mock.lastCall![0]).toMatchObject({ commercialLine: line });
  }
});

it.each(["day", "sunset", "night"] as const)(
  "shows and reports a game played at %s, whatever the settings say",
  async (timeOfDay) => {
    await act(async () => render(stage({ ...context, timeOfDay })));
    expect(vi.mocked(useBroadcastScene).mock.lastCall![0].timeOfDay).toBe(timeOfDay);
    expect(vi.mocked(useBroadcastAnalytics).mock.lastCall![0].timeOfDay).toBe(timeOfDay);
  },
);
