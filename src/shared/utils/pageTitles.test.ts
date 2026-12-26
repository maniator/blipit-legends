import { readFileSync } from "node:fs";
import path from "node:path";
import { createMemoryRouter } from "react-router";
import { beforeEach, expect, it } from "vitest";

import { PAGE_TITLES, titlePages } from "./pageTitles";

const HOME = "The home page's own title";
const open = (path: string) =>
  createMemoryRouter(
    [
      {
        children: [
          { index: true, element: null },
          { path: "teams", element: null },
          { path: "teams/:teamId/edit", element: null },
          { path: "somewhere-new", element: null },
        ],
      },
    ],
    { initialEntries: [path] },
  );

beforeEach(() => {
  document.title = HOME;
});

it("names each page, and gives the home page its own title back", async () => {
  const router = open("/");
  titlePages(router);
  expect(document.title).toBe(HOME);
  await router.navigate("/teams");
  expect(document.title).toBe("Manage Teams | BlipIt Baseball Legends");
  await router.navigate("/");
  expect(document.title).toBe(HOME);
});

it("names the first page too, without the id in its address", () => {
  titlePages(open("/teams/ct_abc123/edit"));
  expect(document.title).toBe("Edit a Team | BlipIt Baseball Legends");
});

it("says which part of the team editor is open", () => {
  titlePages(open("/teams/ct_abc123/edit?part=look"));
  expect(document.title).toBe("Look: Edit a Team | BlipIt Baseball Legends");
  titlePages(open("/teams/ct_abc123/edit?part=players&player=p_1"));
  expect(document.title).toBe("Player: Edit a Team | BlipIt Baseball Legends");
});

it("doesn't keep the last page's title on a page without one", async () => {
  const router = open("/teams");
  titlePages(router);
  await router.navigate("/somewhere-new");
  expect(document.title).toBe(HOME);
});

it("has a title for every page of the app", () => {
  const source = readFileSync(path.resolve(__dirname, "../../router.tsx"), "utf8");
  const routes = [...source.matchAll(/\bpath: "([^"]+)"/g)].map(([, route]) => `/${route}`);
  // These only send people on.
  const pages = routes.filter((route) => route !== "/career-stats" && route !== "/*");
  expect(Object.keys(PAGE_TITLES).sort()).toEqual(pages.sort());
});
