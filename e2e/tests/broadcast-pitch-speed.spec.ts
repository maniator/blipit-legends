/** The speed and kind of every pitch in the 3D score box, in games on the new engine. */
import { expect, test } from "@playwright/test";

import { startGameViaPlayBall } from "../utils/helpers";
import { enter3D, fastForward, SOFTWARE_3D, waitForPicture } from "../utils/helpers.broadcast";

test.use({ launchOptions: SOFTWARE_3D });

for (const [name, width, height] of [
  ["small phone", 320, 640],
  ["phone held sideways", 740, 360],
  ["desktop", 1280, 800],
] as const)
  test(
    `the score box says how hard the pitch was (${name})`,
    { tag: "@desktop-only" },
    async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width, height });
      await page.addInitScript(() => localStorage.setItem("_newEngine", "1"));
      await fastForward(page);
      await enter3D(page, { pacing: "brisk" });
      await startGameViaPlayBall(page, { seed: "speeds" });
      await waitForPicture(page);

      const line = page.getByTestId("bug-pitch");
      await expect(line).toHaveText(/^Last pitch: \d{2,3} mph [A-Z][a-z]+$/, { timeout: 120_000 });
      // One line, whole, inside the score box, which stays in its corner.
      const fits = await line.evaluate((element) => {
        const bug = element.closest("section")!.getBoundingClientRect();
        const box = element.getBoundingClientRect();
        const stage = document
          .querySelector('[data-testid="broadcast-stage"]')!
          .getBoundingClientRect();
        return {
          whole: element.scrollWidth <= element.clientWidth,
          inside: box.right <= bug.right && box.bottom <= bug.bottom,
          oneLine: box.height < 30,
          corner: bug.width < stage.width * 0.6 && bug.bottom < stage.top + stage.height * 0.5,
        };
      });
      expect(fits).toEqual({ whole: true, inside: true, oneLine: true, corner: true });
    },
  );
