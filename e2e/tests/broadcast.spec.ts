import { expect, type Page, test } from "@playwright/test";

import { pitchCount } from "../utils/broadcastManager";
import { setFull, useDeviceThatCanFill } from "../utils/deviceSpace";
import {
  enter3D,
  fastForward,
  loadDecision,
  openGameDetails,
  skipIntroductions,
  SOFTWARE_3D,
  stage,
  startGameIn3D,
  startGameViaPlayBall,
  waitForPicture,
} from "../utils/helpers";

/**
 * 3D Broadcast in the real app. The picture is drawn in software here, so these tests check the
 * page around and over it, and Manager Mode, rather than pixels. One browser covers every
 * screen size by resizing, because loading the ballpark is by far the slowest step.
 */
test.use({ launchOptions: SOFTWARE_3D });
test.describe.configure({ timeout: 240_000 });

const SCREENS = [
  ["small phone, upright", 320, 568],
  ["compact phone, upright", 360, 640],
  ["phone, upright", 390, 844],
  ["phone, upright, browser bars showing", 390, 640],
  ["phone, sideways", 844, 390],
  ["phone, sideways, browser bars showing", 915, 250],
  ["narrow phone, sideways, browser bars showing", 667, 240],
  ["small tablet, upright", 744, 1133],
  ["tablet, upright", 820, 1180],
  ["tablet, sideways", 1180, 820],
  ["large tablet, upright", 1024, 1366],
  ["laptop", 1280, 720],
  ["desktop", 1920, 1080],
] as const;

const TOUCH_TARGET = 44;

/** Everything a viewer must be able to press or read, checked against the visible stage. */
const layoutProblems = (page: Page, minTarget: number): Promise<string[]> =>
  page.evaluate((min) => {
    const problems: string[] = [];
    const frame = document.querySelector('[data-testid="broadcast-stage"]')!;
    const box = frame.getBoundingClientRect();
    const inside = (r: DOMRect) =>
      r.left >= box.left - 1 &&
      r.right <= box.right + 1 &&
      r.top >= Math.max(0, box.top) - 1 &&
      r.bottom <= Math.min(innerHeight, box.bottom) + 1;
    if (document.documentElement.scrollWidth > innerWidth) problems.push("page scrolls sideways");
    for (const element of frame.querySelectorAll<HTMLElement>("button, select")) {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      if (!rect.width || style.visibility === "hidden") continue;
      const name = element.getAttribute("aria-label") ?? element.textContent ?? "?";
      if (!inside(rect)) problems.push(`"${name}" is cut off`);
      if (rect.width < min - 0.5 || rect.height < min - 0.5) problems.push(`"${name}" is small`);
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      if (hit !== element && !element.contains(hit)) problems.push(`"${name}" is covered`);
    }
    const bug = frame.querySelector('[data-testid="broadcast-scorebug"]');
    if (!bug || !inside(bug.getBoundingClientRect())) problems.push("scorebug is cut off");
    const timer = [...frame.querySelectorAll('[data-testid="manager-decision-panel"] span')].find(
      (span) => /auto-skip|timer paused/.test(span.textContent ?? ""),
    );
    if (timer && !inside(timer.getBoundingClientRect())) problems.push("timer is cut off");
    return problems;
  }, minTarget);

const expectGoodLayouts = async (page: Page): Promise<void> => {
  // Paused, a decision stays up for as long as the checks take.
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  for (const [name, width, height] of SCREENS) {
    await test.step(name, async () => {
      await page.setViewportSize({ width, height });
      await expect.poll(() => layoutProblems(page, TOUCH_TARGET)).toEqual([]);
      await expect(page.getByTestId("manager-decision-panel")).toBeInViewport({ ratio: 0.5 });
    });
  }
};

/** Each kind is only up for a few seconds, so the page itself pauses the moment it appears. */
const pauseOn = (page: Page, kinds: string[]): Promise<unknown> =>
  page.addInitScript((waiting) => {
    new MutationObserver(() => {
      const card = document.querySelector<HTMLElement>('[data-testid="broadcast-graphic"]');
      const pause = document.querySelector<HTMLElement>('[aria-label="Pause"]');
      if (!pause || card?.dataset.kind !== waiting[0]) return;
      waiting.shift();
      pause.click();
    }).observe(document, { subtree: true, childList: true, attributes: true });
  }, kinds);

/** Looks at each kind of card `pauseOn` stops at, on every screen, and plays on. */
const expectSlimCards = async (page: Page, kinds: string[]): Promise<void> => {
  const card = page.getByTestId("broadcast-graphic");
  for (const kind of kinds) {
    await expect(card).toHaveAttribute("data-kind", kind, { timeout: 60_000 });
    await expect(page.getByRole("button", { name: "Resume", exact: true })).toBeVisible();
    for (const [name, width, height] of SCREENS) {
      await test.step(`${kind}, ${name}`, async () => {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(300);
        const size = await card.evaluate((element) => {
          const picture = element.closest('[data-testid="broadcast-stage"]')!;
          const bug = picture.querySelector('[data-testid="broadcast-scorebug"]')!;
          const [box, frame, corner] = [element, picture, bug].map((e) =>
            e.getBoundingClientRect(),
          );
          return {
            height: box.height,
            inside: box.left >= frame.left && box.right <= frame.right,
            width: box.width / frame.width,
            collides: corner.bottom > box.top && corner.right > box.left,
            // The card hides what does not fit in it, and its texts end in dots.
            cutOff: [element, ...element.querySelectorAll("strong, span")]
              .filter((e) => e.clientWidth > 1 && e.scrollWidth > e.clientWidth + 1)
              .map((e) => e.textContent),
          };
        });
        const label = JSON.stringify(size);
        expect(size.height, label).toBeLessThanOrEqual(66);
        expect(size.inside, label).toBe(true);
        expect(size.collides, label).toBe(false);
        expect(size.cutOff, label).toEqual([]);
        if (width > 640) expect(size.width, label).toBeLessThanOrEqual(0.52);
      });
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.getByRole("button", { name: "Resume", exact: true }).click();
  }
};

test.describe("3D Broadcast", { tag: "@desktop-only" }, () => {
  test("a pinch-hitter decision fits every screen", async ({ page }) => {
    await enter3D(page);
    await loadDecision(page);
    await expectGoodLayouts(page);
  });

  test("a steal decision fits every screen", async ({ page }) => {
    await enter3D(page);
    await loadDecision(page, "steal");
    await expectGoodLayouts(page);
  });

  test("the picture uses the room each screen has", async ({ page }) => {
    await enter3D(page);
    await loadDecision(page);
    const share = async (width: number, height: number) => {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(300);
      const box = (await stage(page).boundingBox())!;
      return { width: box.width / width, height: box.height / height };
    };
    const sideways = await share(844, 390);
    expect(sideways.width).toBeGreaterThan(0.99);
    expect(sideways.height).toBeGreaterThan(0.8);
    const withBars = await share(915, 250);
    expect(withBars.width).toBeGreaterThan(0.99);
    expect(withBars.height).toBeGreaterThan(0.85);
    expect((await share(390, 844)).width).toBeGreaterThan(0.99);
    expect((await share(820, 1180)).height).toBeGreaterThan(0.5);
    expect((await share(1024, 1366)).height).toBeGreaterThan(0.5);
  });

  test("the free camera's buttons stay clear of the score and the controls on every screen", async ({
    page,
  }) => {
    await enter3D(page, { camera: "free" });
    // The score box grows when the bases are pressed to see who is on.
    await loadDecision(page, "steal");
    await page.keyboard.press("k");
    await page.getByTestId("manager-decision-panel").getByRole("button", { name: "Skip" }).click();
    await page.getByTestId("broadcast-scorebug").getByRole("button").click();
    await expect(page.getByTestId("bug-runners")).toBeVisible();
    await expect(page.getByTestId("broadcast-free-view")).toBeVisible();
    for (const [name, width, height] of SCREENS) {
      await test.step(name, async () => {
        await page.setViewportSize({ width, height });
        const overlaps = () =>
          page.evaluate(() => {
            const box = (id: string) =>
              document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect();
            const bar = box("broadcast-free-view");
            const others = ["broadcast-scorebug", "broadcast-view-actions", "broadcast-transport"];
            const touching = others.filter((id) => {
              const other = box(id);
              return (
                bar.left < other.right &&
                other.left < bar.right &&
                bar.top < other.bottom &&
                other.top < bar.bottom
              );
            });
            const inside = bar.left >= 0 && bar.right <= box("broadcast-stage").right;
            return inside ? touching : [...touching, "edge"];
          });
        await expect.poll(overlaps).toEqual([]);
      });
    }
  });

  test("the page scrolls to everything outside the picture", async ({ page }) => {
    await enter3D(page);
    await loadDecision(page);
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    for (const [width, height] of [
      [915, 250],
      [667, 240],
      [360, 560],
      [1000, 560],
    ]) {
      await page.setViewportSize({ width, height });
      // A wheel over the picture itself, where most swipes start.
      const box = (await stage(page).boundingBox())!;
      await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.6);
      const stats = page.getByTestId("log-panel").getByText("Stats and play-by-play").first();
      // The question under the pointer can be taller than its place. Then it scrolls to its end
      // first, and the page with the next swipe.
      await expect(async () => {
        await page.mouse.wheel(0, 5000);
        await expect(stats).toBeInViewport({ timeout: 1000 });
      }).toPass({ timeout: 10_000 });
      await expect(async () => {
        await page.mouse.wheel(0, -5000);
        const settings = page.getByRole("button", { name: "Broadcast settings" });
        await expect(settings).toBeInViewport({ ratio: 1, timeout: 1000 });
      }).toPass({ timeout: 10_000 });
      await page.getByTestId("back-to-home-button").scrollIntoViewIfNeeded();
      await expect(page.getByTestId("back-to-home-button")).toBeInViewport({ ratio: 1 });
      await page.mouse.wheel(0, -5000);
    }
  });

  test("a decision can be answered in full screen", async ({ page }) => {
    await enter3D(page);
    await loadDecision(page);
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await page.getByRole("button", { name: "Full screen" }).click();
    await expect(page.getByRole("button", { name: "Exit full screen" })).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const box = document
            .querySelector('[data-testid="broadcast-stage"]')!
            .getBoundingClientRect();
          return [box.x, box.y, box.width - innerWidth, box.height - innerHeight];
        }),
      )
      .toEqual([0, 0, 0, 0]);
    expect(await layoutProblems(page, TOUCH_TARGET)).toEqual([]);
    await page.getByRole("button", { name: "Send up pinch hitter" }).click();
    await expect(page.getByTestId("manager-decision-panel")).toHaveCount(0);
    // The change is shown like any other play, so it needs the game to be running.
    await page.getByRole("button", { name: "Resume", exact: true }).click();
    await expect(page.getByTestId("broadcast-scorebug")).toContainText("Lee", { timeout: 30_000 });
  });

  test("full screen says when the device is full, and how to make room", async ({ page }) => {
    // As on an iPhone, where the picture fills the page instead. That can be resized.
    await page.addInitScript(() => {
      Object.assign(Element.prototype, { requestFullscreen: undefined });
    });
    await useDeviceThatCanFill(page);
    await enter3D(page);
    await startGameIn3D(page);
    await page.getByRole("button", { name: "Full screen" }).click();
    await setFull(page, true);
    const tag = page.getByRole("button", { name: "Game not saved: device full" });
    await expect(tag).toBeVisible({ timeout: 60_000 });
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    for (const [name, width, height] of SCREENS) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(300);
      await expect.poll(() => layoutProblems(page, TOUCH_TARGET), { message: name }).toEqual([]);
    }
    await tag.click();
    await expect(page.getByRole("dialog")).toContainText("Free up space");
  });

  test("the clock on a decision stops while a dialog or scrolling hides it", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 640 });
    await enter3D(page);
    await loadDecision(page);
    const panel = page.getByTestId("manager-decision-panel");
    const stopped = panel.getByText("timer paused");
    await expect(panel.getByText(/auto-skip/)).toBeVisible({ timeout: 30_000 });

    await page.getByRole("button", { name: "How to play" }).click();
    await expect(stopped).toBeAttached();
    await page.setViewportSize({ width: 844, height: 390 });
    // Longer than a decision lasts when it can be seen.
    await page.waitForTimeout(12_000);
    await expect(panel).toBeAttached();
    await page.keyboard.press("Escape");

    // Held sideways and with the stats open, the page scrolls the whole decision away.
    await openGameDetails(page);
    await page.mouse.move(200, 200);
    await page.mouse.wheel(0, 5000);
    await expect(stopped).toBeAttached();
    await page.waitForTimeout(12_000);
    await page.mouse.wheel(0, -5000);
    await expect(panel.getByText(/auto-skip/)).toBeInViewport();
  });

  // Two tests, because one would need most of its time limit even on an idle machine.
  for (const [half, screens] of [
    ["smaller", SCREENS.slice(0, 7)],
    ["larger", SCREENS.slice(7)],
  ] as const) {
    test(`the manager panel opens over a waiting decision on the ${half} screens`, async ({
      page,
    }) => {
      await enter3D(page);
      await loadDecision(page);
      const decision = page.getByTestId("manager-decision-panel");
      await expect(decision).toBeVisible();
      await page.getByRole("button", { name: "Pause", exact: true }).click();
      const open = page.getByRole("button", { name: "Manager", exact: true });
      for (const [name, width, height] of screens) {
        await test.step(name, async () => {
          await page.setViewportSize({ width, height });
          await open.click();
          await expect(page.getByTestId("manager-mode-toggle")).toBeInViewport();
          // The smallest screens have to scroll the panel to reach this one.
          const substitution = page.getByRole("button", { name: "Substitution" });
          await substitution.evaluate((button) => button.scrollIntoView({ block: "nearest" }));
          // At the very end of the page, a tenth of a pixel is lost to rounding.
          await expect(substitution).toBeInViewport({ ratio: 0.99 });
          await page.getByRole("button", { name: "Close manager" }).click();
          await expect(decision).toBeInViewport({ ratio: 0.5 });
        });
      }
    });
  }

  test("ways to watch can be chosen on every screen", async ({ page }) => {
    await enter3D(page);
    await startGameIn3D(page);
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    for (const [name, width, height] of SCREENS) {
      await test.step(name, async () => {
        await page.setViewportSize({ width, height });
        await stage(page).getByRole("button", { name: "More", exact: true }).click();
        const from = page.getByRole("combobox", { name: "Watch from" });
        await expect(from).toBeInViewport({ ratio: 1 });
        await from.hover({ trial: true });
        // Nothing to look back on yet, but there to be found.
        const highlights = page.getByRole("button", { name: /^Highlights/ });
        await highlights.scrollIntoViewIfNeeded();
        await expect(highlights).toBeInViewport({ ratio: 1 });
        await expect(highlights).toBeDisabled();
        await page.getByRole("button", { name: "Close more" }).click();
      });
    }
  });

  test("the scorebug keeps to a corner and cards to a slim strip on every screen", async ({
    page,
  }) => {
    await enter3D(page);
    await loadDecision(page);
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await page.getByRole("button", { name: "Send up pinch hitter" }).click();
    const card = page.getByTestId("broadcast-graphic");
    await expect(card).toBeVisible();
    // The most that any card says: an inning summary, then a strikeout with both players.
    const wordings = [
      ["Middle of the 10th", "10 R, 11 H, 3 left on base", ""],
      ["Double play", "", "C. Montgomery-Jones 5.2 IP, 7 H, 3 R, 9 K"],
    ];
    for (const [name, width, height] of SCREENS) {
      await test.step(name, async () => {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(300);
        for (const [title, detail, person] of wordings) {
          const size = await card.evaluate(
            (element, words) => {
              const [headline, people] = element.lastElementChild!.children;
              headline.children[0].textContent = words[0];
              headline.children[1].textContent = words[1];
              (people as HTMLElement).style.display = words[2] ? "" : "none";
              const [role, player] = people.firstElementChild!.children;
              role.textContent = words[2] && "Pitching";
              player.textContent = words[2];
              const picture = element.closest('[data-testid="broadcast-stage"]')!;
              const bug = picture.querySelector('[data-testid="broadcast-scorebug"]')!;
              const [box, frame, corner] = [element, picture, bug].map((e) =>
                e.getBoundingClientRect(),
              );
              return {
                height: box.height,
                clearance: frame.bottom - box.top,
                width: box.width / frame.width,
                bugWidth: corner.width / frame.width,
                collides: corner.bottom > box.top && corner.right > box.left,
              };
            },
            [title, detail, person],
          );
          const label = JSON.stringify(size);
          expect(size.height, label).toBeLessThanOrEqual(64);
          // The controls are up as well, because the game is paused.
          expect(size.clearance, label).toBeLessThanOrEqual(width > 640 ? 150 : 138);
          if (width > 640) expect(size.width, label).toBeLessThanOrEqual(0.36);
          expect(size.bugWidth, label).toBeLessThan(0.6);
          expect(size.collides, label).toBe(false);
        }
      });
    }
  });

  test("the opening title and lineups are slim and readable on every screen", async ({ page }) => {
    await enter3D(page);
    await fastForward(page);
    await pauseOn(page, ["title", "lineup"]);
    // Names of ordinary length, on a game with no pitch thrown yet.
    const surnames = "Walsh Santos Martinez O'Brien Montgomery Nguyen Fernandez McCoy Flores".split(
      " ",
    );
    await loadDecision(page, undefined, {
      isAsked: false,
      editState: (state) => {
        const named = (ids: string[]) =>
          Object.fromEntries(ids.map((id, i) => [id, { nickname: `Leo ${surnames[i]}` }]));
        const [away, home] = state.lineupOrder as string[][];
        Object.assign(state, {
          inning: 1,
          atBat: 0,
          outs: 0,
          balls: 0,
          strikes: 0,
          batterIndex: [0, 0],
          pitcherPitchCount: [0, 0],
          playLog: [],
          playerOverrides: [named(away), named(home)],
        });
      },
    });
    await expectSlimCards(page, ["title", "lineup"]);
  });

  test("the line score and due up are slim and readable in extra innings", async ({ page }) => {
    await enter3D(page);
    await fastForward(page);
    await pauseOn(page, ["inning", "due"]);
    await loadDecision(page, undefined, {
      isAsked: false,
      editState: (state) => {
        const innings = Array.from({ length: 11 }, () => 1);
        Object.assign(state, { inning: 12, outs: 2, strikes: 2 });
        Object.assign(state, { inningRuns: [innings, innings], score: [11, 11] });
      },
    });
    await expectSlimCards(page, ["inning", "due"]);
  });

  test("the final score stays readable after extra innings", async ({ page }) => {
    await enter3D(page);
    for (const inning of [9, 18]) {
      await loadDecision(page, undefined, {
        isAsked: false,
        editState: (state) => {
          const innings = Array.from({ length: inning }, () => 1);
          Object.assign(state, { gameOver: true, atBat: 1, inning });
          Object.assign(state, { inningRuns: [innings, innings], score: [12, 13] });
        },
      });
      const final = page.getByTestId("bug-final");
      await expect(final).toHaveText(inning === 9 ? "FINAL" : `FINAL/${inning}`);
      for (const [name, width, height] of SCREENS) {
        await test.step(`${inning} innings, ${name}`, async () => {
          await page.setViewportSize({ width, height });
          await page.waitForTimeout(300);
          const problems = await final.evaluate((element) => {
            const bug = element.closest('[data-testid="broadcast-scorebug"]')!;
            const textBox = (node: Element): DOMRect => {
              const range = document.createRange();
              range.selectNodeContents(node);
              return range.getBoundingClientRect();
            };
            const [box, label] = [bug.getBoundingClientRect(), textBox(element)];
            const found: string[] = [];
            if (label.right > box.right - 4) found.push("FINAL reaches the edge");
            if (Math.abs(label.top + label.bottom - box.top - box.bottom) > 4)
              found.push("FINAL is not centered between the teams");
            for (const team of [0, 1]) {
              const score = bug.querySelector(`[data-testid="bug-score-${team}"]`)!;
              const gap = label.left - textBox(score).right;
              if (gap < 8) found.push(`score ${team} is ${gap} px from FINAL`);
              const abbreviation = score.previousElementSibling!;
              if (abbreviation.scrollWidth > abbreviation.clientWidth)
                found.push(`team ${team} is cut short`);
            }
            return found;
          });
          expect(problems).toEqual([]);
        });
      }
    }
  });

  test("a decision behind the manager panel is not timed", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await enter3D(page);
    await loadDecision(page);
    const decision = page.getByTestId("manager-decision-panel");
    await expect(decision).toBeVisible();
    await page.getByRole("button", { name: "Manager", exact: true }).click();
    await expect(decision).toBeHidden();
    // Longer than a decision lasts when it can be seen.
    await page.waitForTimeout(12_000);
    await expect(decision).toBeAttached();
    await page.getByRole("button", { name: "Close manager" }).click();
    await expect(decision.getByText(/auto-skip/)).toBeVisible();
    await page.getByRole("button", { name: "Manager", exact: true }).click();
    await page.getByTestId("manager-mode-toggle").uncheck();
    await expect(decision).toHaveCount(0);
  });

  test("a paused game takes several changes in a row", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await enter3D(page);
    await loadDecision(page);
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await page.getByRole("button", { name: "Manager", exact: true }).click();
    const panel = page.getByTestId("substitution-panel");
    const substitute = async (row: number): Promise<string> => {
      await page.getByRole("button", { name: "Substitution" }).click();
      await expect(panel.getByTestId("substitution-wait")).toHaveCount(0);
      await panel.getByLabel("Player to replace").selectOption({ index: row });
      const bench = panel.getByLabel("Bench player to bring in").locator("option:checked");
      const name = (await bench.textContent())!.replace(/ \(.*/, "");
      await panel.getByRole("button", { name: "Sub In" }).click();
      return name;
    };
    const leadoff = await substitute(0);
    await page.getByRole("button", { name: "Substitution" }).click();
    const order = panel.getByLabel("Player to replace").locator("option");
    await expect(order.first()).toContainText(leadoff);
    await panel.getByRole("button", { name: "Close substitution panel" }).click();

    // The third hitter is at the plate, so the scorebug shows this one at once.
    const batter = await substitute(2);
    await expect(page.getByTestId("bug-batter")).toHaveText(batter.split(" ").pop()!);
    await page.getByRole("button", { name: "Close manager" }).click();
    await expect(page.getByRole("button", { name: "Resume", exact: true })).toBeVisible();
  });

  for (const full of [false, true]) {
    test(`a pinch hitter chosen during a pitch bats next${full ? ", in full screen" : ""}`, async ({
      page,
    }) => {
      await enter3D(page);
      await loadDecision(page);
      if (full) await page.getByRole("button", { name: "Full screen" }).click();
      await page.getByRole("button", { name: "Manager", exact: true }).click();
      await page.getByRole("button", { name: "Skip", exact: true }).click();
      // The pitch is on its way, and its result is already decided.
      await expect(
        page.getByRole("button", { name: "Skip to the end of this play" }),
      ).toBeEnabled();
      await page.getByRole("button", { name: "Substitution" }).click();
      const panel = page.getByTestId("substitution-panel");
      const send = panel.getByRole("button", { name: "Sub In" });
      await expect(panel.getByTestId("substitution-wait")).toBeVisible();
      await expect(send).toBeDisabled();
      await expect(send).toBeEnabled({ timeout: 90_000 });

      // The game stands still for as long as the manager needs.
      const batter = page.getByTestId("bug-batter");
      const before = (await batter.textContent())!;
      const balls = page.getByTestId("broadcast-scorebug").getByRole("status");
      const count = await balls.textContent();
      await page.waitForTimeout(6_000);
      await expect(batter).toHaveText(before);
      await expect(balls).toHaveText(count!);

      const replace = panel.getByLabel("Player to replace");
      const order = await replace.locator("option").allTextContents();
      await replace.selectOption({ index: order.findIndex((name) => name.includes(before)) });
      const bench = panel.getByLabel("Bench player to bring in").locator("option:checked");
      const hitter = (await bench.textContent())!.replace(/ \(.*/, "");
      await send.click();
      await expect(batter).toHaveText(hitter.split(" ").pop()!);

      // The change counts from the very next pitch: this trip to the plate is the new hitter's.
      await openGameDetails(page);
      const line = page.getByTestId("log-panel").getByRole("row", { name: hitter });
      await expect(line).toHaveText(/\d/, { timeout: 150_000 });
    });
  }

  test("everything under the picture is one closed line, and plays are read out", async ({
    page,
  }) => {
    await enter3D(page);
    await startGameIn3D(page);
    const details = page.getByTestId("game-details");
    await expect(page.getByText("Stats and play-by-play")).toBeVisible();
    await expect(page.getByTestId("player-stats-panel")).toBeHidden();
    const height = (await details.locator("> summary").boundingBox())!.height;
    expect(height).toBeGreaterThanOrEqual(44);
    await openGameDetails(page);
    await expect(page.getByTestId("player-stats-panel")).toBeVisible();
    const score = details.getByRole("table", { name: "Runs by inning" });
    await expect(score.getByRole("columnheader", { name: "Errors" })).toBeVisible();

    // The words for a screen reader are inside the picture, where full screen keeps them.
    await skipIntroductions(page);
    const spoken = stage(page).getByTestId("play-announcer");
    await expect(spoken).toHaveText(/\w+\./, { timeout: 150_000 });
    const line = (await spoken.textContent())!.split(".")[0];
    await expect(page.getByTestId("play-lines")).toContainText(line);
  });

  test("the controls step aside and come back for touch and keyboard", async ({ page }) => {
    await enter3D(page);
    await startGameIn3D(page);
    // They stay up during the introductions, so that skipping them is easy to find.
    await skipIntroductions(page);
    const controls = page.locator("[data-idle]");
    await expect(controls).toHaveAttribute("data-idle", "true", { timeout: 30_000 });
    await page.keyboard.press("Shift");
    await expect(controls).toHaveAttribute("data-idle", "false");
    await expect(controls).toHaveAttribute("data-idle", "true", { timeout: 30_000 });
    await stage(page).click({ position: { x: 200, y: 250 } });
    await expect(controls).toHaveAttribute("data-idle", "false");
  });

  test.describe("on a touch screen", () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    /** One finger that goes down, wanders and comes up, as the browser itself sees it. */
    const dragPicture = async (page: Page, x: number, y: number): Promise<void> => {
      const client = await page.context().newCDPSession(page);
      const send = (type: "touchStart" | "touchMove" | "touchEnd", dx = 0) =>
        client.send("Input.dispatchTouchEvent", {
          type,
          touchPoints: type === "touchEnd" ? [] : [{ x: x + dx, y }],
        });
      await send("touchStart");
      for (const dx of [15, 35, 60, 80]) await send("touchMove", dx);
      await send("touchEnd");
      // Chrome drops a tap that comes right on top of a flick.
      await page.waitForTimeout(500);
      await client.detach();
    };

    for (const [name, settings] of [
      ["television", { watching: "tv" }],
      ["a stadium seat", { watching: "seat" }],
      ["the free camera", { watching: "tv", camera: "free" }],
    ] as const) {
      test(`a tap on the picture shows or hides the controls: ${name}`, async ({ page }) => {
        await enter3D(page, settings);
        await loadDecision(page);
        const controls = page.locator("[data-idle]");
        const extra = page.getByTestId(
          name === "a stadium seat" ? "broadcast-seat" : "broadcast-transport",
        );
        const box = (await stage(page).boundingBox())!;
        const tap = () => page.touchscreen.tap(box.x + box.width / 2, box.y + 200);

        // A waiting decision stays, whatever is tapped.
        await tap();
        await expect(page.getByTestId("manager-decision-panel")).toBeVisible();
        await expect(controls).toHaveAttribute("data-idle", "false");

        const pause = page.getByRole("button", { name: "Pause", exact: true });
        await pause.tap();
        await page.getByRole("button", { name: "Skip", exact: true }).tap();
        const resume = page.getByRole("button", { name: "Resume", exact: true });
        await expect(resume).toBeVisible();

        await tap();
        await expect(controls).toHaveAttribute("data-idle", "true");
        await expect(controls).toHaveCSS("opacity", "0");
        await expect(extra).toHaveCSS("pointer-events", "none");
        await expect(page.getByTestId("broadcast-scorebug")).toBeVisible();

        // Looking around or scrolling is no tap.
        await dragPicture(page, box.x + 120, box.y + 150);
        await expect(controls).toHaveAttribute("data-idle", "true");
        if (name === "a stadium seat") await expect(extra).toHaveCSS("opacity", "0");

        // A tap where a hidden button is brings the controls back and presses nothing.
        const hidden = (await resume.boundingBox())!;
        await page.touchscreen.tap(hidden.x + hidden.width / 2, hidden.y + hidden.height / 2);
        await expect(controls).toHaveAttribute("data-idle", "false");
        await expect(resume).toBeVisible();
        await dragPicture(page, box.x + 120, box.y + 150);
        await expect(controls).toHaveAttribute("data-idle", "false");
        await resume.tap();
        await expect(pause).toBeVisible();
      });
    }
  });

  test("a click hides the controls until the mouse moves or a key is pressed", async ({ page }) => {
    await enter3D(page);
    await startGameIn3D(page);
    const controls = page.locator("[data-idle]");
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    const box = (await stage(page).boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.waitForTimeout(700);
    await page.mouse.down();
    await page.mouse.up();
    await expect(controls).toHaveAttribute("data-idle", "true");
    await page.mouse.move(x + 60, y);
    await expect(controls).toHaveAttribute("data-idle", "false");
    await page.waitForTimeout(700);
    await page.mouse.down();
    await page.mouse.up();
    await expect(controls).toHaveAttribute("data-idle", "true");
    await page.keyboard.press("Tab");
    await expect(controls).toHaveAttribute("data-idle", "false");
  });

  test("the view can be chosen before the game and changed during it", async ({ page }) => {
    // The one test here that really draws, so a picture that cannot be drawn is noticed.
    await page.addInitScript(() =>
      localStorage.setItem("broadcastSettings", JSON.stringify({ quality: "low" })),
    );
    await startGameViaPlayBall(page);
    await page.getByRole("radio", { name: /3D/ }).check({ force: true });
    await waitForPicture(page);
    await expect(page.getByTestId("scoreboard")).toHaveCount(0);
    await page.getByRole("radio", { name: "Classic" }).check({ force: true });
    await expect(page.getByTestId("scoreboard")).toBeVisible();
    await page.getByTestId("back-to-home-button").click();
    await page.getByTestId("home-new-game-button").click();
    const setup = page.getByTestId("exhibition-setup-page");
    await setup.getByRole("radio", { name: /3D/ }).check({ force: true });
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem("gameView")))
      .toBe('"broadcast"');
  });

  for (const during of ["the game", "loading"]) {
    test(`losing the graphics during ${during} goes on in Classic`, async ({ page }) => {
      await page.addInitScript(() => {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args) {
          const context = Reflect.apply(get, this, args);
          // Only the picture's canvas is on the page; the check for WebGL uses a loose one.
          if (this.isConnected && args[0] === "webgl2") Object.assign(window, { picture: context });
          return context;
        } as typeof get;
      });
      await enter3D(page);
      if (during === "the game") await startGameIn3D(page);
      else await startGameViaPlayBall(page);
      await page.waitForFunction(() => "picture" in window);
      await page.evaluate(() => {
        const { picture } = window as unknown as { picture: WebGL2RenderingContext };
        picture.getExtension("WEBGL_lose_context")!.loseContext();
      });
      await expect(page.getByTestId("scoreboard")).toBeVisible();
      await expect(page.getByText(/3D Broadcast stopped working/)).toBeVisible();
      await page.getByRole("radio", { name: /3D/ }).check({ force: true });
      await waitForPicture(page);
    });
  }

  test("the game waits while nobody can see it, and plays on in Picture-in-Picture", async ({
    page,
  }) => {
    // A headless browser cannot open the real window, so this stands in for it.
    await page.addInitScript(() => {
      let floating: Element | null = null;
      const change = (video: HTMLVideoElement, open: boolean) => {
        floating = open ? video : null;
        const name = open ? "enterpictureinpicture" : "leavepictureinpicture";
        video.dispatchEvent(new Event(name, { bubbles: true }));
      };
      Object.defineProperties(document, {
        pictureInPictureEnabled: { get: () => true },
        pictureInPictureElement: { get: () => floating },
      });
      HTMLVideoElement.prototype.requestPictureInPicture = async function () {
        change(this, true);
        return Object.assign(new EventTarget(), {
          width: 640,
          height: 360,
        }) as PictureInPictureWindow;
      };
      Object.assign(window, { closeWindow: () => change(floating as HTMLVideoElement, false) });
    });
    const setHidden = (hidden: boolean) =>
      page.evaluate((value) => {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => value });
        document.dispatchEvent(new Event("visibilitychange"));
      }, hidden);
    const pitches = () => pitchCount(page);

    await enter3D(page);
    await startGameIn3D(page);
    await skipIntroductions(page);
    await expect.poll(pitches, { timeout: 60_000 }).toBeGreaterThan(0);

    await setHidden(true);
    await page.waitForTimeout(3000);
    const left = await pitches();
    await page.waitForTimeout(12_000);
    expect(await pitches()).toBe(left);

    await setHidden(false);
    // By keyboard, since the controls can step aside again before a slow machine clicks.
    await page.getByTitle(/^Picture-in-Picture/).press("Enter");
    await setHidden(true);
    await expect.poll(pitches, { timeout: 60_000 }).toBeGreaterThan(left);

    await page.evaluate(() => (window as unknown as { closeWindow: () => void }).closeWindow());
    await page.waitForTimeout(3000);
    const closed = await pitches();
    await page.waitForTimeout(10_000);
    expect(await pitches()).toBe(closed);
  });
});
