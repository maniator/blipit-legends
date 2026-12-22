import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, expect, it, vi } from "vitest";

import type { Reporter } from "./analytics";

const SOURCE = readFileSync(path.resolve(process.cwd(), "public/visits.js"), "utf8").replace(
  /const PROJECT = ".*";/,
  'const PROJECT = "phc_test";',
);
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15";
const EDGE = "Mozilla/5.0 (Windows NT 10.0) Chrome/143.0 Safari/537.36 Edg/143.0";

const STAMP = { version: "1.2.0", sha: "abc1234" };

interface Sent {
  api_key: string;
  event: string;
  distinct_id: string;
  properties: Record<string, unknown>;
}

/** Runs the file as a page of `url` would. */
const visit = (url: string, navigator: object = {}, referrer = "", parent: object = {}) => {
  const isHelp = new URL(url).pathname.startsWith("/help");
  const sendBeacon = vi.fn((_server: string, _body: string) => true);
  const page = { parent } as { parent: object; blipitReport?: Reporter };
  const cookies: string[] = [];
  const document = {
    referrer,
    currentScript: { dataset: { ...STAMP, ...(isHelp && { page: "help" }) } },
    set cookie(cookie: string) {
      cookies.push(cookie);
    },
  };
  new Function("window", "location", "navigator", "document", SOURCE)(
    page,
    new URL(url),
    { userAgent: IPHONE, sendBeacon, ...navigator },
    document,
  );
  const sent = () => sendBeacon.mock.calls.map(([, body]) => JSON.parse(body) as Sent);
  return { page, sendBeacon, sent, cookies };
};

beforeEach(() => localStorage.clear());

it.each([
  ["another address", "https://preview.vercel.app/help/", {}],
  ["Global Privacy Control", "https://blipit.net/help/", { globalPrivacyControl: true }],
  ["Do Not Track", "https://blipit.net/help/", { doNotTrack: "1" }],
  ["an automated browser", "https://blipit.net/help/", { webdriver: true }],
  ["a search engine", "https://blipit.net/help/", { userAgent: "Googlebot/2.1 Chrome/143.0" }],
])("reports nothing for %s", (_why, url, navigator) => {
  const { page, sendBeacon } = visit(url, navigator);
  expect(page.blipitReport).toBeUndefined();
  expect(sendBeacon).not.toHaveBeenCalled();
});

it("sends what happened with the page, the kind of device and a random visit", () => {
  const { page, sendBeacon, sent } = visit(
    "https://blipit.net/teams/ct_1/edit?utm_source=gumlark&utm_campaign=me@example.com",
    {},
    "https://www.example.com/private?name=x",
  );
  expect(sent()).toEqual([]);
  page.blipitReport!("$pageview", {}, "/teams/:teamId/edit");
  page.blipitReport!("game_started", { view: "classic" }, "/teams/:teamId/edit");
  expect(sendBeacon.mock.calls[0][0]).toBe("https://e.gumlark.com/i/v0/e/");
  const [, started] = sent();
  expect(started).toMatchObject({ api_key: "phc_test", event: "game_started" });
  expect(started.distinct_id).toMatch(/^[\da-f]{8}-[\da-f]{4}-7[\da-f]{3}-[89ab][\da-f]{3}-/);
  expect(started.properties).toEqual({
    view: "classic",
    ...STAMP,
    environment: "production",
    $session_id: started.distinct_id,
    $process_person_profile: false,
    $geoip_disable: true,
    $host: "blipit.net",
    $pathname: "/teams/:teamId/edit",
    $current_url: "https://blipit.net/teams/:teamId/edit",
    $referring_domain: "www.example.com",
    $device_type: "Mobile",
    $browser: "Safari",
    $os: "iOS",
    utm_source: "gumlark",
  });
});

it.each([
  [IPHONE, 5, "Mobile", "Safari", "iOS"],
  [MAC, 0, "Desktop", "Safari", "Mac OS X"],
  [MAC, 5, "Tablet", "Safari", "iOS"],
  ["Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148", 5, "Mobile", "Safari", "iOS"],
  [EDGE, 0, "Desktop", "Microsoft Edge", "Windows"],
  ["Mozilla/5.0 (Linux; Android 16) Chrome/143.0 Safari/537.36", 5, "Tablet", "Chrome", "Android"],
])("tells the device from %s with %i touches", (userAgent, maxTouchPoints, type, browser, os) => {
  const { sent } = visit(
    "https://blipit.net/help/",
    { userAgent, maxTouchPoints },
    "https://blipit.net/teams",
  );
  expect(sent()[0].properties).toMatchObject({
    ...STAMP,
    $device_type: type,
    $browser: browser,
    $os: os,
    $referring_domain: "$direct",
  });
});

it("marks what comes from staging", () => {
  const { sent } = visit(
    "https://staging.blipit.net/help/",
    {},
    "https://staging.blipit.net/teams",
  );
  expect(sent()[0].properties).toMatchObject({
    environment: "preview",
    $host: "staging.blipit.net",
    $current_url: "https://staging.blipit.net/help/",
    $referring_domain: "$direct",
  });
});

it("counts a help page by itself, in the visit of the game around it", () => {
  const { page } = visit("https://blipit.net/game");
  const inGame = visit("https://blipit.net/help/saves/", {}, "", page).sent();
  expect(inGame).toHaveLength(1);
  expect(inGame[0]).toMatchObject({
    event: "$pageview",
    distinct_id: page.blipitReport!.visit,
    properties: { $pathname: "/help/saves/" },
  });
  const [alone] = visit("https://blipit.net/help/saves").sent();
  expect(alone.properties.$pathname).toBe("/help/saves/");
  expect(alone.distinct_id).not.toBe(page.blipitReport!.visit);
});

it("starts another visit after a day", () => {
  const { page, sent } = visit("https://blipit.net/");
  page.blipitReport!("one", {}, "/");
  const now = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 25 * 60 * 60 * 1000);
  page.blipitReport!("two", {}, "/");
  page.blipitReport!("three", {}, "/");
  now.mockRestore();
  const [one, two, three] = sent().map(({ distinct_id }) => distinct_id);
  expect(two).not.toBe(one);
  expect(three).toBe(two);
});

it("sets no cookie and removes those Google Analytics left", () => {
  const { cookies } = visit("https://blipit.net/", { doNotTrack: "1" });
  expect(cookies).toHaveLength(2);
  for (const cookie of cookies) expect(cookie).toMatch(/^_ga\w*=; Max-Age=0; /);
});

const HOME = "https://blipit.net/";
const DAY_MS = 24 * 60 * 60 * 1000;

it("keeps nothing on the device until the player answers", () => {
  const { page } = visit(HOME);
  page.blipitReport!("$pageview", {}, "/");
  expect(page.blipitReport!.answer).toBeUndefined();
  expect(localStorage.length).toBe(0);
});

it("knows a player again who said yes", () => {
  const first = visit(HOME).page.blipitReport!;
  first.setAnswer("yes");
  const { page, sent } = visit("https://blipit.net/help/");
  expect(page.blipitReport!.answer).toBe("yes");
  expect(page.blipitReport!.visit).not.toBe(first.visit);
  expect(sent()[0].distinct_id).toBe(first.visitor);
  expect(sent()[0].properties.$session_id).toBe(page.blipitReport!.visit);
});

it("forgets the player after a no, also when it comes later", () => {
  const { page, sent } = visit(HOME);
  const report = page.blipitReport!;
  report.setAnswer("yes");
  const known = report.visitor;
  report.setAnswer("no");
  report("$pageview", {}, "/");
  expect(sent()[0].distinct_id).toBe(report.visit);
  expect(sent()[0].distinct_id).not.toBe(known);
  expect(JSON.stringify({ ...localStorage })).not.toContain(known);
  expect(visit(HOME).page.blipitReport!.answer).toBe("no");
});

it("follows an answer given in another tab", () => {
  const here = visit(HOME).page.blipitReport!;
  const there = visit(HOME).page.blipitReport!;
  there.setAnswer("yes");
  here.readAnswer();
  expect(here.answer).toBe("yes");
  expect(here.visitor).toBe(there.visitor);
  const recorded = here.visit;
  there.setAnswer("no");
  here.readAnswer();
  expect(here.answer).toBe("no");
  expect(here.visitor).toBeUndefined();
  expect(here.visit).not.toBe(recorded);
});

it("forgets an answer after half a year, and one it can't read", () => {
  visit(HOME).page.blipitReport!.setAnswer("yes");
  const later = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 181 * DAY_MS);
  expect(visit(HOME).page.blipitReport!.answer).toBeUndefined();
  expect(localStorage.length).toBe(0);
  later.mockRestore();
  localStorage.setItem("blipit:recordingAnswer", "{");
  expect(visit(HOME).page.blipitReport!.answer).toBeUndefined();
});

it("reports under the visit that is being recorded", () => {
  const { page, sent } = visit(HOME);
  page.blipitReport!.follow("recorded");
  page.blipitReport!("$pageview", {}, "/");
  expect(sent()[0].properties.$session_id).toBe("recorded");
});
