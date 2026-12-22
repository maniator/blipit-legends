import * as React from "react";

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import HelpPage from "./index";

function renderHelp(...entries: string[]) {
  const router = createMemoryRouter(
    [
      { path: "/", element: <div data-testid="home-screen" /> },
      { path: "/help/:topicId?", element: <HelpPage /> },
    ],
    { initialEntries: entries.length > 0 ? entries : ["/help"] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

const path = (router: ReturnType<typeof renderHelp>) => {
  const { pathname, search, hash } = router.state.location;
  return pathname + search + hash;
};

describe("HelpPage", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("opens on the topic list", () => {
    renderHelp();
    expect(screen.getByRole("heading", { level: 1, name: "How to Play" })).toBeInTheDocument();
    expect(screen.getAllByTestId(/^help-card-/)).toHaveLength(12);
  });

  it("gives every topic its own address", async () => {
    const router = renderHelp();
    await userEvent.click(screen.getByTestId("help-card-saves"));
    expect(path(router)).toBe("/help/saves");
    const heading = screen.getByRole("heading", { level: 1, name: "Saves and backups" });
    expect(heading).toHaveFocus();
  });

  it("opens straight on a section", () => {
    renderHelp("/help/manager-mode#strategy");
    expect(screen.getByRole("heading", { name: "Pick a strategy" })).toHaveFocus();
  });

  it("marks the current topic in the topic list beside the page", () => {
    renderHelp("/help/teams");
    const current = within(screen.getByTestId("help-sidebar")).getByRole("link", {
      current: "page",
    });
    expect(current).toHaveTextContent("Teams and players");
  });

  it("goes back from a topic to all topics, then home", async () => {
    const router = renderHelp("/help/teams");
    await userEvent.click(screen.getByRole("button", { name: /all help topics/i }));
    expect(path(router)).toBe("/help");
    await userEvent.click(screen.getByRole("button", { name: /back to home/i }));
    expect(screen.getByTestId("home-screen")).toBeInTheDocument();
  });

  it("searches, opens an answer and returns to the results", async () => {
    const router = renderHelp();
    await userEvent.type(screen.getByRole("searchbox", { name: "Search the help" }), "lost save");
    expect(screen.getByRole("status")).toHaveTextContent(/answer/);

    await userEvent.click(screen.getAllByTestId("help-result")[0]);
    expect(path(router)).toBe("/help/saves#limit");

    await React.act(() => router.navigate(-1));
    expect(screen.getByRole("searchbox")).toHaveValue("lost save");
  });

  it("offers other ways forward when a search finds nothing", async () => {
    renderHelp();
    await userEvent.type(screen.getByRole("searchbox"), "zebra");
    expect(screen.getByRole("status")).toHaveTextContent("Nothing found.");
    expect(screen.getByRole("link", { name: "glossary" })).toBeInTheDocument();
  });

  it("explains an address that doesn't exist and still shows the topics", () => {
    renderHelp("/help/nope");
    expect(screen.getByRole("alert")).toHaveTextContent(/doesn.t exist/);
    expect(screen.getAllByTestId(/^help-card-/)).toHaveLength(12);
  });

  it("names the browser tab after the topic", () => {
    renderHelp("/help/leagues");
    expect(document.title).toContain("League Mode");
  });
});
