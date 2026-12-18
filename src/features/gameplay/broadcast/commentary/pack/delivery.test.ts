import { expect, it } from "vitest";

import { encodePhones, englishText, trimTake, voiceFor } from "./delivery";

it("adapts US phonemes and pads Kitten's input without losing stress or punctuation", () => {
  expect(encodePhones("ˈA!")).toEqual(BigInt64Array.from([0, 156, 47, 102, 16, 5, 10, 0], BigInt));
  expect(encodePhones("ʧˈænʤ").length).toBeGreaterThan(7);
  expect(encodePhones("bˈAsiz")).toEqual(encodePhones("bˈAsɪz"));
  expect(encodePhones("kˈɑɹl ʧˈO")).toEqual(encodePhones("kˈɑːɹl ʧˈO"));
  expect(encodePhones("kˈɑɹli")).not.toEqual(encodePhones("kˈɑːɹli"));
  expect(() => encodePhones("")).toThrow();
  expect(() => encodePhones("a".repeat(600))).toThrow();
});
it("normalizes accents for the US dictionary and preserves explicit phonetic overrides", () => {
  expect(englishText("José Peña O’Neil")).toBe("Ho-zay Penya O'Neil");
  expect(englishText("Ho-zay Pen-ya")).toBe("Ho-zay Pen-ya");
  expect(englishText("López takes first.")).toBe("Lopez takes first.");
  expect(englishText("Jon faces Cruz. Torres at third.")).toBe(
    "John faces Cruise. Torrez at third.",
  );
  expect(englishText("Jonathan Cruzado")).toBe("Jonathan Cruzado");
  expect(englishText("Ian Brooks faces Adrian.")).toBe("Eean Brooks faces Adrian.");
  expect(englishText("Dana Brooks")).toBe("Dayna Brooks");
  expect(englishText("Joel Moreno. Emilio Romero.")).toBe("Joel Morenno. Emilio Romairo.");
  expect(englishText("Morenos Romerov")).toBe("Morenos Romerov");
});
it("chooses contrasting stock speakers and nudges the cadence with the call", () => {
  const lead = voiceFor({ role: "lead", energy: "calm" });
  const analyst = voiceFor({ role: "analyst", energy: "normal" });
  expect(lead.key).toBe("expr-voice-3-m.npy");
  expect(analyst.key).toMatch(/-f\.npy$/);
  const pa = voiceFor({ role: "lead", energy: "normal", pa: true });
  expect(new Set([lead.key, analyst.key, pa.key]).size).toBe(3);
  const alternateLead = voiceFor({ role: "lead", energy: "normal", pair: "alternate" });
  const alternateAnalyst = voiceFor({ role: "analyst", energy: "normal", pair: "alternate" });
  expect(
    new Set([lead.key, analyst.key, pa.key, alternateLead.key, alternateAnalyst.key]).size,
  ).toBe(5);
  expect(voiceFor({ role: "lead", energy: "normal", pa: true, pair: "alternate" })).toEqual(pa);
  expect(voiceFor({ role: "lead", energy: "excited" }).speed).toBeGreaterThan(lead.speed);
});
it("trims quiet padding while preserving the attack and final consonant", () => {
  const take = new Float32Array(72000);
  take.fill(0.16, 12000, 60000);
  const trimmed = trimTake(take);
  expect(trimmed.length).toBeLessThan(take.length);
  expect(trimmed.indexOf(Math.fround(0.16))).toBeGreaterThan(0);
  expect(trimmed.filter((v) => v > 0)).toHaveLength(48000);
  expect(trimmed.at(-1)).toBe(0);
  expect(() => trimTake(new Float32Array(12000))).toThrow();
});
