import { expect, it } from "vitest";

import { createLook } from "./mascots/look";
import { nameHash } from "./nameHash";

// If this fails, the logos of teams that people already have would change. Don't update the numbers.
it("never changes, because it decides the logos of existing teams", () => {
  const team = { id: "ct_1", city: "Pomona", nickname: "Maurices" };
  const { chance } = createLook({ ...team, colors: { primary: "#111111", secondary: "#eeeeee" } });
  expect([nameHash(""), nameHash("BOISE FOXES"), chance("pose")]).toMatchInlineSnapshot(`
    [
      0.1684752767905593,
      0.3064783406443894,
      0.9633696682285517,
    ]
  `);
});
