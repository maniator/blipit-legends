// Tells PostHog how the game is used, for the game (src/shared/utils/analytics.ts) and the help
// pages. No cookies and no names. Each page load gets a random id that is forgotten when the page
// closes; only a player who said yes to the question in src/features/recording/ keeps one. It
// sends nothing for tests, previews and robots, nor for a browser that asks not to be tracked.
// docs/analytics.md lists what it sends. It is a file of its own, copied as it is, so it must run
// in every browser the game does.
(() => {
  // PostHog's public project token. It can only send events, not read them.
  const PROJECT = "phc_pC9XQ76zTjScuCgCTkqQwDXkstPrCjUSwqikErRgNnn9";
  // The studio's own address for PostHog, shared by all its sites.
  const SERVER = "https://e.gumlark.com";
  // Every event says which site it came from, so that only players' visits are counted.
  const ENVIRONMENTS = { "blipit.net": "production", "staging.blipit.net": "staging" };
  const HOST = location.hostname;
  const environment = ENVIRONMENTS[HOST] ?? "preview";
  const DAY_MS = 24 * 60 * 60 * 1000;
  const ANSWER_KEY = "blipit:recordingAnswer";
  // Then the question is asked again, whatever the answer was.
  const ANSWER_LASTS_MS = 180 * DAY_MS;
  const TAGS = ["utm_source", "utm_medium", "utm_campaign"];
  // A tag is kept only when it is a short plain word, so a link can't carry something personal.
  const PLAIN_WORD = /^(?=.*[a-z])[\w.+-]{1,64}$/i;

  const COUNT_KEY = "blipit:count";
  const address = new URLSearchParams(location.search);
  /** What ?count=off or ?count=test asked for. It holds in this tab until the tab is closed. */
  const askedCount = () => {
    const asked = ["off", "test"].find((word) => word === address.get("count"));
    try {
      if (asked) sessionStorage.setItem(COUNT_KEY, asked);
      return sessionStorage.getItem(COUNT_KEY);
    } catch {
      return asked; // This browser keeps nothing, so it holds for this page only.
    }
  };
  const count = askedCount();
  const isTest = count === "test";
  const agent = navigator.userAgent;
  const isRobot = navigator.webdriver || /bot|crawl|spider|headless|lighthouse/i.test(agent);
  const isLeftOut = count === "off" || (!isTest && (isRobot || environment === "preview"));
  // Vercel Analytics asks this before it sends anything, in the game and on the help pages. It
  // can't mark a test, so tests stay out of it.
  window.webAnalyticsBeforeSend = (event) => (isLeftOut || isTest ? null : event);
  if (isLeftOut) return;

  // Google Analytics, used until December 2026, left cookies that would stay for two years.
  for (const name of ["_ga", "_ga_EBR970J2BS"])
    document.cookie = `${name}=; Max-Age=0; path=/; domain=${HOST}`;

  const asksForPrivacy = navigator.globalPrivacyControl === true || navigator.doNotTrack === "1";
  if (asksForPrivacy) return;

  // PostHog groups a visit's events by a UUID version 7: the time, then random digits.
  const newVisit = () => {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const now = Date.now();
    new DataView(bytes.buffer).setUint32(0, Math.floor(now / 2 ** 16));
    new DataView(bytes.buffer).setUint16(4, now % 2 ** 16);
    bytes[6] = (bytes[6] & 0x0f) | 0x70;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    return hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
  };

  // The help that opens inside a game belongs to that game's visit.
  const visitAround = () => {
    try {
      return window.parent.blipitReport?.visit;
    } catch {
      return undefined; // Another site's frame.
    }
  };

  // Only the other site someone came from, never the page on it.
  const cameFrom = () => {
    try {
      const site = new URL(document.referrer).hostname;
      return site && site !== HOST ? site : "$direct";
    } catch {
      return "$direct";
    }
  };

  const sectionOf = (pathname) => (/^\/help(\/|$)/.test(pathname) ? "help" : "game");
  /** Whether this page load came from another site, or from the game or the help. */
  const arrivedFrom = () => {
    // The browser repeats the first site when a page is loaded again. Nobody arrives anew then.
    const [load] = performance.getEntriesByType("navigation");
    if (load?.type === "reload" || load?.type === "back_forward")
      return sectionOf(location.pathname);
    try {
      const { hostname, pathname } = new URL(document.referrer);
      return hostname === HOST ? sectionOf(pathname) : "outside";
    } catch {
      return "outside";
    }
  };

  const firstMatch = (names) => names.find(([, sign]) => sign.test(agent))?.[0] ?? "Other";
  // Newer iPads say they are Macs, but no Mac has a touch screen.
  const isIPad = /iPad/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1);
  // The first that fits counts: most browsers also name the ones they are built on.
  const browser = firstMatch([
    ["Microsoft Edge", /Edg(e|A|iOS)?\//],
    ["Opera", /OPR\/|OPT\//],
    ["Samsung Internet", /SamsungBrowser\//],
    ["Firefox", /Firefox\/|FxiOS\//],
    ["Chrome", /Chrome\/|CriOS\//],
    // Installed on an iPhone's home screen, it leaves its own name out.
    ["Safari", /Safari\/|AppleWebKit\//],
  ]);
  const system = isIPad
    ? "iOS"
    : firstMatch([
        ["iOS", /iPhone|iPod/],
        ["Android", /Android/],
        ["Windows", /Windows/],
        ["Chrome OS", /CrOS/],
        ["Mac OS X", /Macintosh/],
        ["Linux", /Linux/],
      ]);
  const device = () => {
    if (isIPad || (system === "Android" && !/Mobile/.test(agent))) return "Tablet";
    return system === "iOS" || system === "Android" ? "Mobile" : "Desktop";
  };

  // The page's own script tag says which release it belongs to.
  const { page: kindOfPage, version, sha } = document.currentScript.dataset;

  const about = {
    environment,
    ...(isTest && { is_test: true }),
    version,
    sha,
    $process_person_profile: false,
    $geoip_disable: true,
    $host: HOST,
    $referring_domain: cameFrom(),
    $device_type: device(),
    $browser: browser,
    $os: system,
    installed:
      navigator.standalone === true || window.matchMedia("(display-mode: standalone)").matches
        ? "yes"
        : "no",
  };
  for (const tag of TAGS) {
    const value = address.get(tag);
    if (value && PLAIN_WORD.test(value)) about[tag] = value;
  }

  const keptAnswer = () => {
    try {
      const kept = JSON.parse(localStorage.getItem(ANSWER_KEY));
      if (kept && Date.now() - kept.at < ANSWER_LASTS_MS) return kept;
      localStorage.removeItem(ANSWER_KEY);
    } catch {
      // No answer, or a browser that keeps nothing.
    }
    return {};
  };

  let began = Date.now();
  let nextFrom = arrivedFrom();
  let visit = visitAround() ?? newVisit();
  const report = (event, details, page) => {
    const properties = {
      ...details,
      ...about,
      $session_id: report.visit,
      $pathname: page,
      $current_url: `https://${HOST}${page}`,
    };
    if (event === "$pageview") {
      properties.came_from = nextFrom;
      nextFrom = "game"; // Only the game opens more than one page in a load.
    }
    const body = JSON.stringify({
      api_key: PROJECT,
      event,
      distinct_id: report.visitor ?? report.visit,
      properties,
    });
    // Beacons still arrive when the page is being closed.
    navigator.sendBeacon(`${SERVER}/i/v0/e/`, body);
  };
  report.environment = environment;
  /** The recorder names its visits itself; events then belong to the one being recorded. */
  report.follow = (next) => {
    visit = next;
    began = Date.now();
  };
  Object.defineProperty(report, "visit", {
    get() {
      // PostHog keeps no visit longer than a day, and an installed game can stay open for weeks.
      if (Date.now() - began > DAY_MS) report.follow(newVisit());
      return visit;
    },
  });
  const { answer, visitor } = keptAnswer();
  report.answer = answer;
  report.visitor = visitor;
  /** The answer may have changed in another tab. */
  report.readAnswer = () => {
    const kept = keptAnswer();
    if (report.answer === "yes" && kept.visitor !== report.visitor) report.follow(newVisit());
    report.answer = kept.answer;
    report.visitor = kept.visitor;
  };
  report.setAnswer = (answer) => {
    report.answer = answer;
    report.visitor = answer === "yes" ? report.visit : undefined;
    if (answer === "no") report.follow(newVisit());
    try {
      const kept = { answer, at: Date.now(), visitor: report.visitor };
      localStorage.setItem(ANSWER_KEY, JSON.stringify(kept));
    } catch {
      // The answer then holds until the page closes.
    }
  };
  report.project = { token: PROJECT, server: SERVER };
  window.blipitReport = report;

  // Help pages say so on this script's tag, and have fixed addresses. The game reports its own
  // pages, without the ids in them; it also answers for help addresses that don't exist.
  if (kindOfPage === "help") {
    try {
      report("$pageview", {}, location.pathname.replace(/\/?$/, "/"));
    } catch {
      // Counting is never worth an error on the page.
    }
  }
})();
