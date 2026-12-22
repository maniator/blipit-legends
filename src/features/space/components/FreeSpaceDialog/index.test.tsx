import * as React from "react";

import { theme } from "@shared/theme";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { dismissUnsaved, watchOpening } from "@storage/deviceSpace";

import FreeSpaceDialog from "./index";

/** A file that the browser can't read while the disk is full. */
const UNREADABLE = -1;
/** Cache name to the sizes of its files. */
let kept: Map<string, Map<string, number>>;

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  kept = new Map([
    ["ballgame-booth-voices-index", new Map([["/list", 10]])],
    ["ballgame-booth-voices-3", new Map([["/voice", 80_000_000]])],
    ["ballgame-broadcast-media", new Map([["/park", 9_000_000]])],
    ["workbox-precache", new Map([["/index.html", 5_000_000]])],
  ]);
  vi.stubGlobal("caches", {
    keys: async () => [...kept.keys()],
    has: async (name: string) => kept.has(name),
    delete: async (name: string) => kept.delete(name),
    open: async (name: string) => ({
      keys: async () => [...(kept.get(name)?.keys() ?? [])],
      matchAll: async () =>
        [...(kept.get(name)?.values() ?? [])].map((size) => ({
          headers: new Headers(),
          blob: async () => {
            if (size === UNREADABLE) throw new DOMException("", "NotReadableError");
            return { size };
          },
        })),
      delete: async (file: string) => kept.get(name)?.delete(file),
    }),
  });
});
afterEach(() => {
  dismissUnsaved();
  localStorage.clear();
  delete window.blipitReport;
  vi.unstubAllGlobals();
});

const open = async () => {
  render(
    <ThemeProvider theme={theme}>
      <FreeSpaceDialog onClose={vi.fn()} />
    </ThemeProvider>,
  );
  await act(async () => {});
};

describe("FreeSpaceDialog", () => {
  it("offers what BlipIt can do without, the largest first, and never the app itself", async () => {
    await open();
    const rows = (await screen.findAllByRole("listitem", { hidden: true })).map(
      (row) => row.textContent,
    );
    expect(rows).toEqual([
      expect.stringContaining("Studio voices (80 MB)"),
      expect.stringContaining("3D for offline (9 MB)"),
    ]);
  });

  it("removes the voices for good, and reports it without names", async () => {
    const report = vi.fn();
    window.blipitReport = report as never;
    localStorage.setItem("broadcastSettings", JSON.stringify({ studioVoices: "yes" }));
    await open();
    fireEvent.click(
      await screen.findByRole("button", { name: "Remove Studio voices", hidden: true }),
    );
    expect(await screen.findByText(/freed about 80 MB/)).toBeInTheDocument();
    expect([...kept.keys()]).toEqual([
      "ballgame-booth-voices-index",
      "ballgame-broadcast-media",
      "workbox-precache",
    ]);
    // "yes" would download them again by itself.
    expect(JSON.parse(localStorage.getItem("broadcastSettings")!).studioVoices).toBe("no");
    await vi.waitFor(() =>
      expect(report).toHaveBeenCalledWith("storage_freed", { item: "voices" }, expect.anything()),
    );
  });

  it("still offers a download whose size can't be read", async () => {
    kept = new Map([["ballgame-booth-voices-3", new Map([["/voice", UNREADABLE]])]]);
    await open();
    expect(await screen.findByRole("listitem", { hidden: true })).toHaveTextContent(
      /^Studio voices Your/,
    );
  });

  it("offers a reload when nothing could be opened", async () => {
    const full = new DOMException("", "QuotaExceededError");
    await watchOpening(() => Promise.reject(full)).catch(() => undefined);
    await open();
    expect(screen.getByRole("button", { name: "Reload", hidden: true })).toBeInTheDocument();
    expect(screen.queryByText(/can save again/)).not.toBeInTheDocument();
  });
});
