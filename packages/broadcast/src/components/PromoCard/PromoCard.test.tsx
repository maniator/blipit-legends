import * as React from "react";

import { theme } from "@shared/theme";
import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { expect, it } from "vitest";

import type { BoothLine } from "../../booth/types";
import { RADIO_SHOWS, TV_SHOWS } from "../../booth/writer/phrases/promos";
import { estimateSeconds } from "../../booth/writer/words";
import PromoCard from ".";

const say = (text: string): BoothLine => ({
  speaker: "play_by_play",
  text,
  energy: "calm",
  priority: 8,
});
const card = () => screen.queryByTestId("promo-card");

const follow = (reducedMotion = false) => {
  const ui = (text: string | null) => (
    <ThemeProvider theme={theme}>
      <PromoCard caption={text ? say(text) : null} paused={false} reducedMotion={reducedMotion} />
    </ThemeProvider>
  );
  const view = render(ui(null));
  return (text: string | null) => view.rerender(ui(text));
};

it.each(TV_SHOWS)("shows $title from its name to the end of the joke", ({ title, airs, lines }) => {
  const hear = follow();
  hear("Here comes the bottom of the eighth.");
  expect(card()).toBeNull();
  for (const line of lines) {
    hear(line);
    expect(card()).toHaveTextContent(`${title}${airs}`);
    expect(card()!.querySelectorAll("svg *").length).toBeGreaterThan(5);
    fireEvent.animationStart(card()!);
  }
  // On its way out, and then gone.
  hear("Smith is up first.");
  expect(card()).toBeInTheDocument();
  fireEvent.animationEnd(card()!);
  expect(card()).toBeNull();
});

it("says on the card what Walt says, and waits until he gets to the name", () => {
  for (const { title, airs, lines } of TV_SHOWS) {
    const [day] = airs.split(" ");
    expect(lines[0].startsWith(`${day} at eight Eastern, five Pacific: ${title}.`)).toBe(true);
    expect(airs).toBe(`${day} 8 ET / 5 PT`);
  }
  const hear = follow();
  const [{ title, lines }] = TV_SHOWS;
  hear(lines[0]);
  const wait = parseFloat(
    /0\.45s ease-out\s+([\d.]+)s/.exec(getComputedStyle(card()!).animation)![1],
  );
  expect(wait).toBeCloseTo(estimateSeconds(lines[0].split(title)[0]), 3);
  expect(wait).toBeGreaterThan(2);
  expect(wait).toBeLessThan(4);
});

it("has a picture of its own for each show", () => {
  const hear = follow();
  const pictures = TV_SHOWS.map(({ lines }) => {
    hear(lines[1]);
    return card()!.querySelector("svg")!.innerHTML;
  });
  expect(new Set(pictures).size).toBe(TV_SHOWS.length);
});

it("comes in at once when the viewer joins after the name", () => {
  const hear = follow();
  hear(TV_SHOWS[0].lines[1]);
  expect(getComputedStyle(card()!).animation).toMatch(/ease-out\s+0s/);
});

it("goes at once when it is cut off before it came", () => {
  const hear = follow();
  hear(TV_SHOWS[1].lines[0]);
  hear(null);
  expect(card()).toBeNull();
});

it("neither slides in nor out for somebody who asked for less motion", () => {
  const hear = follow(true);
  hear(TV_SHOWS[2].lines[0]);
  expect(getComputedStyle(card()!).animation).toBe("");
  hear(null);
  expect(card()).toBeNull();
});

it("has no card for a radio show", () => {
  const hear = follow();
  for (const line of RADIO_SHOWS.flatMap(({ lines }) => lines)) {
    hear(line);
    expect(card()).toBeNull();
  }
});
