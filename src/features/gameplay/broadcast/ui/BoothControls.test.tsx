import * as React from "react";

import { GameProviderWrapper } from "@feat/gameplay/context/index";
import { useVoicePack } from "@feat/gameplay/hooks/useCommentaryStyle";
import { useGameCommentary } from "@feat/gameplay/hooks/useGameCommentary";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { StadiumControls, useStadiumLevels } from "./StadiumControls";

const synth = window.speechSynthesis;
const speak = vi.mocked(synth.speak);
const refresh = vi
  .mocked(synth.addEventListener)
  .mock.calls.find(([name]) => name === "voiceschanged")?.[1] as () => void;

function Panel() {
  return (
    <GameProviderWrapper typedCommentary>
      <LivePanel />
    </GameProviderWrapper>
  );
}

function LivePanel() {
  const levels = useStadiumLevels();
  useGameCommentary({
    gameStarted: true,
    speed: 700,
    paused: true,
    volume: 0.8,
    awayTeamDoc: null,
    homeTeamDoc: null,
  });
  return <StadiumControls {...levels} />;
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  vi.mocked(synth.getVoices).mockReturnValue(
    ["US Male", "US Female", "US Third"].map((name) => ({
      name,
      lang: "en-US",
      default: false,
      localService: true,
      voiceURI: name,
    })),
  );
  refresh();
});
afterEach(() => {
  vi.mocked(synth.getVoices).mockReturnValue([]);
  act(refresh);
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("defaults to studio on capable devices unless Data Saver or an explicit opt-out applies", () => {
  vi.stubGlobal(
    "AudioContext",
    class {
      decodeAudioData = undefined;
      createBufferSource() {
        return null;
      }
    },
  );
  const decode = vi.fn();
  Object.assign(AudioContext.prototype, { decodeAudioData: decode });
  vi.spyOn(HTMLMediaElement.prototype, "canPlayType").mockReturnValue("probably");
  const studio = renderHook(useVoicePack);
  expect(studio.result.current[0]).toBe(true);
  expect(decode).not.toHaveBeenCalled();
  act(() => studio.result.current[1](false));
  studio.unmount();
  const persisted = renderHook(useVoicePack);
  expect(persisted.result.current[0]).toBe(false);
  persisted.unmount();
  localStorage.clear();
  vi.stubGlobal("navigator", { connection: { saveData: true } });
  expect(renderHook(useVoicePack).result.current[0]).toBe(false);
});

it("auditions both roles on request and restores their voices and levels after a remount", () => {
  const { unmount } = render(<Panel />);
  const change = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  change("Play-by-play voice", "US Third");
  change("Play-by-play volume", "0.25");
  change("Color commentator volume", "0.5");
  change("Commentary style", "radio");
  expect(screen.getByLabelText("Radio voices")).toHaveValue("device");
  expect(speak).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText("Preview play-by-play"));
  expect(speak.mock.calls[0][0]).toMatchObject({ volume: 0.2, voice: { name: "US Third" } });
  fireEvent.click(screen.getByLabelText("Preview color commentator"));
  expect(speak.mock.calls[1][0]).toMatchObject({ volume: 0.4, voice: { name: "US Female" } });
  expect(screen.getByLabelText("Preview play-by-play")).toBeEnabled();
  fireEvent.click(screen.getByLabelText("Stop color commentator preview"));
  change("Play-by-play volume", "0");
  expect(screen.getByLabelText("Preview play-by-play")).toBeDisabled();
  unmount();
  render(<Panel />);
  expect(screen.getByLabelText("Play-by-play voice")).toHaveValue("US Third");
  expect(screen.getByLabelText("Play-by-play volume")).toHaveValue("0");
  expect(screen.getByLabelText("Color commentator volume")).toHaveValue("0.5");
  expect(speak).toHaveBeenCalledTimes(2);
});

it("falls back on missing devices, rejects invalid volumes and explains preview failures", () => {
  localStorage.setItem("commentaryLevel:analyst", "-0.1");
  localStorage.setItem("commentaryVoice:lead", JSON.stringify("Missing"));
  render(<Panel />);
  expect(screen.getByLabelText("Color commentator volume")).toHaveValue("1");
  expect(screen.getByLabelText("Play-by-play voice")).toHaveValue("");
  speak.mockImplementationOnce(() => {
    throw new Error("denied");
  });
  fireEvent.click(screen.getByLabelText("Preview play-by-play"));
  expect(screen.getByText(/preview unavailable/i)).toHaveAttribute("role", "status");
});
