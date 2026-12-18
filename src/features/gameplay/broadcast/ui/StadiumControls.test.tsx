import * as React from "react";

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it } from "vitest";

import { StadiumControls, useStadiumLevels } from "./StadiumControls";

function Panel() {
  const levels = useStadiumLevels();
  return (
    <>
      <StadiumControls {...levels} />
      <output data-testid="music-gain">{levels.volumes.music}</output>
    </>
  );
}

beforeEach(() => localStorage.clear());
const music = () => screen.getByLabelText("Stadium music volume");
const gain = () => screen.getByTestId("music-gain");

it("stores music mute separately from its level and other controls across remounts", async () => {
  const user = userEvent.setup();
  localStorage.setItem("broadcastStadiumLevel", "0.4");
  const { unmount } = render(<Panel />);
  await user.click(screen.getByText("Stadium audio"));
  expect(music()).toHaveValue("0");
  fireEvent.change(music(), { target: { value: "0.65" } });
  expect(music()).toHaveAttribute("aria-valuetext", "65%");
  expect(gain()).toHaveTextContent("0.65");
  music().focus();
  await user.tab();
  expect(screen.getByRole("button", { name: "Mute stadium music" })).toHaveFocus();
  await user.keyboard(" ");
  expect(gain()).toHaveTextContent(/^0$/);
  expect(localStorage.getItem("broadcastMusicLevel")).toBe("0.65");
  expect(localStorage.getItem("broadcastMusicMuted")).toBe("true");
  unmount();
  render(<Panel />);
  await user.click(screen.getByText("Stadium audio"));
  expect(music()).toHaveValue("0.65");
  expect(gain()).toHaveTextContent(/^0$/);
  await user.click(screen.getByRole("button", { name: "Unmute stadium music" }));
  expect(gain()).toHaveTextContent("0.65");
  expect(screen.getByLabelText("Stadium ambience volume")).toHaveValue("0.4");
  expect(screen.getByLabelText("Crowd volume")).toHaveValue("0");
  expect(screen.getByLabelText("Sound effects volume")).toHaveValue("0");
  await user.keyboard("{Escape}");
  expect(screen.getByText("Stadium audio")).toHaveFocus();
});

it("can enable music from zero with one tap and reports the effective mute state", () => {
  localStorage.setItem("broadcastMusicLevel", '"invalid"');
  render(<Panel />);
  expect(music()).toHaveValue("0");
  fireEvent.click(screen.getByLabelText("Unmute stadium music"));
  expect(gain()).toHaveTextContent("0.6");
  fireEvent.click(screen.getByLabelText("Mute stadium music"));
  fireEvent.change(music(), { target: { value: "0.75" } });
  expect(gain()).toHaveTextContent("0.75");
  fireEvent.change(music(), { target: { value: "0" } });
  expect(screen.getByLabelText("Unmute stadium music")).toBeInTheDocument();
});
