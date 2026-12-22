#!/usr/bin/env node
/**
 * Plays a real exhibition game in a browser, the way a person would see it, and keeps the evidence.
 *
 *   node .agents/skills/blipit-game-review/scripts/play.mjs --url http://127.0.0.1:5173 \
 *     --out /tmp/review --screen phone --manage --innings 9
 *
 * Writes screenshots, the play-by-play (log.txt), the box score and report.json to `--out`.
 * It answers manager decisions and reports page errors, sideways scrolling, controls that cannot be
 * reached, a game that stops moving, and a line score that does not add up. It judges nothing else.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { parseArgs } from "node:util";

const USAGE = `Options:
  --url      where the app runs (default http://127.0.0.1:5173)
  --out      folder for the evidence (default game-review)
  --screen   phone | small-phone | phone-wide | tablet | desktop (default phone)
  --view     classic | 3d (default classic)
  --speed    slow | normal | fast | instant (default fast; 3D uses its own Fast pacing)
  --manage   manage the home team and answer every decision
  --innings  stop once this many innings are done (default: play to the end)
  --seed     same seed and teams, same game (default review-1)
  --minutes  give up after this long (default 10)`;

const text = (value) => ({ type: "string", default: value });
const { values: opts } = parseArgs({
  options: {
    url: text("http://127.0.0.1:5173"),
    out: text("game-review"),
    screen: text("phone"),
    view: text("classic"),
    speed: text("fast"),
    seed: text("review-1"),
    minutes: text("10"),
    innings: { type: "string" },
    manage: { type: "boolean", default: false },
    help: { type: "boolean", default: false },
  },
});
const SCREENS = {
  phone: { width: 393, height: 852, touch: true },
  "small-phone": { width: 360, height: 640, touch: true },
  "phone-wide": { width: 852, height: 393, touch: true },
  tablet: { width: 820, height: 1180, touch: true },
  desktop: { width: 1440, height: 900, touch: false },
};
const SPEEDS = { slow: 1200, normal: 700, fast: 150, instant: 0 };
const screen = SCREENS[opts.screen];
if (opts.help || !screen || !(opts.speed in SPEEDS) || !["classic", "3d"].includes(opts.view)) {
  console.log(USAGE);
  process.exit(opts.help ? 0 : 1);
}
const in3D = opts.view === "3d";
const STUCK_AFTER_MS = in3D ? 180_000 : 30_000;
const MAX_ROUTINE_SHOTS = 24;

const { chromium } = loadPlaywright();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: in3D ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : [],
});
const context = await browser.newContext({
  viewport: { width: screen.width, height: screen.height },
  isMobile: screen.touch,
  hasTouch: screen.touch,
});
const page = await context.newPage();
const report = {
  ...opts,
  finished: false,
  stoppedAsAsked: false,
  reachedInning: 0,
  problems: [],
  decisions: [],
  shots: [],
};
const problem = (what) => {
  if (!report.problems.includes(what)) report.problems.push(what);
};
page.on("pageerror", (error) => problem(`Page error: ${error.message.slice(0, 300)}`));
page.on("console", (message) => {
  if (message.type() === "error") problem(`Console error: ${message.text().slice(0, 300)}`);
});

mkdirSync(opts.out, { recursive: true });
const shoot = async (name) => {
  const file = `${String(report.shots.length).padStart(2, "0")}-${name}.png`;
  await page.screenshot({ path: path.join(opts.out, file), timeout: 120_000 });
  report.shots.push(file);
};

await page.addInitScript(
  ([speed, view]) => {
    const once = (key, value) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
    };
    once("speed", String(speed));
    once("alertVolume", "0");
    once("announcementVolume", "0");
    if (view === "3d") {
      once("gameView", JSON.stringify("broadcast"));
      once("broadcastSettings", JSON.stringify({ quality: "low", pacing: "fast" }));
    }
  },
  [SPEEDS[opts.speed], opts.view],
);

let lines = [];
const started = Date.now();
try {
  await page.goto(`${opts.url}/exhibition/new`);
  const playBall = page.getByTestId("play-ball-button");
  await playBall.waitFor({ timeout: 60_000 });
  await page.waitForFunction(
    () => document.querySelector('[data-testid="new-game-custom-away-team-select"]')?.value,
    null,
    { timeout: 30_000 },
  );
  await page.getByTestId("seed-input").fill(opts.seed);
  if (opts.manage) await page.locator('input[name="managed"][value="1"]').check();
  await shoot("setup");
  await playBall.click();
  await page
    .locator('[data-testid="scoreboard"], [data-testid="broadcast-stage"][data-ready="true"]')
    .first()
    .waitFor({ timeout: 180_000 });
  await shoot("first-look");
  await watch();
  lines = await readLog();
} catch (error) {
  problem(`Could not go on: ${error.message.split("\n")[0]}`);
  await shoot("where-it-stopped").catch(() => {});
}
report.seconds = Math.round((Date.now() - started) / 1000);
writeFileSync(path.join(opts.out, "log.txt"), `${lines.join("\n")}\n`);
writeFileSync(path.join(opts.out, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
await browser.close();

const ending = report.finished
  ? "Finished"
  : report.stoppedAsAsked
    ? "Stopped as asked"
    : "Did not finish";
console.log(
  `${ending}: inning ${report.reachedInning}, ` +
    `${report.decisions.length} decisions, ${lines.length} log lines, ${report.seconds} s`,
);
console.log(report.problems.length ? report.problems.join("\n") : "No problems measured");
console.log(`Now look at the ${report.shots.length} screenshots in ${opts.out}`);

async function watch() {
  const deadline = started + Number(opts.minutes) * 60_000;
  let moved = Date.now();
  let last = "";
  let half = "";
  while (Date.now() < deadline) {
    const now = await look();
    for (const what of now.layout) problem(what);
    report.reachedInning = Math.max(report.reachedInning, now.inning);
    if (now.signature !== last) {
      last = now.signature;
      moved = Date.now();
    } else if (Date.now() - moved > STUCK_AFTER_MS) {
      problem(`Nothing changed for ${STUCK_AFTER_MS / 1000} s in inning ${now.inning}`);
      await shoot("stuck");
      return;
    }
    if (now.over) {
      report.finished = true;
      report.lineScore = now.lineScore;
      for (const row of now.lineScore) checkRow(row);
      await shoot("final");
      return;
    }
    if (opts.innings && now.inning > Number(opts.innings)) {
      report.stoppedAsAsked = true;
      await shoot("last-look");
      return;
    }
    if (now.decision) await decide(now.decision);
    else if (now.half !== half && report.shots.length < MAX_ROUTINE_SHOTS) {
      half = now.half;
      await shoot(`inning-${now.half}`);
    }
    await page.waitForTimeout(150);
  }
  problem(`Still playing after ${opts.minutes} minutes, in inning ${report.reachedInning}`);
  await shoot("out-of-time");
}

/** One reading of everything, so the parts belong to the same moment. */
function look() {
  return page.evaluate(() => {
    const find = (id) => document.querySelector(`[data-testid="${id}"]`);
    const shown = (element) => {
      if (!element) return false;
      const box = element.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== "hidden";
    };
    const board = find("scoreboard");
    const bug = find("broadcast-scorebug");
    const words = (bug ?? board)?.textContent ?? "";
    const lineScore = [...(board?.querySelectorAll("tr") ?? [])].map((row) =>
      [...row.children].map((cell) => cell.textContent.trim()),
    );
    // Each side's row gains a number when its half begins.
    const headings = lineScore[0] ?? [];
    const begun = (row = []) =>
      row.filter((cell, column) => /^\d+$/.test(headings[column]) && /^\d+$/.test(cell)).length;
    const [, away, home] = lineScore;
    const inning = Number(find("bug-inning")?.textContent) || begun(away);
    const half = bug ? "" : begun(home) >= inning ? "-bottom" : "-top";
    const panel = find("manager-decision-panel");
    const layout = [];
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth + 1)
      layout.push(`The page scrolls sideways by ${root.scrollWidth - root.clientWidth} px`);
    for (const button of document.querySelectorAll("button, a[href], input, select")) {
      if (!shown(button) || button.closest('[aria-hidden="true"]')) continue;
      const box = button.getBoundingClientRect();
      if (box.right <= innerWidth + 1 && box.left >= -1) continue;
      let scroller = button.parentElement;
      while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowX))
        scroller = scroller.parentElement;
      const name = button.getAttribute("aria-label") ?? button.textContent.trim().slice(0, 40);
      if (!scroller && box.right > 0) layout.push(`Control cut off at the side: ${name}`);
    }
    let decision = null;
    if (shown(panel)) {
      const buttons = [...panel.querySelectorAll("button")].filter((b) => shown(b) && !b.disabled);
      decision = {
        prompt: panel.textContent.trim().slice(0, 160),
        choices: buttons.map((b) => b.textContent.trim()),
        // The middle of a button has to be on screen with nothing over it.
        outOfReach: buttons
          .filter((b) => {
            const box = b.getBoundingClientRect();
            const top = document.elementFromPoint(
              box.left + box.width / 2,
              box.top + box.height / 2,
            );
            return !top || !(b.contains(top) || top.contains(b));
          })
          .map((b) => b.textContent.trim()),
      };
    }
    return {
      signature: `${words}|${decision?.prompt}`,
      half: `${inning}${half}`,
      inning,
      over: shown(find("game-over-banner")) || shown(find("broadcast-final")),
      lineScore,
      layout,
      decision,
    };
  });
}

/** The whole play-by-play, oldest first. It is folded away until someone opens it. */
async function readLog() {
  const open = page.getByRole("button", { name: "Expand play-by-play" });
  if (await open.isVisible()) await open.click();
  return page.evaluate(() =>
    [...document.querySelectorAll("[data-log-index]")]
      .sort((a, b) => a.dataset.logIndex - b.dataset.logIndex)
      .map((entry) => entry.textContent.trim()),
  );
}

/** Answers by pressing what a person would press, taking turns between acting and skipping. */
async function decide({ prompt, choices, outOfReach }) {
  const kind = prompt.split("?")[0].split(":")[0].replace(/\d/g, "#");
  if (!report.decisions.some((seen) => seen.kind === kind)) await shoot("decision");
  if (outOfReach.length)
    problem(`${kind}: buttons off screen or covered: ${outOfReach.join(", ")}`);
  const skip = choices.find((name) => /skip/i.test(name));
  const act = choices.find((name) => name && name !== skip);
  const choice = report.decisions.length % 3 === 2 ? (skip ?? act) : (act ?? skip);
  if (!choice) return;
  const button = page
    .getByTestId("manager-decision-panel")
    .getByRole("button", { name: choice, exact: true })
    .first();
  // The ten-second countdown may answer first, which is not a fault.
  const pressed = await button.click({ timeout: 4_000 }).then(
    () => true,
    () => false,
  );
  if (!pressed && (await button.isVisible())) problem(`Could not press "${choice}"`);
  report.decisions.push({ inning: report.reachedInning, kind, choice, pressed });
}

/** Innings have to add up to the runs column. */
function checkRow(row) {
  const headings = report.lineScore[0];
  const total = headings.indexOf("R");
  if (total < 0 || row === headings) return;
  const sum = row
    .filter((_, column) => /^\d+$/.test(headings[column]))
    .reduce((runs, cell) => runs + (Number(cell) || 0), 0);
  if (sum !== Number(row[total]))
    problem(`Line score does not add up for ${row[0]}: ${sum} by inning, ${row[total]} total`);
}

/** The repository's own Playwright, or the machine's when its browser is not installed. */
function loadPlaywright() {
  for (const from of [path.join(process.cwd(), "package.json"), "/"]) {
    try {
      const found = createRequire(from)(from === "/" ? "playwright" : "@playwright/test");
      if (process.env.CHROMIUM_PATH || from === "/") return found;
    } catch {
      // Try the next place.
    }
  }
  return createRequire(path.join(process.cwd(), "package.json"))("@playwright/test");
}
