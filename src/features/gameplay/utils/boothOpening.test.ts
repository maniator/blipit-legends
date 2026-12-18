import { setActivePairing } from "@feat/gameplay/broadcast/commentary/personalities";
import { getBoothStatus, playClip } from "@feat/gameplay/broadcast/commentary/voiceBank";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import {
  callTradition,
  cancelAnnouncements,
  cancelTradition,
  isSpeechPending,
  setAnnouncementVolume,
} from "./announce";

vi.mock("@feat/gameplay/broadcast/commentary/voiceBank", () => ({
  getBoothStatus: vi.fn(),
  playClip: vi.fn(() => () => {}),
  playSamples: vi.fn(),
  availableClip: (name: string) => name,
  volumeBooth: vi.fn(),
}));

const channel = { voice: "", level: 1 };
const speak = vi.mocked(window.speechSynthesis.speak);
beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  setAnnouncementVolume(1, { lead: channel, analyst: channel });
  vi.mocked(getBoothStatus).mockReturnValue("loading");
});
afterEach(() => {
  cancelAnnouncements();
  setActivePairing("classic");
  vi.useRealTimers();
});

it("waits for an opening decode and uses the two matching studio takes", () => {
  callTradition("pregame", true);
  expect(isSpeechPending()).toBe(true);
  vi.advanceTimersByTime(305);
  expect(speak).not.toHaveBeenCalled();
  expect(playClip).not.toHaveBeenCalled();
  vi.mocked(getBoothStatus).mockReturnValue("ready");
  vi.advanceTimersByTime(100);
  expect(vi.mocked(playClip).mock.calls[0]?.[0]).toBe("grant");
  vi.mocked(playClip).mock.calls[0][2]();
  vi.advanceTimersByTime(215);
  expect(vi.mocked(playClip).mock.calls[1]?.[0]).toBe("tess");
  vi.mocked(playClip).mock.calls[1][2]();
  expect(isSpeechPending()).toBe(false);
});

it("never introduces the original pair during a pending alternate or after a skip", () => {
  setActivePairing("alternate");
  callTradition("pregame", true);
  vi.advanceTimersByTime(1001);
  expect(isSpeechPending()).toBe(false);
  expect(playClip).not.toHaveBeenCalled();
  expect(speak).not.toHaveBeenCalled();
  callTradition("pregame");
  cancelTradition();
  vi.mocked(getBoothStatus).mockReturnValue("ready");
  vi.advanceTimersByTime(1300);
  expect(playClip).not.toHaveBeenCalled();
  expect(speak).not.toHaveBeenCalled();
});

it("resolves a newly ready pairing before choosing the opening names", () => {
  callTradition("pregame");
  vi.advanceTimersByTime(300);
  setActivePairing("alternate");
  vi.mocked(getBoothStatus).mockReturnValue("local");
  vi.mocked(playClip).mockReturnValueOnce(undefined);
  vi.advanceTimersByTime(100);
  expect(speak.mock.calls[0]?.[0].text).toMatch(/Miles Reed alongside Dana Brooks/);
  expect(playClip).toHaveBeenCalledOnce();
});

it("drops a stalled decode rather than holding the first pitch or delaying other breaks", () => {
  callTradition("pregame", true);
  vi.advanceTimersByTime(1001);
  expect(isSpeechPending()).toBe(false);
  expect(speak).not.toHaveBeenCalled();
  callTradition("extras");
  expect(playClip).toHaveBeenCalledOnce();
});
