import { repositoryPath } from "@blipit/testing/paths";
import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { CLIP_NAMES } from "../clips";
import { planReaction } from "./reactions";

const total = (plan: ReturnType<typeof planReaction>, section: string) =>
  plan.voices.filter((v) => v.section === section).reduce((sum, v) => sum + v.gain, 0);

describe("crowd reactions", () => {
  it("is much louder for the home side", () => {
    expect(total(planReaction("roar", 1, 1), "home")).toBeGreaterThan(
      3 * total(planReaction("roar", 1, 0), "visitors"),
    );
  });

  it("never has the house cheer against itself or boo its own", () => {
    const away = planReaction("cheer", 1, 0).voices.filter((v) => v.section === "home");
    expect(away.every((v) => v.takes[0].startsWith("groan"))).toBe(true);
    expect(total(planReaction("boo", 1, 1), "home")).toBe(0);
  });

  it("gets louder with intensity", () => {
    const gain = (intensity: number) => total(planReaction("cheer", intensity, 1), "home");
    expect(gain(0.2)).toBeLessThan(gain(0.5));
    expect(gain(0.5)).toBeLessThan(gain(1));
  });
});

describe("clip files", () => {
  it("match the list the loader and service worker use", () => {
    const folder = repositoryPath("public/broadcast/audio");
    expect(existsSync(folder)).toBe(true);
    const files = readdirSync(folder).map((file) => file.replace(".mp3", ""));
    expect(files.sort()).toEqual([...CLIP_NAMES].sort());
  });
});
