import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import {
  type BroadcastSettings,
  CAMERA_OPTIONS,
  chooseAnnouncers,
  DEFAULT_BROADCAST_SETTINGS,
  effectiveVolume,
  nextCamera,
  playsAsRadio,
  sanitizeBroadcastSettings,
  timeOfDayOf,
  useBroadcastSettings,
} from "./settings";

describe("broadcast settings", () => {
  beforeEach(() => localStorage.clear());

  it.each([null, "text", 4, [], { pacing: "warp", volumes: 3, muted: null }])(
    "falls back to defaults for %j",
    (raw) => expect(sanitizeBroadcastSettings(raw)).toEqual(DEFAULT_BROADCAST_SETTINGS),
  );

  it("never plays a game at another time than its own", () => {
    for (const timeOfDay of ["day", "sunset", "night"] as const)
      expect(timeOfDayOf({ timeOfDay: "sunset" }, { timeOfDay })).toBe("sunset");
    // Only an exhibition game saved before games had a time.
    expect(timeOfDayOf({}, { timeOfDay: "night" })).toBe("night");
  });

  it("keeps valid values beside invalid ones", () => {
    const clean = sanitizeBroadcastSettings({
      camera: "wide",
      captions: true,
      volumes: { crowd: 0, music: 9, booth: "loud" },
      muted: { pa: true },
    });
    expect(clean).toMatchObject({ camera: "wide", captions: true, pacing: "realistic" });
    expect(clean.volumes).toEqual({ ...DEFAULT_BROADCAST_SETTINGS.volumes, crowd: 0 });
    expect(effectiveVolume(clean, "pa")).toBe(0);
    expect(effectiveVolume(clean, "music")).toBe(0.6);
  });

  it("keeps a seat that makes sense and forgets one that does not", () => {
    const seat = { section: 4, row: 0.5, place: 1 };
    expect(sanitizeBroadcastSettings({ watching: "seat", seat })).toMatchObject({
      watching: "seat",
      seat,
    });
    for (const broken of [{ ...seat, row: 7 }, { ...seat, section: 1.5 }, { section: 4 }, "front"])
      expect(sanitizeBroadcastSettings({ seat: broken }).seat).toBeNull();
  });

  it("cycles through every camera", () => {
    let camera = CAMERA_OPTIONS[0].value;
    const seen = CAMERA_OPTIONS.map(() => (camera = nextCamera(camera)));
    expect(new Set(seen).size).toBe(CAMERA_OPTIONS.length);
    expect(camera).toBe(CAMERA_OPTIONS[0].value);
  });

  it("persists patches without touching Classic's speed", () => {
    localStorage.setItem("speed", "150");
    const first = renderHook(() => useBroadcastSettings());
    act(() => first.result.current[1]({ pacing: "fast" }));
    first.unmount();
    const { result } = renderHook(() => useBroadcastSettings());
    expect(result.current[0].pacing).toBe("fast");
    expect(localStorage.getItem("speed")).toBe("150");
  });

  it("goes on unseen only for radio with a voice that may speak in the background", () => {
    const radio: BroadcastSettings = { ...DEFAULT_BROADCAST_SETTINGS, commentary: "radio" };
    expect(playsAsRadio(radio, "neural")).toBe(true);
    expect(playsAsRadio(radio, "device")).toBe(false);
    expect(playsAsRadio(radio, "silent")).toBe(false);
    expect(playsAsRadio({ ...radio, pacing: "instant" }, "neural")).toBe(false);
    expect(playsAsRadio(DEFAULT_BROADCAST_SETTINGS, "neural")).toBe(false);
    const off = { ...radio, ...chooseAnnouncers(radio, "off") };
    expect(playsAsRadio(off, "neural")).toBe(false);
  });

  it("goes on behind another app on the radio, whoever talks, but never from a seat", () => {
    const radio = { ...DEFAULT_BROADCAST_SETTINGS, watching: "radio" as const };
    expect(playsAsRadio(radio, "neural")).toBe(true);
    expect(playsAsRadio(radio, "device")).toBe(false);
    const parkOnly = { ...radio, ...chooseAnnouncers(radio, "off") };
    expect(playsAsRadio(parkOnly, "silent")).toBe(true);
    const seat = { ...radio, commentary: "radio" as const, watching: "seat" as const };
    expect(playsAsRadio(seat, "neural")).toBe(false);
  });
});
