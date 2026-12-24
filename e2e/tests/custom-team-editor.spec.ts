/**
 * The team editor: a guide in three steps makes a team, one page changes it, and every player
 * has a screen of their own.
 */
import { expect, type Page, test } from "@playwright/test";

import {
  editTeam,
  goAhead,
  openNewTeam,
  openPlayer,
  openRoster,
  openWholeNewTeam,
  resetAppState,
  saveTeam,
} from "../utils/helpers";

const FIELD_POSITIONS = ["C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"];

const expectNoSidewaysScroll = async (page: Page) =>
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);

test.beforeEach(async ({ page }) => {
  await resetAppState(page);
});

test.describe("The guide for a new team", () => {
  test("goes from the name to the look to the players and saves", async ({ page }) => {
    await openNewTeam(page);
    await page.getByTestId("custom-team-name-input").fill("Otters");
    await expect(page.getByTestId("custom-team-abbreviation-input")).toHaveValue(/^[A-Z]{2,3}$/);
    // Nothing to save yet, so the guide only leads on.
    await expect(page.getByTestId("custom-team-save-button")).toBeHidden();

    await page.getByTestId("custom-team-next-step").click();
    // The first 3D picture can hold the page up for seconds where there is no graphics card.
    await expect(page.getByTestId("team-step-look")).toHaveAttribute("aria-current", "step", {
      timeout: 15_000,
    });
    await expect(page.getByRole("heading", { name: "Colors, jersey and mascot" })).toBeFocused();
    await page.getByTestId("custom-team-next-step").click();
    await expect(page.getByTestId("custom-team-lock-warning")).toBeVisible();

    await page.getByTestId("custom-team-fill-roster-button").click();
    await expect(page.getByTestId("custom-team-open-player")).toHaveCount(18);
    await saveTeam(page);
    await expect(page.getByTestId("team-saved-message")).toContainText("Otters");
    await expect(page.getByTestId("custom-team-list")).toContainText("Otters");
  });

  test("makes the whole team at once, ready to save from the first step", async ({ page }) => {
    await openNewTeam(page);
    const whole = page.getByTestId("custom-team-regenerate-defaults-button");
    await expect(whole).toContainText("Make the whole team for me");
    await whole.click();
    await expect(page.getByTestId("custom-team-abbreviation-input")).toHaveValue(/^.{2,3}$/);
    await page.getByTestId("custom-team-name-input").fill("Auto Filled FC");
    await saveTeam(page);
    await expect(page.getByTestId("custom-team-list")).toContainText("Auto Filled FC");
  });

  test("the browser's Back goes to the step before and keeps what was typed", async ({ page }) => {
    await openNewTeam(page);
    await page.getByTestId("custom-team-name-input").fill("Otters");
    await page.getByTestId("custom-team-next-step").click();
    await expect(page.getByTestId("look-tab-colors")).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId("custom-team-name-input")).toHaveValue("Otters");
  });

  test("lists what is missing, and each line leads to its place", async ({ page }) => {
    await openNewTeam(page);
    await page.getByTestId("custom-team-name-input").fill("Incomplete Team");
    await page.getByTestId("custom-team-abbreviation-input").fill("");
    await openRoster(page);
    await page.getByTestId("custom-team-save-button").click();

    const problems = page.getByTestId("custom-team-editor-error-summary");
    await expect(problems).toBeFocused();
    await expect(problems).toContainText("The lineup is empty");
    await problems.getByRole("button", { name: /short name/i }).click();
    await expect(page.getByTestId("custom-team-abbreviation-input")).toBeFocused({
      timeout: 15_000,
    });
  });

  test("a player added by hand gets the first open position and a screen", async ({ page }) => {
    await openNewTeam(page);
    await openRoster(page);
    await page.getByTestId("custom-team-add-lineup-player-button").click();
    const name = page.getByTestId("custom-team-player-name-input");
    await expect(name).toBeEditable({ timeout: 15_000 });
    await name.fill("Sam Reyes");
    await expect(page.getByTestId("custom-team-player-position-select")).toHaveValue("C");
    await page.getByTestId("custom-team-player-done").click();

    const row = page.getByTestId("custom-team-open-player");
    await expect(row).toContainText("Sam Reyes");
    await expect(row).toBeFocused();
  });
});

test.describe("A saved team's page", () => {
  test("opens each part, and keeps what was saved", async ({ page }) => {
    await openWholeNewTeam(page, "Page Team");
    const short = await page.getByTestId("custom-team-abbreviation-input").inputValue();
    const first = await openPlayer(page);
    const position = await first.getByTestId("custom-team-player-position-select").inputValue();
    const hand = await first.getByTestId("custom-team-player-handedness-select").inputValue();
    expect(FIELD_POSITIONS).toContain(position);
    await saveTeam(page);

    await editTeam(page, "Page Team");
    await page.getByTestId("team-card-name").click();
    await expect(page.getByTestId("custom-team-abbreviation-input")).toHaveValue(short);
    // A saved roster is never replaced by a random one.
    await expect(page.getByTestId("custom-team-regenerate-defaults-button")).toBeHidden();
    await page.getByTestId("team-editor-back").click();
    await page.getByTestId("team-card-look").click();
    await expect(page.getByTestId("look-tab-colors")).toBeVisible();
    await page.getByTestId("team-editor-back").click();

    const saved = await openPlayer(page);
    await expect(saved.getByTestId("custom-team-player-position-select")).toHaveValue(position);
    await expect(saved.getByTestId("custom-team-player-handedness-select")).toHaveValue(hand);
    await expect(saved.getByTestId("locked-contact")).toBeVisible();
  });

  test("asks before changes are thrown away", async ({ page }) => {
    await openWholeNewTeam(page, "Keep Asking");
    await saveTeam(page);
    await editTeam(page, "Keep Asking");
    await page.getByTestId("team-card-name").click();
    await page.getByTestId("custom-team-name-input").fill("Other Name");
    await page.getByTestId("custom-team-cancel-button").click();
    const question = page.getByRole("alertdialog", { name: "Discard your changes?" });
    await question.getByRole("button", { name: "Keep editing" }).click();
    await expect(page.getByTestId("custom-team-name-input")).toHaveValue("Other Name");
    await page.getByTestId("custom-team-cancel-button").click();
    await goAhead(page);
    await expect(page.getByTestId("custom-team-list")).toContainText("Keep Asking");
  });
});

test.describe("A player's screen", () => {
  test("appearance controls fit and do not offer beard sliders", async ({ page }) => {
    await openWholeNewTeam(page);
    const player = await openPlayer(page);
    const appearance = player.getByRole("region", { name: "Appearance and body" });
    const face = appearance.getByRole("group", { name: "Face", exact: true });

    for (const name of ["Goatee", "Full beard", "Scruff"]) {
      await expect(appearance.getByLabel(name, { exact: true })).toHaveCount(0);
    }
    await face.getByRole("button", { name: "Next face" }).click();
    for (const name of ["Goatee", "Full beard", "Scruff"]) {
      await expect(appearance.getByLabel(name, { exact: true })).toHaveCount(0);
    }

    const controls = [
      face.getByRole("button", { name: "Previous face" }),
      face.getByRole("button", { name: "Next face" }),
      ...[
        "Complexion adjustment",
        "Height (feet)",
        "Height (inches)",
        "Build",
        "Muscle definition",
        "High socks",
        "Long sleeves",
        "Batting gloves",
        "Batting gloves color",
        "Shoes",
        "Fielding glove color",
        "Bat color",
      ].map((name) => appearance.getByLabel(name, { exact: true })),
    ];
    for (const control of controls) {
      await expect(control).toBeVisible();
      await expect(control).toBeEnabled();
      const bounds = await control.evaluate((element) => {
        const { left, right, width } = element.getBoundingClientRect();
        return { left, right, width, viewportWidth: window.innerWidth };
      });
      expect(bounds.width).toBeGreaterThan(0);
      expect(bounds.left).toBeGreaterThanOrEqual(0);
      expect(bounds.right).toBeLessThanOrEqual(bounds.viewportWidth);
    }
    await expectNoSidewaysScroll(page);

    const battingGloves = appearance.getByLabel("Batting gloves", { exact: true });
    const wasChecked = await battingGloves.isChecked();
    await battingGloves.setChecked(!wasChecked);
    await expect(battingGloves).toBeChecked({ checked: !wasChecked });
  });

  test("saves a player's appearance and body after a reload", async ({ page }) => {
    await openWholeNewTeam(page, "Appearance Team");
    await saveTeam(page);
    await editTeam(page, "Appearance Team");

    const player = await openPlayer(page);
    const playerName = await player.getByTestId("custom-team-player-name-input").inputValue();
    await expect(player.getByRole("heading", { name: "Appearance and body" })).toBeVisible();

    const face = player.getByRole("group", { name: "Face", exact: true });
    const counter = face.getByRole("status");
    const originalFace = await counter.innerText();
    await face.getByRole("button", { name: "Next face" }).click();
    await expect(counter).not.toHaveText(originalFace);
    const chosenFace = await counter.innerText();

    const build = player.getByLabel("Build");
    const originalBuild = await build.inputValue();
    const chosenBuild = originalBuild === "1" ? "-1" : "1";
    await build.focus();
    await build.press(chosenBuild === "-1" ? "Home" : "End");
    await expect(build).toHaveValue(chosenBuild);

    await player.getByLabel("Height (feet)").fill("6");
    const heightInches = player.getByLabel("Height (inches)");
    await heightInches.fill("4");
    await heightInches.fill("3");
    await saveTeam(page);

    await page.reload();
    await expect(page.getByTestId("custom-team-list")).toContainText("Appearance Team");
    await editTeam(page, "Appearance Team");
    const savedPlayer = await openPlayer(page);
    await expect(savedPlayer.getByTestId("custom-team-player-name-input")).toHaveValue(playerName);
    await expect(savedPlayer.getByRole("heading", { name: "Appearance and body" })).toBeVisible();
    await expect(
      savedPlayer.getByRole("group", { name: "Face", exact: true }).getByRole("status"),
    ).toHaveText(chosenFace);
    await expect(savedPlayer.getByLabel("Build")).toHaveValue(chosenBuild);
    await expect(savedPlayer.getByLabel("Height (feet)")).toHaveValue("6");
    await expect(savedPlayer.getByLabel("Height (inches)")).toHaveValue("3");
  });

  test("offers every position, and readable words for how they bat and throw", async ({ page }) => {
    await openWholeNewTeam(page);
    const hitter = await openPlayer(page);
    const positions = hitter.getByTestId("custom-team-player-position-select").locator("option");
    const values = await positions.evaluateAll((all) =>
      all.map((one) => (one as HTMLOptionElement).value),
    );
    expect(values).toEqual(expect.arrayContaining(FIELD_POSITIONS));
    await expect(hitter.getByLabel("Bats").locator("option")).toHaveText([
      /Right/,
      /Left/,
      /Switch/,
    ]);

    await page.getByTestId("team-editor-back").click();
    const pitcher = await openPlayer(page, { section: "pitchers" });
    await expect(pitcher.getByLabel("Throws")).toBeVisible();
    await expect(pitcher.getByLabel("Bats")).toHaveCount(0);
  });

  test("offers to swap when a position is taken", async ({ page }) => {
    await openWholeNewTeam(page);
    const screen = await openPlayer(page);
    const position = screen.getByTestId("custom-team-player-position-select");
    const mine = await position.inputValue();
    await position.selectOption(mine === "SS" ? "CF" : "SS");
    await expect(screen.getByTestId("custom-team-position-taken")).toBeVisible();
    await screen.getByTestId("custom-team-swap-positions").click();
    await expect(screen.getByTestId("custom-team-position-taken")).toBeHidden();
    await saveTeam(page);
  });

  test("previous and next go through the whole roster", async ({ page }) => {
    await openWholeNewTeam(page);
    await openPlayer(page);
    const name = page.getByTestId("custom-team-player-name-input");
    const first = await name.inputValue();
    await expect(page.getByTestId("previous-player")).toHaveAttribute("aria-disabled", "true");
    await page.getByTestId("next-player").click();
    await expect(name).not.toHaveValue(first);
    await page.getByTestId("previous-player").click();
    await expect(name).toHaveValue(first);
  });
});

for (const [name, viewport] of [
  ["a phone", { width: 393, height: 780 }],
  ["a desktop", { width: 1280, height: 800 }],
] as const)
  test(`the notice of a new version doesn't cover Save on ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/teams/new?_sw_update=1");
    const notice = page.getByTestId("update-banner");
    await expect(notice).toBeVisible();
    const bar = page.getByTestId("custom-team-cancel-button");
    await expect(bar).toBeInViewport({ ratio: 1 });
    // boundingBox waits until the bar stops moving. The 3D picture and the notice
    // keep shifting it, so the wait never ends even when the notice is already clear.
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const button = document.querySelector("[data-testid='custom-team-cancel-button']");
            const below = document.querySelector("[data-testid='update-banner']");
            if (!(button instanceof HTMLElement) || !(below instanceof HTMLElement)) return -1;
            const bar = button.getBoundingClientRect();
            const notice = below.getBoundingClientRect();
            return notice.top - (bar.top + bar.height);
          }),
        { timeout: 15_000 },
      )
      .toBeGreaterThanOrEqual(0);
  });

test.describe("The team editor on a phone", () => {
  test.use({ viewport: { width: 393, height: 659 } });

  test("what has focus is never under the bars", async ({ page }) => {
    await openWholeNewTeam(page);
    await openPlayer(page);
    await page.getByTestId("custom-team-player-name-input").focus();
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press("Tab");
      await expect
        .poll(
          () =>
            page.evaluate(() => {
              const element = document.activeElement as HTMLElement;
              if (!element.closest("[data-testid=custom-team-player-screen]")) return "";
              const done = document.querySelector("[data-testid=custom-team-player-done]") as
                | HTMLElement
                | undefined;
              if (!done) return "";
              const { top, height } = element.getBoundingClientRect();
              const doneTop = done.getBoundingClientRect().top;
              return top + height / 2 < doneTop
                ? ""
                : element.id || element.getAttribute("data-testid") || element.tagName;
            }),
          { timeout: 3_000 },
        )
        .toBe("");
    }
  });

  test("mobile preview actions sit below the picture, clear of the face", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "Run this mobile-viewport geometry check once.");
    await openWholeNewTeam(page);
    let player = await openPlayer(page);
    if ((await player.getByLabel("Position").inputValue()) === "DH") {
      await page.getByTestId("team-editor-back").click();
      player = await openPlayer(page, { at: 1 });
    }
    const model = page.getByTestId("uniform-model");
    if (!(await model.isVisible())) test.skip(true, "This browser has no 3D preview.");
    await expect(model).toHaveAttribute("data-ready", "true", { timeout: 15_000 });

    const picture = model.getByRole("img");
    const pictureBox = await picture.boundingBox();
    expect(pictureBox).not.toBeNull();
    expect(pictureBox!.height).toBeGreaterThan(50);
    const viewport = page.viewportSize()!;

    const faceZoom = model.getByRole("button", { name: "Zoom in on face" });
    const equipment = model.getByRole("button", { name: /^Show (fielding glove|bat)$/ });
    await expect(faceZoom).toBeVisible();
    await expect(equipment).toBeVisible();
    for (const action of [faceZoom, equipment]) {
      const actionBox = await action.boundingBox();
      expect(actionBox).not.toBeNull();
      // The preview controls are below the picture, so they cannot cover the player's face.
      expect(actionBox!.y).toBeGreaterThanOrEqual(pictureBox!.y + pictureBox!.height);
      expect(actionBox!.x).toBeGreaterThanOrEqual(0);
      expect(actionBox!.x + actionBox!.width).toBeLessThanOrEqual(viewport.width);
      expect(actionBox!.y).toBeGreaterThanOrEqual(0);
      expect(actionBox!.y + actionBox!.height).toBeLessThanOrEqual(viewport.height);
    }

    await faceZoom.click();
    await expect(model.getByRole("button", { name: "Zoom out" })).toBeVisible();
    const initialEquipmentAction = await equipment.innerText();
    const nextEquipmentAction =
      initialEquipmentAction === "Show bat" ? "Show fielding glove" : "Show bat";
    await equipment.click();
    await expect(
      model.getByRole("button", { name: nextEquipmentAction, exact: true }),
    ).toBeVisible();
    await expect(model.getByRole("button", { name: "Zoom out" })).toBeVisible();
    await equipment.click();
    await expect(
      model.getByRole("button", { name: initialEquipmentAction, exact: true }),
    ).toBeVisible();
    await expect(model.getByRole("button", { name: "Zoom out" })).toBeVisible();

    const highSocks = player.getByLabel("High socks");
    const longSleeves = player.getByLabel("Long sleeves");
    const battingGloves = player.getByLabel("Batting gloves", { exact: true });
    await expect(highSocks).toBeVisible();
    await expect(longSleeves).toBeVisible();
    await expect(battingGloves).toBeVisible();
    const highSocksBox = await highSocks.boundingBox();
    const longSleevesBox = await longSleeves.boundingBox();
    const battingGlovesBox = await battingGloves.boundingBox();
    expect(highSocksBox).not.toBeNull();
    expect(longSleevesBox).not.toBeNull();
    expect(battingGlovesBox).not.toBeNull();
    expect(Math.abs(highSocksBox!.y - longSleevesBox!.y)).toBeLessThan(2);
    expect(Math.abs(highSocksBox!.x - battingGlovesBox!.x)).toBeLessThan(2);
    expect(longSleevesBox!.x).toBeGreaterThan(highSocksBox!.x);

    // Measure the groups, since wrapped labels can shift the controls within a row.
    const gloveSelect = await player.getByLabel("Batting gloves color").locator("..").boundingBox();
    const shoesSelect = await player.getByLabel("Shoes").locator("..").boundingBox();
    const gloveColor = await player.getByLabel("Fielding glove color").locator("..").boundingBox();
    const batColor = await player.getByLabel("Bat color").locator("..").boundingBox();
    expect(gloveSelect).not.toBeNull();
    expect(shoesSelect).not.toBeNull();
    expect(gloveColor).not.toBeNull();
    expect(batColor).not.toBeNull();
    expect(Math.abs(gloveSelect!.y - shoesSelect!.y)).toBeLessThan(2);
    expect(Math.abs(gloveColor!.y - batColor!.y)).toBeLessThan(2);
    expect(gloveColor!.y).toBeGreaterThanOrEqual(gloveSelect!.y + gloveSelect!.height);
    expect(batColor!.y).toBeGreaterThanOrEqual(shoesSelect!.y + shoesSelect!.height);
    expect(Math.abs(gloveSelect!.x - gloveColor!.x)).toBeLessThan(2);
    expect(Math.abs(shoesSelect!.x - batColor!.x)).toBeLessThan(2);
    expect(shoesSelect!.x).toBeGreaterThan(gloveSelect!.x);
  });

  test("fits the width on every step and on a player's screen", async ({ page }) => {
    await openWholeNewTeam(page);
    await expectNoSidewaysScroll(page);
    await page.getByTestId("custom-team-next-step").click();
    for (const tab of ["colors", "jersey", "mascot"]) {
      await page.getByTestId(`look-tab-${tab}`).click();
      await expectNoSidewaysScroll(page);
    }
    await openRoster(page);
    await expectNoSidewaysScroll(page);
    await openPlayer(page);
    await expect(page.getByTestId("custom-team-player-handedness-select")).toBeVisible();
    await expectNoSidewaysScroll(page);
  });
});

test.describe("Moving players by hand", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("a starter dragged onto the bench trades places with whoever is there", async ({ page }) => {
    await openWholeNewTeam(page);
    const lineup = await openRoster(page);
    const bench = page.getByTestId("custom-team-bench-section");
    const names = "custom-team-open-player";
    const starter = await lineup.getByTestId(names).nth(1).getAttribute("id");
    const from = await lineup
      .getByRole("button", { name: /^Move / })
      .nth(1)
      .boundingBox();
    const to = await bench
      .getByRole("button", { name: /^Move / })
      .nth(2)
      .boundingBox();
    await page.mouse.move(from!.x + 10, from!.y + 10);
    await page.mouse.down();
    await page.mouse.move(to!.x, to!.y, { steps: 8 });
    await page.mouse.move(to!.x + 10, to!.y + 10, { steps: 4 });
    await page.mouse.up();
    await expect(bench.getByTestId(names).nth(2)).toHaveAttribute("id", starter!);
    await expect(lineup.getByTestId(names)).toHaveCount(9);
    await expect(bench.getByTestId(names)).toHaveCount(4);
  });

  test("the keyboard moves a hitter down the batting order", async ({ page }) => {
    await openWholeNewTeam(page);
    const lineup = await openRoster(page);
    const names = lineup.getByTestId("custom-team-open-player");
    const [first, second] = await names.allTextContents();
    const handle = lineup.getByRole("button", { name: /^Move / }).first();
    await handle.focus();
    await page.keyboard.press("Space");
    await expect(handle).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("ArrowDown");
    await expect(page.getByText(/ is over /)).toBeAttached();
    await page.keyboard.press("Space");
    await expect
      .poll(async () => (await names.allTextContents()).slice(0, 2))
      .toEqual([second, first]);
  });
});
