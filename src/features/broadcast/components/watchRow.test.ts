import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { announcerChoice, useBroadcastSettings } from "./settings";
import { watchRow } from "./watchRow";

const setUp = (pictureProblem: string | null = null) => {
  const onSeated = vi.fn();
  const onEyes = vi.fn();
  const { result } = renderHook(() => useBroadcastSettings());
  const row = () => {
    const [settings, onChange] = result.current;
    return watchRow({ settings, onChange, pictureProblem, onSeated, onEyes });
  };
  const saved = () => {
    const [settings] = result.current;
    return [settings.watching, announcerChoice(settings)];
  };
  return { row, saved, onSeated, onEyes, choose: (way: string) => act(() => row().onChange(way)) };
};

describe("where to watch from", () => {
  beforeEach(() => localStorage.clear());

  it("starts on television and brings the sound that belongs to each way", () => {
    const { row, saved, choose } = setUp();
    expect(row().value).toBe("tv");
    choose("radio");
    expect(saved()).toEqual(["radio", "radio"]);
    choose("seat");
    expect(saved()).toEqual(["seat", "off"]);
    choose("tv");
    expect(saved()).toEqual(["tv", "television"]);
  });

  it("remembers the announcers that each way was left with", () => {
    localStorage.setItem("broadcastSettings", JSON.stringify({ muted: { booth: true } }));
    const { saved, choose } = setUp();
    choose("radio");
    expect(saved()).toEqual(["radio", "radio"]);
    choose("tv");
    expect(saved()).toEqual(["tv", "off"]);
  });

  it("goes on to picking a seat, only for a seat", () => {
    const { choose, onSeated } = setUp();
    choose("radio");
    expect(onSeated).not.toHaveBeenCalled();
    choose("seat");
    expect(onSeated).toHaveBeenCalledOnce();
  });

  it("goes on to picking a person, with the sounds of the park alone", () => {
    const { choose, saved, onEyes, onSeated } = setUp();
    choose("eyes");
    expect(onEyes).toHaveBeenCalledOnce();
    expect(onSeated).not.toHaveBeenCalled();
    expect(saved()).toEqual(["eyes", "off"]);
  });

  it("offers only radio where 3D cannot run, and says why", () => {
    const { row } = setUp("No WebGL 2 here.");
    expect(row().options.map(({ value }) => value)).toEqual(["radio"]);
    expect(row().note).toBe("No WebGL 2 here.");
  });
});
