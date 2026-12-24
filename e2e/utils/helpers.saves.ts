import { expect, type Page } from "@playwright/test";
import { readFileSync } from "fs";
import path from "path";

import { dispatchClickUntil } from "./helpers.core";
import { seedRxdbDocuments } from "./helpers.flows";

/**
 * Opens the Saves modal by clicking the Saves button.
 */
export async function openSavesModal(page: Page): Promise<void> {
  const savesBtn = page.getByTestId("saves-button");
  const savesModal = page.getByTestId("saves-modal");
  await savesBtn.waitFor({ state: "visible", timeout: 15_000 });
  await dispatchClickUntil(
    savesBtn,
    async () => {
      await expect(savesModal).toBeVisible({ timeout: 2_000 });
    },
    { guard: async () => !(await savesModal.isVisible()) },
  );
}

/**
 * Saves the current game and waits until at least one load button appears.
 */
export async function saveCurrentGame(page: Page): Promise<void> {
  await openSavesModal(page);
  await page.getByTestId("save-game-button").click();
  await expect(page.getByTestId("load-save-button").first()).toBeVisible({ timeout: 10_000 });
}

/**
 * Loads the first save slot visible in the Saves modal.
 */
export async function loadFirstSave(page: Page): Promise<void> {
  await openSavesModal(page);
  await page.getByTestId("load-save-button").first().click();
  await expect(page.getByTestId("saves-modal")).not.toBeVisible({ timeout: 10_000 });
}

/**
 * Loads the save slot whose row contains `name`.
 */
export async function loadSaveByName(page: Page, name: string): Promise<void> {
  await openSavesModal(page);
  const modal = page.getByTestId("saves-modal");
  const row = modal.locator("li").filter({ hasText: name });
  await row.getByTestId("load-save-button").click();
  await expect(page.getByTestId("saves-modal")).not.toBeVisible({ timeout: 10_000 });
}

/**
 * Seeds a game-history fixture directly into local IndexedDB for E2E setup.
 * This is intentionally separate from the removed user-facing JSON transfer UI.
 */
export async function importHistoryFixture(page: Page, fixtureName: string): Promise<void> {
  const fixturePath = path.resolve(__dirname, "../fixtures", fixtureName);
  const { payload } = JSON.parse(readFileSync(fixturePath, "utf8")) as {
    payload: {
      games: Record<string, unknown>[];
      playerGameStats: Record<string, unknown>[];
      pitcherGameStats: Record<string, unknown>[];
    };
  };
  await seedRxdbDocuments(page, "completedGames", 0, payload.games);
  await seedRxdbDocuments(page, "batterGameStats", 0, payload.playerGameStats);
  await seedRxdbDocuments(page, "pitcherGameStats", 0, payload.pitcherGameStats);
}
