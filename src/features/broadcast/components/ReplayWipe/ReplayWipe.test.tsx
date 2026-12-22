import * as React from "react";

import type { ClipView } from "@feat/broadcast/director/Director";
import { theme } from "@shared/theme";
import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { expect, it } from "vitest";

import ReplayWipe from ".";

const HOME = { primary: "#0b2a5b", secondary: "#c8102e", home: true, abbreviation: "MSA" };
const clip = (patch: Partial<ClipView>): ClipView => ({
  kind: "auto",
  script: null as never,
  index: 0,
  count: 2,
  cover: "open",
  revealed: false,
  ...patch,
});
const ui = (replayComing: boolean, view: ClipView | null) => (
  <ThemeProvider theme={theme}>
    <ReplayWipe show={{ replayComing, clip: view }} home={HOME} />
  </ThemeProvider>
);
const band = () => screen.queryByTestId("replay-wipe")?.firstElementChild ?? null;

it("covers the cut to a replay and the cut back, and nothing in between", () => {
  const { rerender } = render(ui(false, null));
  expect(band()).toBeNull();
  rerender(ui(true, null));
  expect(band()?.textContent).toBe("MSA");
  rerender(ui(false, clip({ cover: "closed" })));
  expect(band()).not.toBeNull();
  rerender(ui(false, clip({})));
  fireEvent.animationEnd(band()!);
  expect(band()).toBeNull();
  // Between its own clips a replay simply cuts.
  rerender(ui(false, clip({ cover: "closing" })));
  expect(band()).toBeNull();
  rerender(ui(false, clip({ index: 1, cover: "closed" })));
  expect(band()).toBeNull();
  rerender(ui(false, clip({ index: 1, cover: "closing" })));
  expect(band()).not.toBeNull();
  rerender(ui(false, null));
  fireEvent.animationEnd(band()!);
  expect(band()).toBeNull();
});

it("covers every cut from one highlight to the next", () => {
  const { rerender } = render(ui(false, clip({ kind: "highlights", count: 6, cover: "closed" })));
  expect(band()).not.toBeNull();
  rerender(ui(false, clip({ kind: "highlights", count: 6 })));
  fireEvent.animationEnd(band()!);
  expect(band()).toBeNull();
  rerender(ui(false, clip({ kind: "highlights", count: 6, cover: "closing" })));
  expect(band()).not.toBeNull();
  rerender(ui(false, clip({ kind: "highlights", count: 6, index: 1, cover: "closed" })));
  expect(band()).not.toBeNull();
});

it("stays away from replays somebody asked for", () => {
  render(ui(false, clip({ kind: "manual", cover: "closed" })));
  expect(band()).toBeNull();
});
