import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { watchOpening } from "@storage/deviceSpace";

const report = vi.fn();
let reportError: (error: unknown, handled?: boolean) => void;
let reportErrors: () => void;

beforeEach(async () => {
  vi.resetModules();
  report.mockClear();
  window.blipitReport = report as unknown as Window["blipitReport"];
  ({ reportError, reportErrors } = await import("./reportErrors"));
});
afterEach(() => {
  delete window.blipitReport;
});

const OWN = `${window.location.origin}/assets/index-1.js`;
/** An error as Chrome makes it, thrown in `file`. */
const thrown = (error: Error, file = OWN): Error => {
  error.stack = `${error.name}: ${error.message}\n    at play (${file}:3:7)`;
  return error;
};
const sent = async () => {
  await vi.waitFor(() => expect(report).toHaveBeenCalled());
  const [name, params] = report.mock.calls[0];
  expect(name).toBe("$exception");
  return params.$exception_list;
};
const nothingSent = async () => {
  await import("./errorReports");
  await new Promise((done) => setTimeout(done, 20));
  expect(report).not.toHaveBeenCalled();
};

it("sends what went wrong and where in the game's code", async () => {
  reportError(thrown(new TypeError("Cannot read properties of undefined (reading 'inning')")));
  expect(await sent()).toMatchObject([
    {
      type: "TypeError",
      value: "Cannot read properties of undefined",
      mechanism: { handled: false },
      stacktrace: {
        type: "raw",
        frames: [{ filename: OWN, function: "play", lineno: 3, colno: 7 }],
      },
    },
  ]);
});

it("sends errors in the help's own code with the page they were on", async () => {
  const { setOpenRoute } = await import("./analytics");
  setOpenRoute("/help/saves/");
  const file = `${window.location.origin}/help/_astro/page.1.js`;
  reportError(thrown(new RangeError("Invalid array length"), file));
  expect(await sent()).toMatchObject([{ stacktrace: { frames: [{ filename: file }] } }]);
  expect(report.mock.calls[0][2]).toBe("/help/saves/");
});

it.each([
  [new Error("Team Babe Ruth's Boys not found"), "(message left out)"],
  [new SyntaxError(`Unexpected token 'a', ..."name":"Babe Ru"...`), "(message left out)"],
  [
    new TypeError("Cannot read properties of undefined (reading 'Babe Ruth')"),
    "Cannot read properties of undefined",
  ],
  [new TypeError("Failed to parse https://blipit.net/teams/Babe"), "(message left out)"],
  [new TypeError("Cannot use 'in' operator to search for 'a' in Babe"), "(message left out)"],
  [new TypeError("can't access property \"Babe O'Neil\", t is undefined"), "can't access property"],
  [Object.assign(new Error("COL20 {name: 'Babe'}"), { code: "COL20" }), "COL20"],
])("keeps names out of the message: %s", async (error, expected) => {
  reportError(thrown(error));
  const list = await sent();
  expect(list[0].value).toContain(expected);
  expect(JSON.stringify(list)).not.toContain("Babe");
});

it("keeps names out of the error behind an error too", async () => {
  reportError(thrown(new TypeError("Failed", { cause: thrown(new Error("Babe Ruth")) })));
  const list = await sent();
  expect(list).toHaveLength(2);
  expect(JSON.stringify(list)).not.toContain("Babe");
});

it("sends nothing about other people's code, or things that are not errors", async () => {
  for (let i = 0; i < 20; i++)
    reportError(thrown(new TypeError(`no ${i}`), "chrome-extension://abc/x.js"));
  reportError("Babe Ruth");
  reportError(undefined);
  await nothingSent();
  reportError(thrown(new TypeError("ours")));
  expect(await sent()).toHaveLength(1);
});

it("sends the same error once, and no more than ten in all", async () => {
  const same = thrown(new RangeError("again"));
  reportError(same);
  reportError(same);
  for (let i = 0; i < 20; i++) reportError(thrown(new RangeError(`number ${i}`)));
  await vi.waitFor(() => expect(report).toHaveBeenCalledTimes(10));
});

it("hears about errors and promises that nothing catches", async () => {
  reportErrors();
  window.dispatchEvent(new ErrorEvent("error", { error: thrown(new TypeError("a")) }));
  const rejection = Object.assign(new Event("unhandledrejection"), {
    reason: thrown(new TypeError("b")),
  });
  window.dispatchEvent(rejection);
  await vi.waitFor(() => expect(report).toHaveBeenCalledTimes(2));
});

it("hears about errors that the game logs and goes on after", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  reportErrors();
  const { appLog } = await import("./logger");
  appLog.error("[autoplay] threw:", thrown(new TypeError("a")));
  expect(console.error).toHaveBeenCalled();
  expect(await sent()).toMatchObject([{ mechanism: { handled: true } }]);
});

it("stays quiet where nothing is reported", async () => {
  delete window.blipitReport;
  reportError(thrown(new TypeError("a")));
  await nothingSent();
});

it("leaves a full device to storage_full, but not the browser's small storage", async () => {
  const quota = () => thrown(new Error("The quota has been exceeded."));
  await watchOpening(() => Promise.reject(quota())).catch(() => undefined);
  reportError(new Error("Could not write game", { cause: quota() }));
  await nothingSent();
  await watchOpening(async () => "db");
  reportError(quota());
  await sent();
});
