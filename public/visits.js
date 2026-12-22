// Tells PostHog how the game is used, for the game (src/shared/utils/analytics.ts) and the help
// pages. No cookies, nothing saved on the device, no recording and no names: each page load gets
// a random id that is forgotten when the page closes. It sends nothing from any address but
// blipit.net, nor for a browser that asks not to be tracked. docs/analytics.md lists what it
// sends. It is a file of its own, copied as it is, so it must run in every browser the game does.
(() => {
  // PostHog's public project token. It can only send events, not read them.
  const PROJECT = "phc_pC9XQ76zTjScuCgCTkqQwDXkstPrCjUSwqikErRgNnn9";
  const SERVER = "https://us.i.posthog.com/i/v0/e/";
  const HOST = "blipit.net";
  const TAGS = ["utm_source", "utm_medium", "utm_campaign"];
  // A tag is kept only when it is a short plain word, so a link can't carry something personal.
  const PLAIN_WORD = /^(?=.*[a-z])[\w.+-]{1,64}$/i;

  if (location.hostname !== HOST) return;

  // Google Analytics, used until December 2026, left cookies that would stay for two years.
  for (const name of ["_ga", "_ga_EBR970J2BS"])
    document.cookie = `${name}=; Max-Age=0; path=/; domain=${HOST}`;

  const asksForPrivacy = navigator.globalPrivacyControl === true || navigator.doNotTrack === "1";
  if (asksForPrivacy || navigator.webdriver) return;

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

  // Only the site someone came from, never the page on it.
  const cameFrom = () => {
    try {
      return new URL(document.referrer).hostname || "$direct";
    } catch {
      return "$direct";
    }
  };

  const agent = navigator.userAgent;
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
    ["Safari", /Safari\//],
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

  const visit = visitAround() ?? newVisit();
  const about = {
    $session_id: visit,
    $process_person_profile: false,
    $geoip_disable: true,
    $host: HOST,
    $referring_domain: cameFrom(),
    $device_type: device(),
    $browser: browser,
    $os: system,
  };
  const address = new URLSearchParams(location.search);
  for (const tag of TAGS) {
    const value = address.get(tag);
    if (value && PLAIN_WORD.test(value)) about[tag] = value;
  }

  let page = "/";
  const report = (event, details) => {
    if (event === "$pageview") page = details.$pathname;
    const body = JSON.stringify({
      api_key: PROJECT,
      event,
      distinct_id: visit,
      properties: { ...details, ...about, $pathname: page, $current_url: `https://${HOST}${page}` },
      timestamp: new Date().toISOString(),
    });
    // Beacons still arrive when the page is being closed.
    navigator.sendBeacon(SERVER, body);
  };
  report.visit = visit;
  window.blipitReport = report;

  // Help pages have fixed addresses. The game reports its own pages, without the ids in them.
  if (location.pathname.startsWith("/help/")) {
    try {
      report("$pageview", { $pathname: location.pathname });
    } catch {
      // Counting is never worth an error on the page.
    }
  }
})();
