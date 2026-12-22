import { createMemoryRouter } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";

import { sendPageView } from "./analytics";
import { reportPages } from "./reportPages";

vi.mock("./analytics", () => ({ sendPageView: vi.fn() }));

const pages = () => vi.mocked(sendPageView).mock.calls.map(([route]) => route);
const open = (path: string) =>
  createMemoryRouter(
    [
      {
        children: [
          { index: true, element: null },
          { path: "teams/:teamId/edit", element: null },
          { path: "help/*", element: null },
          { path: "slow", loader: async () => null, element: null },
        ],
      },
    ],
    { initialEntries: [path] },
  );

beforeEach(() => vi.mocked(sendPageView).mockClear());

it("reports the first page and each next one by its route, without ids", async () => {
  const router = open("/");
  reportPages(router);
  await router.navigate("/teams/ct_abc123/edit");
  expect(pages()).toEqual(["/", "/teams/:teamId/edit"]);
});

it("leaves out addresses that only lead to another page", async () => {
  const router = open("/help/someone@example.com");
  reportPages(router);
  await router.navigate("/");
  expect(pages()).toEqual(["/"]);
});

it("reports a page once it has loaded, and only once", async () => {
  const router = open("/slow");
  reportPages(router);
  expect(pages()).toEqual([]);
  await vi.waitFor(() => expect(pages()).toEqual(["/slow"]));
  await router.navigate("/slow?tab=2");
  expect(pages()).toEqual(["/slow"]);
});
