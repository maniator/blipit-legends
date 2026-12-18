import { Texture } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { CharacterOptions } from "./types";
import { jerseyName, uniformTexture } from "./uniform";

const options: CharacterOptions = {
  id: "player-id",
  name: "Named Player",
  color: "#123456",
  number: 42,
  role: "runner",
};

afterEach(() => vi.restoreAllMocks());

describe("uniform identity labels", () => {
  it("distinguishes roster indexes from surnames and preserves suffix-aware names", () => {
    expect(jerseyName("Home Player 1")).toBe("HOME PLAYER");
    expect(jerseyName("Away Player 29")).toBe("AWAY PLAYER");
    expect(jerseyName("Max Smith Jr.")).toBe("SMITH");
    expect(jerseyName("Sam Taylor")).toBe("TAYLOR");
    expect(jerseyName("  ")).toBe("");
  });
  it("prints known player names and numbers but never fabricates anonymous runner labels", () => {
    const context = {
      drawImage: vi.fn(),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      stroke: vi.fn(),
      strokeText: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      fillText: vi.fn(),
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as never);
    const source = new Texture(document.createElement("img"));
    uniformTexture(source, options).dispose();
    expect(context.fillText).toHaveBeenCalledWith("PLAYER", 275, 67, 86);
    expect(context.fillText).toHaveBeenCalledWith("42", 275, 133, 70);
    context.fillText.mockClear();
    uniformTexture(source, { ...options, name: "Home Player 1", number: 3 }).dispose();
    expect(context.fillText).toHaveBeenCalledWith("HOME PLAYER", 275, 67, 86);
    expect(context.fillText).toHaveBeenCalledWith("3", 275, 133, 70);
    expect(context.fillText).not.toHaveBeenCalledWith("1", 275, 67, 86);
    context.fillText.mockClear();
    uniformTexture(source, { ...options, anonymous: true }).dispose();
    expect(context.fillText).not.toHaveBeenCalled();
    source.dispose();
  });
  it("keeps the team shirt and varies the trousers between home and road", () => {
    const paints: string[] = [];
    const context = {
      set fillStyle(color: string) {
        paints.push(color);
      },
      drawImage: vi.fn(),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      stroke: vi.fn(),
      strokeText: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      fillText: vi.fn(),
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as never);
    const source = new Texture(document.createElement("img"));
    uniformTexture(source, { ...options, home: true }).dispose();
    expect(paints.slice(0, 2)).toEqual(["#123456", "#f6f3ec"]);
    paints.length = 0;
    uniformTexture(source, { ...options, home: false }).dispose();
    expect(paints.slice(0, 2)).toEqual(["#123456", "#bfc7cd"]);
    source.dispose();
  });
});
