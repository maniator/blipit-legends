import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import HelpFallbackPage from ".";

const renderAt = (address: string) =>
  render(
    <MemoryRouter initialEntries={[address]}>
      <HelpFallbackPage />
    </MemoryRouter>,
  );

describe("HelpFallbackPage", () => {
  const replace = vi.spyOn(window.location, "replace").mockImplementation(() => {});
  afterEach(() => replace.mockClear());

  it.each([
    ["/help", "/help/"],
    ["/help/saves?x=1#where", "/help/saves/?x=1#where"],
  ])("passes %s on to the help site at %s", (from, to) => {
    renderAt(from);
    expect(replace).toHaveBeenCalledExactlyOnceWith(to);
  });

  it("does not send an unknown page round in circles", () => {
    renderAt("/help/no-such-page/");
    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("doesn't exist");
    expect(screen.getByRole("link", { name: "See all help topics" })).toHaveAttribute(
      "href",
      "/help/",
    );
  });
});
