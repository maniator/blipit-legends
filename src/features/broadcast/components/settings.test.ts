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
  useBroadcastSettings,
} from "./settings";

describe("broadcast settings", () => {
  beforeEach(() => localStorage.clear());

  it.each([null, "text", 4, [], { pacing: "warp", volumes: 3, muted: null }])(
    "falls back to defaults for %j",
    (raw) => expect(sanitizeBroadcastSettings(raw)).toEqual(DEFAULT_BROADCAST_SETTINGS),
  );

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
});
