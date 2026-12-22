/** What play.mjs and film.mjs have in common. */
import { createRequire } from "node:module";
import path from "node:path";

export const text = (value) => ({ type: "string", default: value });
export const isPositive = (value) => Number(value) > 0;

/** Prints what is wrong with the options, then how to use them, and stops. */
export function stopFor(what, usage) {
  console.log(`${what}\n\n${usage}`);
  process.exit(1);
}

/** Opens the exhibition setup page and waits until its teams are there to choose from. */
export async function openSetup(page, url, seed) {
  await page.goto(new URL("/exhibition/new", url).href);
  await page.getByTestId("play-ball-button").waitFor({ timeout: 60_000 });
  await page.waitForFunction(
    () => document.querySelector('[data-testid="new-game-custom-away-team-select"]')?.value,
    null,
    { timeout: 30_000 },
  );
  // The page's own address does not carry the seed over.
  await page.getByTestId("seed-input").fill(seed);
}

/** The repository's own Playwright, or the machine's when the repository's browser is not installed. */
export function loadPlaywright() {
  const repository = () =>
    createRequire(path.join(process.cwd(), "package.json"))("@playwright/test");
  if (process.env.CHROMIUM_PATH) return repository();
  try {
    return createRequire("/")("playwright");
  } catch {
    return repository();
  }
}
