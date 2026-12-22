import * as React from "react";

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ContactPage from "./index";

const renderPage = (initialPath = "/contact") =>
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/" element={<div data-testid="home-page-mock" />} />
        <Route path="/contact" element={<ContactPage />} />
      </Routes>
    </MemoryRouter>,
  );

describe("ContactPage", () => {
  beforeEach(() => {
    // Default to online state
    Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders contact page content", () => {
    renderPage();

    expect(screen.getByTestId("contact-page")).toBeInTheDocument();
    const emailLink = screen.getByRole("link", { name: /naftali@lubin.dev/i });
    expect(emailLink).toHaveAttribute("href", expect.stringContaining("mailto:naftali@lubin.dev"));
    expect(emailLink).toHaveAttribute("href", expect.stringContaining("subject="));
    expect(emailLink).toHaveAttribute("href", expect.stringContaining("body="));
  });

  it("puts email last, after the GitHub forms", () => {
    renderPage();

    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(4);
    expect(links.at(-1)).toBe(screen.getByTestId("contact-page-email-link"));
  });

  describe("GitHub forms", () => {
    const formUrl = (testId: string) => new URL(screen.getByTestId(testId).getAttribute("href")!);

    it.each([
      ["contact-page-issue-link", "bug_report.yml"],
      ["contact-page-wrong-play-link", "wrong_play.yml"],
    ])("%s opens %s with the device and page filled in", (testId, template) => {
      renderPage();

      const { origin, pathname, searchParams } = formUrl(testId);
      expect(origin + pathname).toBe("https://github.com/maniator/blipit-legends/issues/new");
      expect(searchParams.get("template")).toBe(template);
      expect(searchParams.get("details")).toContain(`Browser/UA: ${navigator.userAgent}`);
      expect(searchParams.get("details")).toContain("Source: contact-page");
    });

    it("opens the idea form without device details", () => {
      renderPage();

      const { searchParams } = formUrl("contact-page-idea-link");
      expect([...searchParams]).toEqual([["template", "feature_request.yml"]]);
    });

    it("links only to forms that exist, and fills in only fields that they have", () => {
      renderPage();

      const links = within(screen.getByRole("list")).getAllByRole("link");
      expect(links).toHaveLength(3);
      for (const link of links) {
        const { template, ...fields } = Object.fromEntries(
          new URL(link.getAttribute("href")!).searchParams,
        );
        const form = readFileSync(
          path.resolve(__dirname, "../../../../../.github/ISSUE_TEMPLATE", template),
          "utf8",
        );
        expect(form).toContain(`name: ${link.textContent}\n`);
        for (const id of Object.keys(fields)) expect(form).toContain(`id: ${id}\n`);
      }
    });
  });

  it("shows offline note instead of GitHub link when offline", () => {
    Object.defineProperty(navigator, "onLine", { value: false, configurable: true });

    renderPage();

    expect(screen.queryByTestId("contact-page-issue-link")).not.toBeInTheDocument();
    expect(screen.getByTestId("contact-page-offline-note")).toBeInTheDocument();
  });

  it("switches to offline note when window fires the offline event", () => {
    renderPage();

    // Initially online — link is visible
    expect(screen.getByTestId("contact-page-issue-link")).toBeInTheDocument();

    act(() => {
      fireEvent(window, new Event("offline"));
    });

    expect(screen.queryByTestId("contact-page-issue-link")).not.toBeInTheDocument();
    expect(screen.getByTestId("contact-page-offline-note")).toBeInTheDocument();
  });

  it("switches back to GitHub link when window fires the online event", () => {
    Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
    renderPage();

    // Initially offline — note is visible
    expect(screen.getByTestId("contact-page-offline-note")).toBeInTheDocument();

    act(() => {
      fireEvent(window, new Event("online"));
    });

    expect(screen.queryByTestId("contact-page-offline-note")).not.toBeInTheDocument();
    expect(screen.getByTestId("contact-page-issue-link")).toBeInTheDocument();
  });

  it("pre-fills email subject and body with environment info", () => {
    renderPage();

    const emailLink = screen.getByTestId("contact-page-email-link");
    const href = emailLink.getAttribute("href") ?? "";
    const decoded = decodeURIComponent(href);
    expect(decoded).toContain("mailto:naftali@lubin.dev");
    expect(decoded).toContain("subject=BlipIt Baseball Legends");
    expect(decoded).toContain("Browser/UA:");
    expect(decoded).toContain("URL:");
    expect(decoded).toContain("What happened, or what is your idea?");
  });

  it("fills in the problem code when the data can't be upgraded", () => {
    renderPage("/contact?source=data-upgrade&code=DM4");

    expect(screen.getByTestId("contact-page-data-upgrade-hint")).toHaveTextContent("DM4");
    for (const id of ["contact-page-email-link", "contact-page-issue-link"]) {
      const report = decodeURIComponent(
        (screen.getByTestId(id).getAttribute("href") ?? "").replaceAll("+", " "),
      );
      expect(report).toContain("Source: data-upgrade");
      expect(report).toContain("Problem code: DM4");
    }
  });

  describe("Back", () => {
    const comeFrom = (referrer: string, pagesInTab: number) => {
      vi.spyOn(document, "referrer", "get").mockReturnValue(referrer);
      vi.spyOn(window.history, "length", "get").mockReturnValue(pagesInTab);
      renderPage();
      fireEvent.click(screen.getByTestId("contact-page-back-button"));
    };
    const helpPage = `${window.location.origin}/help/troubleshooting/`;

    it("goes to the home screen", () => {
      comeFrom("", 3);
      expect(screen.getByTestId("home-page-mock")).toBeInTheDocument();
    });

    it("returns to the help page that linked here", () => {
      const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
      comeFrom(helpPage, 2);
      expect(back).toHaveBeenCalledOnce();
      expect(screen.getByTestId("contact-page")).toBeInTheDocument();
    });

    it("closes the tab that the help opened during a game", () => {
      const close = vi.spyOn(window, "close").mockImplementation(() => {});
      comeFrom(helpPage, 1);
      expect(close).toHaveBeenCalledOnce();
    });
  });
});
