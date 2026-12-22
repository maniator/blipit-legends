/** What search engines and other readers get from the built site: docs/seo.md */
import { expect, test } from "@playwright/test";

const LIVE = "https://blipit.net";
const addressesIn = (xml: string) =>
  [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url);

test("robots.txt leads to every page meant to be found, each with its own title", async ({
  request,
}) => {
  const read = async (url: string) => {
    expect(url.startsWith(`${LIVE}/`), url).toBe(true);
    const response = await request.get(url.slice(LIVE.length));
    expect(response.ok(), url).toBe(true);
    return response.text();
  };
  const robots = await (await request.get("/robots.txt")).text();
  const sitemaps = [...robots.matchAll(/^Sitemap: (.+)$/gm)].map(([, url]) => url);
  let pages = (await Promise.all(sitemaps.map(read))).flatMap(addressesIn);
  // The help's list names another list.
  const lists = pages.filter((url) => url.endsWith(".xml"));
  pages = pages.filter((url) => !url.endsWith(".xml"));
  pages.push(...(await Promise.all(lists.map(read))).flatMap(addressesIn));

  expect(pages).toContain(`${LIVE}/`);
  expect(pages).toContain(`${LIVE}/help/`);
  const found = await Promise.all(
    pages.map(async (url) => {
      const html = await read(url);
      expect(html, url).toContain(`<link rel="canonical" href="${url}"`);
      expect(html, url).toContain(`property="og:image" content="${LIVE}/share.png"`);
      return {
        title: /<title>([^<]+)/.exec(html)?.[1],
        description: /name="description"\s+content="([^"]+)"/.exec(html)?.[1],
      };
    }),
  );
  for (const part of ["title", "description"] as const) {
    const texts = found.map((page) => page[part]);
    expect(texts).not.toContain(undefined);
    if (part === "description") expect(texts.filter((text) => text!.length > 160)).toEqual([]);
    expect(new Set(texts).size, `two pages share a ${part}`).toBe(pages.length);
  }
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });

  test("the home page still says what the game is and leads to the help", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("BlipIt Baseball Legends");
    // Text locators skip what is inside <noscript>.
    const intro = page.locator("noscript p").first();
    await expect(intro).toBeVisible();
    await expect(intro).toContainText("a baseball game that plays itself");
    await page.getByRole("link", { name: "How to Play" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "How to Play" })).toBeVisible();
  });
});
