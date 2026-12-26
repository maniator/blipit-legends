#!/usr/bin/env node
/**
 * Plays a real exhibition game in a browser, the way a person would see it, and keeps the evidence.
 *
 *   node .agents/skills/blipit-game-review/scripts/play.mjs --url http://127.0.0.1:5199 \
 *     --out /tmp/review --screen phone --manage --innings 9
 *
 * Writes screenshots, the play-by-play (log.txt), the line score and report.json to `--out`.
 * It answers manager decisions and reports page errors, sideways scrolling, controls cut off at
 * the side, decision buttons that cannot be reached, a game that stops moving, and a line score that does not add up. It judges nothing else.
 */
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

import { isPositive, loadPlaywright, openSetup, stopFor, text } from "./shared.mjs";

const USAGE = `Options:
  --url      where the app runs (default http://127.0.0.1:5199)
  --out      new or empty folder for the evidence (default game-review in the temp folder)
  --screen   phone | small-phone | phone-wide | tablet | desktop (default phone)
  --view     classic | 3d (default classic)
  --speed    slow | normal | fast | instant (default fast; 3D uses its own Fast pacing)
  --manage   manage the home team and answer every decision
  --innings  stop once this many innings are done (default: play to the end)
  --seed     same seed and teams, same game when nobody manages (default review-1)
  --minutes  give up after this long (default 10, or 60 in 3D)`;

const { values: opts } = parseArgs({
  options: {
    url: text("http://127.0.0.1:5199"),
    out: text(path.join(tmpdir(), "game-review")),
    screen: text("phone"),
    view: text("classic"),
    speed: text("fast"),
    seed: text("review-1"),
    minutes: { type: "string" },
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
if (opts.help) {
  console.log(USAGE);
  process.exit(0);
}
if (!screen) stopFor(`Unknown --screen ${opts.screen}`, USAGE);
if (!(opts.speed in SPEEDS)) stopFor(`Unknown --speed ${opts.speed}`, USAGE);
if (!["classic", "3d"].includes(opts.view)) stopFor(`Unknown --view ${opts.view}`, USAGE);
const in3D = opts.view === "3d";
opts.minutes ??= in3D ? "60" : "10";
if (!isPositive(opts.minutes)) stopFor("--minutes has to be a number above 0", USAGE);
if (opts.innings && !isPositive(opts.innings))
  stopFor("--innings has to be a number above 0", USAGE);
mkdirSync(opts.out, { recursive: true });
// Pictures of an earlier build must not pass for this one.
if (readdirSync(opts.out).length)
  stopFor(`${opts.out} already holds files; use a new --out`, USAGE);
const STUCK_AFTER_MS = in3D ? 180_000 : 30_000;
/** Every half-inning up to the fifteenth. */
const MAX_ROUTINE_SHOTS = 30;
const STAGE = '[data-testid="broadcast-stage"]';

const { chromium } = loadPlaywright();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: in3D ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : [],
});
const context = await browser.newContext({
  viewport: { width: screen.width, height: screen.height },
  isMobile: screen.touch,
  hasTouch: screen.touch,
  // Sharp enough to judge small text. Drawing 3D twice as large in software would take too long.
  deviceScaleFactor: in3D ? 1 : 2,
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
  await openSetup(page, opts.url, opts.seed);
  if (opts.manage) await page.locator('input[name="managed"][value="1"]').check();
  await shoot("setup");
  await page.getByTestId("play-ball-button").click();
  if (in3D) {
    await page
      .locator(STAGE)
      .waitFor({ timeout: 60_000 })
      .catch(() => {
        throw new Error("3D did not open. Does this build have it?");
      });
    await page.locator(`${STAGE}[data-ready="true"]`).waitFor({ timeout: 180_000 });
  } else await page.getByTestId("scoreboard").waitFor({ timeout: 60_000 });
  await shoot("first-look");
  await watch();
} catch (error) {
  problem(`Could not go on: ${error.message.split("\n")[0]}`);
  await shoot("where-it-stopped").catch(() => {});
}
lines = await readLog().catch(() => []);
if (!lines.length) problem("The play-by-play could not be read");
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
if (report.notChecked) console.log(`Not checked: ${report.notChecked}`);
console.log(report.problems.length ? report.problems.join("\n") : "No problems measured");
console.log(`Now look at the ${report.shots.length} screenshots in ${opts.out}`);
if (!report.finished && !report.stoppedAsAsked) process.exitCode = 1;

async function watch() {
  const deadline = started + Number(opts.minutes) * 60_000;
  let moved = Date.now();
  let last = "";
  let half = "";
  let routineShots = 0;
  while (Date.now() < deadline) {
    const now = await look();
    for (const what of now.layout) problem(what);
    if (in3D && !now.inBroadcast) {
      problem(`3D closed by itself in inning ${report.reachedInning}`);
      await shoot("3d-closed");
      return;
    }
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
      if (now.lineScore[0]?.includes("R")) for (const row of now.lineScore) checkRow(row);
      else report.notChecked = "The line score: none on this screen";
      await shoot("final");
      return;
    }
    if (opts.innings && now.inning > Number(opts.innings)) {
      report.stoppedAsAsked = true;
      await shoot("last-look");
      return;
    }
    if (now.decision) await decide(now.decision);
    else if (now.half !== half) {
      half = now.half;
      if (routineShots++ < MAX_ROUTINE_SHOTS) await shoot(`inning-${now.half}`);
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
      while (
        scroller &&
        !(
          /auto|scroll/.test(getComputedStyle(scroller).overflowX) &&
          scroller.scrollWidth > scroller.clientWidth
        )
      )
        scroller = scroller.parentElement;
      const name = button.getAttribute("aria-label") ?? button.textContent.trim().slice(0, 40);
      if (!scroller && box.right > 0) layout.push(`Control cut off at the side: ${name}`);
    }
    let decision = null;
    if (shown(panel)) {
      const buttons = [...panel.querySelectorAll("button")].filter((b) => shown(b) && !b.disabled);
      decision = {
        // Without its countdown, which would make a stuck question look alive.
        prompt: panel.textContent
          .replace(/auto-skip \d+s/, "")
          .trim()
          .slice(0, 160),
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
      inBroadcast: Boolean(find("broadcast-stage")),
      over: shown(find("game-over-banner")) || shown(find("broadcast-final")),
      lineScore,
      layout,
      decision,
    };
  });
}

/** The whole play-by-play, oldest first. Folded away in 3D, and short until asked. */
async function readLog() {
  const details = page.locator('[data-testid="game-details"]:not([open]) > summary');
  if (await details.count()) await details.dispatchEvent("click");
  const every = page.getByRole("button", { name: "Show every pitch" });
  if (await every.isVisible()) await every.click();
  return page.evaluate(() =>
    [...document.querySelectorAll("[data-log-index]")]
      .sort((a, b) => a.dataset.logIndex - b.dataset.logIndex)
      .map((entry) => entry.textContent.trim()),
  );
}

/** Presses the button a person would press, a different one each time the same question comes. */
async function decide({ prompt, choices, outOfReach }) {
  const kind = prompt.split("?")[0].split(":")[0].replace(/\d/g, "#");
  const before = report.decisions.filter((seen) => seen.kind === kind).length;
  if (!before) await shoot("decision");
  if (outOfReach.length)
    problem(`${kind}: buttons covered, or off screen without scrolling: ${outOfReach.join(", ")}`);
  const choice = choices[before % choices.length];
  if (!choice) return;
  const button = page
    .getByTestId("manager-decision-panel")
    .getByRole("button", { name: choice, exact: true })
    .first();
  // The ten-second countdown may answer first. That is only a fault if the same question still waits.
  const pressed = await button.click({ timeout: in3D ? 9_000 : 4_000 }).then(
    () => true,
    () => false,
  );
  if (!pressed && (await look()).decision?.prompt === prompt)
    problem(`Could not press "${choice}"`);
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
