import { describe, expect, it } from "vitest";

import { CHARACTERS } from "./characters";
import { chooseMascot, mascotIdOf } from "./chooseMascot";
import { BASEBALL_ITEMS, FOODS } from "./foods/foods";
import { POSES } from "./poses/poses";

const keyOf = <Entry>(
  entries: Readonly<Record<string, Entry>>,
  wanted: (entry: Entry) => boolean,
) => Object.keys(entries).find((key) => wanted(entries[key]));

/** The choice in words, such as "food donut juggler". */
const describeChoice = (city: string, nickname: string, mascot?: string): string => {
  const colors = { primary: "#1757a6", secondary: "#f0b323" };
  const choice = chooseMascot({ id: "ct_1", city, nickname, colors, mascot });
  if (choice.type === "character") {
    return `character ${keyOf(CHARACTERS, (entry) => entry === choice.character)}`;
  }
  const food = keyOf({ ...FOODS, ...BASEBALL_ITEMS }, (entry) => entry.food === choice.food);
  const pose = keyOf(POSES, (entry) => entry.pose === choice.pose);
  return [choice.type, food, pose].filter(Boolean).join(" ");
};

describe("chooseMascot", () => {
  it.each([
    ["Pomona", "Bears", "character bear"],
    ["Pomona", "Wolves", "character wolf"],
    ["Pomona", "Grizzlies", "character grizzly"],
    ["Pomona", "Foxes", "character fox"],
    ["Pomona", "Moose", "character moose"],
    ["Pomona", "Gulls", "character seagull"],
    ["Pomona", "Dynamo", "character gear"],
    ["Pomona", "Voyagers", "character astronaut"],
    ["Pomona", "KNIGHTS!", "character knight"],
    ["Pomona", "Dogs", "character hound"],
    ["Pomona", "Hot Dogs", "food hotdog"],
    ["Hot Dog", "Jugglers", "food hotdog juggler"],
    ["Pomona", "Tomatoes", "food tomato"],
    ["Pickle", "Jugglers", "food pickle juggler"],
    ["Donut", "Twirllers", "food donut twirler"],
    ["Taco", "Maurices", "food taco"],
    ["Pomona", "Jugglers", "food ball juggler"],
    ["Pomona", "Maurices", "baseball"],
    ["", "", "baseball"],
  ])("gives the %s %s the right mascot (%#)", (city, nickname, expected) => {
    expect(describeChoice(city, nickname)).toBe(expected);
  });

  it("lets the last word decide, and the nickname before the city", () => {
    expect(describeChoice("", "Bear Hawks")).toBe("character hawk");
    expect(describeChoice("Taco", "Hawks")).toBe("character hawk");
    expect(describeChoice("Eagle", "Maurices")).toBe("character eagle");
  });

  it("prefers a picked mascot to the name", () => {
    expect(describeChoice("Taco", "Hawks", "pickle")).toBe("food pickle");
    expect(describeChoice("Taco", "Jugglers", "rocket")).toBe("character rocket");
  });

  it("keeps the pose of the nickname for a picked food or baseball item", () => {
    expect(describeChoice("Pomona", "Jugglers", "donut")).toBe("food donut juggler");
    expect(describeChoice("Pomona", "Jugglers", "plate")).toBe("baseball plate juggler");
    expect(describeChoice("Pomona", "Maurices", "bat")).toBe("baseball bat");
  });

  it("gives an automatically random baseball mascot a stable id", () => {
    const team = {
      id: "ct_1",
      city: "Pomona",
      nickname: "Maurices",
      colors: { primary: "#1757a6", secondary: "#f0b323" },
    };
    expect(["ball", "bat", "plate"]).toContain(mascotIdOf(team));
    expect(mascotIdOf(team)).toBe(mascotIdOf(team));
  });

  it.each(["unicorn", "", "constructor", "__proto__"])("ignores the unknown pick %j", (mascot) => {
    expect(describeChoice("Pomona", "Hawks", mascot)).toBe("character hawk");
  });

  it("gives every name word to only one mascot or pose", () => {
    const words = [CHARACTERS, FOODS, BASEBALL_ITEMS, POSES].flatMap((entries) =>
      Object.values(entries).flatMap((entry) => entry.words),
    );
    expect(words.filter((word, index) => words.indexOf(word) !== index)).toEqual([]);
  });
});
