import { renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { useFrameField } from "./useFrameField";

afterEach(() => vi.unstubAllGlobals());

function loadField() {
  vi.stubGlobal("innerWidth", 320);
  vi.stubGlobal("innerHeight", 568);
  vi.stubGlobal("scrollY", 0);
  const field = document.createElement("div");
  field.getBoundingClientRect = () => new DOMRect(0, 350, 320, 394);
  const scroll = vi.spyOn(field, "scrollIntoView");
  const viewport = { current: field };
  const { rerender } = renderHook(useFrameField, {
    initialProps: { viewport, ready: false, hasDecision: false },
  });
  return {
    scroll,
    ready: (hasDecision = false) => rerender({ viewport, ready: true, hasDecision }),
  };
}

it("frames the newly loaded mobile camera once, without taking focus", () => {
  const { scroll, ready } = loadField();
  expect(scroll).not.toHaveBeenCalled();
  ready();
  ready(true);
  ready();
  expect(scroll).toHaveBeenCalledExactlyOnceWith({ block: "nearest" });
});

it("leaves the user in the log if they scrolled during loading", () => {
  const { scroll, ready } = loadField();
  vi.stubGlobal("scrollY", 335);
  ready();
  expect(scroll).not.toHaveBeenCalled();
});

it("never scrolls an active decision away, including when it resolves", () => {
  const { scroll, ready } = loadField();
  ready(true);
  ready();
  expect(scroll).not.toHaveBeenCalled();
});
