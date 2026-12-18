import * as React from "react";

import { usePronunciations } from "@feat/gameplay/hooks/usePronunciations";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { StadiumControls, useStadiumLevels } from "./StadiumControls";

function Panel() {
  const { pronunciations } = usePronunciations();
  return (
    <>
      <output>{pronunciations.get("José Peña")}</output>
      <StadiumControls {...useStadiumLevels()} />
    </>
  );
}

const change = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByText(name));

beforeEach(() => localStorage.clear());
afterEach(() => localStorage.clear());

it("previews, stores and removes a reading separately from the official name", () => {
  const { unmount } = render(<Panel />);
  change("Player or team name", "José Peña");
  change("Say it as", "Ho-zay Pen-ya");
  click("Try name");
  expect(vi.mocked(window.speechSynthesis.speak).mock.calls.at(-1)?.[0].text).toBe("Ho-zay Pen-ya");
  click("Stop sample");
  click("Save name");
  expect(screen.getByText("Ho-zay Pen-ya")).toBeInTheDocument();
  unmount();
  render(<Panel />);
  change("Saved pronunciations", "José Peña");
  expect(screen.getByLabelText("Say it as")).toHaveValue("Ho-zay Pen-ya");
  click("Remove name");
  expect(screen.queryByText("Ho-zay Pen-ya")).toBeNull();
  expect(screen.queryByLabelText("Saved pronunciations")).toBeNull();
});

it("keeps name edits available while muted and blocks invalid readings", () => {
  localStorage.setItem("announcementVolume", "0");
  render(<Panel />);
  change("Player or team name", "José Peña");
  change("Say it as", "<audio>");
  expect(screen.getByText("Save name")).toBeDisabled();
  change("Say it as", "Ho-zay Pen-ya");
  expect(screen.getByText("Save name")).toBeEnabled();
  expect(screen.getByText("Try name")).toBeDisabled();
});
