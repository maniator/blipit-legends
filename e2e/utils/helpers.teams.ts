/** Ways through the team editor: its guide, a team's page and its players' screens. */
import { expect, type Locator, type Page } from "@playwright/test";

import { goAhead } from "./helpers.core";

type RosterSection = "lineup" | "bench" | "pitchers";

/** Opens the guide for a new team from the home screen. */
export const openNewTeam = async (page: Page): Promise<void> => {
  await page.getByTestId("home-manage-teams-button").click();
  await page.getByTestId("manage-teams-create-button").click();
  await expect(page.getByTestId("custom-team-name-input")).toBeVisible({ timeout: 15_000 });
};

/** Opens the guide for a new team and lets the game make the whole team. */
export const openWholeNewTeam = async (page: Page, name?: string): Promise<void> => {
  await openNewTeam(page);
  await page.getByTestId("custom-team-regenerate-defaults-button").click();
  await expect(page.getByTestId("custom-team-name-input")).not.toHaveValue("");
  if (name) await page.getByTestId("custom-team-name-input").fill(name);
};

/** Presses Save. A player's own screen has no such button, so this closes it first. */
export const pressSave = async (page: Page): Promise<void> => {
  const done = page.getByTestId("custom-team-player-done");
  const save = page.getByTestId("custom-team-save-button");
  await expect(done.or(save).first()).toBeVisible();
  if (await done.isVisible()) await done.click();
  await save.click();
  // A new team asks before its ratings are locked. An edit, or a save that
  // still has problems, does not.
  const lock = page.getByRole("alertdialog", { name: "Save and lock the ratings?" });
  const landed = page.getByTestId("team-saved-message");
  const problems = page.getByTestId("custom-team-editor-error-summary");
  await expect(lock.or(landed).or(problems).first()).toBeVisible({ timeout: 15_000 });
  if (await lock.isVisible()) await goAhead(page);
};

/** Saves the team and waits until the list says so. */
export const saveTeam = async (page: Page): Promise<void> => {
  await pressSave(page);
  await expect(page.getByTestId("team-saved-message")).toBeVisible({ timeout: 15_000 });
};

/** Opens a saved team's page from the list of teams. */
export const editTeam = async (page: Page, name: string): Promise<void> => {
  const row = page.getByTestId("custom-team-list-item").filter({ hasText: name });
  await row.getByTestId("custom-team-edit-button").click();
  await expect(page.getByTestId("team-step-name")).toBeVisible({ timeout: 15_000 });
};

/** Shows the lineup, bench and pitchers. A saved team has them on its page where they fit. */
export const openRoster = async (page: Page): Promise<Locator> => {
  const lineup = page.getByTestId("custom-team-lineup-section");
  const step = page.getByTestId("team-step-players");
  const card = page.getByTestId("team-card-lineup");
  const next = page.getByTestId("custom-team-next-step");
  const done = page.getByTestId("custom-team-player-done");

  // On a phone the roster is a card, and it is not there until the editor has painted.
  const arrival = lineup.or(step).or(card).or(next).or(done);
  await expect(arrival.first()).toBeVisible({ timeout: 15_000 });

  const waitAFrame = async () =>
    page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => resolve());
        }),
    );

  if (await lineup.isVisible()) return lineup;

  if (await done.isVisible()) {
    await page.goBack();
    await waitAFrame();
    if (await lineup.isVisible()) return lineup;
  }

  if (await step.isVisible()) {
    await step.click();
  } else if (await card.isVisible()) {
    await card.click();
  } else {
    for (let i = 0; i < 3 && !(await lineup.isVisible()); i++) {
      if (await next.isVisible()) await next.click();
      await waitAFrame();
      if (await step.isVisible()) {
        await step.click();
        break;
      }
    }
  }

  if (!(await lineup.isVisible())) {
    const url = new URL(page.url());
    if (url.searchParams.has("player")) {
      url.searchParams.delete("player");
      url.searchParams.set("part", "players");
      await page.goto(`${url.pathname}${url.search}`);
    }
  }

  // The first 3D picture can hold the page up for seconds where there is no graphics card.
  await expect(lineup).toBeVisible({ timeout: 15_000 });
  return lineup;
};

/** Opens the screen of one player on the list that shows. */
export const openPlayer = async (
  page: Page,
  { section = "lineup", at = 0 }: { section?: RosterSection; at?: number } = {},
): Promise<Locator> => {
  await openRoster(page);
  const screen = page.getByTestId("custom-team-player-screen");
  for (let tries = 0; tries < 3; tries++) {
    const sectionRoot = page.getByTestId(`custom-team-${section}-section`);
    // A phone shows one part of the roster at a time.
    if (!(await sectionRoot.isVisible())) {
      const rosterSwitch = page.getByTestId(`roster-switch-${section}`);
      if (await rosterSwitch.isVisible()) await rosterSwitch.click();
    }
    const row = sectionRoot.getByTestId("custom-team-open-player").nth(at);
    await expect(row).toBeVisible({ timeout: 15_000 });
    await row.scrollIntoViewIfNeeded();
    const playerId = (await row.getAttribute("id"))?.replace("open-player-", "");
    await row.click();
    try {
      if (playerId) {
        await expect
          .poll(() => new URL(page.url()).searchParams.get("player"), {
            timeout: 2_500,
          })
          .toBe(playerId);
      }
      await expect(screen).toBeVisible({ timeout: 2_500 });
      return screen;
    } catch (error) {
      if (tries === 2) throw error;
      await openRoster(page);
    }
  }
  await expect(screen).toBeVisible({ timeout: 15_000 });
  return screen;
};
