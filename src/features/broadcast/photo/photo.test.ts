import type { ScorebugView } from "@feat/broadcast/components/scorebugView";
import { afterEach, describe, expect, it, vi } from "vitest";

import { lensOf, zoomOf } from "./lens";
import { canShare, photoName, sharePhoto, toPhotoFile } from "./photoFile";
import { drawScoreTag, tagBox } from "./scoreTag";

const view = (patch: Partial<ScorebugView> = {}): ScorebugView => ({
  score: [3, 12],
  inning: 9,
  half: 1,
  balls: 3,
  strikes: 2,
  outs: 1,
  bases: [
    { occupied: true, runner: "Al Ortiz" },
    { occupied: false, runner: null },
    { occupied: false, runner: null },
  ],
  batter: "Bo Reyes",
  pitcher: "Cy Lane",
  pitchCount: 88,
  final: false,
  ...patch,
});

const define = (values: Partial<Navigator>) => {
  for (const [key, value] of Object.entries(values))
    Object.defineProperty(navigator, key, { value, configurable: true });
};
afterEach(() => {
  Reflect.deleteProperty(navigator, "share");
  Reflect.deleteProperty(navigator, "canShare");
});

describe("zoom", () => {
  it("survives the trip through the slider at every position", () => {
    for (let zoom = 0; zoom <= 100; zoom++) expect(zoomOf(lensOf(zoom))).toBe(zoom);
  });

  it("stays on the slider for lenses beyond its ends", () => {
    expect(zoomOf(110)).toBe(0);
    expect(zoomOf(0.1)).toBe(100);
  });
});

describe("photo files", () => {
  const at = new Date(2026, 6, 4, 9, 5, 7);

  it("are named after the game and the inning", () => {
    expect(photoName(["Harbor Kites", "St. José  Foxes!"], view(), at)).toBe(
      "harbor-kites-at-st-jose-foxes-bottom-9-090507.jpg",
    );
    expect(photoName(["A", "B"], view({ final: true }), at)).toBe("a-at-b-final-090507.jpg");
    expect(photoName(["東京", "大阪"], view(), at)).toBe("ballgame-bottom-9-090507.jpg");
  });

  it("report a picture the browser could not encode", async () => {
    const canvas = document.createElement("canvas");
    canvas.toBlob = (done) => done(null);
    await expect(toPhotoFile(canvas, "a.jpg")).rejects.toThrow();
    canvas.toBlob = (done, type) => done(new Blob(["x"], { type }));
    expect((await toPhotoFile(canvas, "a.jpg")).type).toBe("image/jpeg");
  });

  it("offer sharing only where a picture can be shared, and treat closing it as a no", async () => {
    const file = new File(["x"], "a.jpg", { type: "image/jpeg" });
    expect(canShare(file)).toBe(false);
    define({ share: vi.fn().mockResolvedValue(undefined), canShare: () => false });
    expect(canShare(file)).toBe(false);
    define({ canShare: () => true });
    expect(canShare(file)).toBe(true);
    expect(await sharePhoto(file)).toBe(true);
    define({ share: vi.fn().mockRejectedValue(new DOMException("closed", "AbortError")) });
    expect(await sharePhoto(file)).toBe(false);
    define({ share: vi.fn().mockRejectedValue(new Error("broken")) });
    await expect(sharePhoto(file)).rejects.toThrow("broken");
  });
});

describe("score tag", () => {
  const paint = (shown: ScorebugView) => {
    const text: string[] = [];
    const context = new Proxy({} as CanvasRenderingContext2D, {
      get: (_, key) => (key === "fillText" ? (value: string) => text.push(value) : () => {}),
      set: () => true,
    });
    const team = { secondary: "#ffffff", home: false };
    drawScoreTag(context, { width: 1920, height: 1080 }, shown, [
      { ...team, abbreviation: "HBK", primary: "#0b5fa5" },
      { ...team, abbreviation: "MSA", primary: "#e4572e", home: true },
    ]);
    return text;
  };

  it("shows the score and the situation, and only the score once it is over", () => {
    expect(paint(view())).toEqual(["HBK", "3", "MSA", "12", "▼ 9", "3-2"]);
    expect(paint(view({ final: true }))).toEqual(["HBK", "3", "MSA", "12", "FINAL"]);
  });

  it("takes a corner of any picture, never most of it", () => {
    for (const [width, height] of [
      [320, 568],
      [844, 390],
      [667, 240],
      [2880, 1620],
    ]) {
      const box = tagBox(width, height, false);
      expect(box.x + box.width).toBeLessThan(width * 0.68);
      expect(box.y + box.height).toBeLessThan(height * 0.3);
    }
  });
});
