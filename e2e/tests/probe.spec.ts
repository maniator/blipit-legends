import { expect, test } from "@playwright/test";

import { editTeam, openWholeNewTeam, resetAppState, saveTeam } from "../utils/helpers";

/** What a user does at the failing step, with a clock in the page. */
test("probe", async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => {
    const log = { freezes: [] as number[][], pressed: 0, clicked: 0, shown: 0 };
    Object.assign(window, { probe: log });
    let last = performance.now();
    setInterval(() => {
      const now = performance.now();
      if (now - last > 500) log.freezes.push([Math.round(last), Math.round(now - last)]);
      last = now;
    }, 20);
    const at = (kind: "pressed" | "clicked") => (event: Event) => {
      if ((event.target as Element).closest?.('[data-testid="team-card-look"]'))
        log[kind] = Math.round(performance.now());
    };
    addEventListener("mousedown", at("pressed"), true);
    addEventListener("click", at("clicked"), true);
    new MutationObserver(() => {
      if (!log.shown && log.clicked && document.querySelector('[data-testid="ct-color-main"]'))
        log.shown = Math.round(performance.now());
    }).observe(document, { subtree: true, childList: true });
  });
  await resetAppState(page);
  await openWholeNewTeam(page, "Probe Team");
  await page.getByTestId("team-step-look").click();
  await page.getByTestId("ct-color-main").getByRole("radio", { name: "Purple" }).check();
  await saveTeam(page);
  await page.reload();
  await editTeam(page, "Probe Team");
  await page.getByTestId("team-card-look").click();
  const t = Date.now();
  await expect(
    page.getByTestId("ct-color-main").getByRole("radio", { name: "Purple" }),
  ).toBeChecked({ timeout: 90_000 });
  const waited = Date.now() - t;
  const probe = await page.evaluate(() => (window as unknown as { probe: object }).probe);
  console.log(`PROBE waited=${waited} ${JSON.stringify(probe)}`);
});
