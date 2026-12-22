import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

const read = (file: string) => readFileSync(path.resolve(__dirname, "../..", file), "utf8");
const page = new DOMParser().parseFromString(read("src/index.html"), "text/html");
const meta = (name: string) =>
  page.querySelector(`meta[name="${name}"], meta[property="${name}"]`)?.getAttribute("content");

it("describes the game in the same words everywhere on the home page", () => {
  const facts = JSON.parse(page.querySelector('script[type="application/ld+json"]')!.textContent!);
  const game = facts["@graph"].find(({ url, genre }: { url: string; genre?: string[] }) =>
    Boolean(url === "https://blipit.net/" && genre),
  );
  const description = meta("description")!;
  expect(description.length).toBeLessThanOrEqual(160);
  expect(meta("og:description")).toBe(description);
  expect(meta("twitter:description")).toBe(description);
  expect(game.description).toBe(description);
});

it("sends an address of the app to the game, but not a missing file", () => {
  const [{ source }] = JSON.parse(read("vercel.json")).rewrites;
  const toTheGame = new RegExp(`^${source}$`);
  for (const address of ["/teams/ct_abc123/edit", "/leagues/new", "/help/nope/", "/"])
    expect(address).toMatch(toTheGame);
  for (const address of ["/favicon.ico", "/llms.txt", "/help/nope.xml", "/assets/old.js"])
    expect(address).not.toMatch(toTheGame);
});
