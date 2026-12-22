import * as React from "react";

import { startRecordingIfAllowed } from "@feat/recording/recording";
import type { Reporter } from "@shared/utils/analytics";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import RecordingQuestion from "./index";

const recorder = vi.hoisted(() => ({ startRecorder: vi.fn(), stopRecorder: vi.fn() }));
const choice = vi.hoisted(() => ({ QUESTION_IS_ON: true }));
vi.mock("@feat/recording/recorder", () => recorder);
vi.mock("@feat/recording/switch", () => choice);

const reporter = (answer?: "yes" | "no"): Reporter => {
  const made = {
    answer,
    setAnswer: vi.fn((next) => (made.answer = next)),
    readAnswer: vi.fn(),
  } as unknown as Reporter;
  return made;
};
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  vi.clearAllMocks();
  choice.QUESTION_IS_ON = true;
  window.blipitReport = reporter();
});
afterEach(() => {
  delete window.blipitReport;
});

it("asks nobody and records nothing while it is switched off", async () => {
  choice.QUESTION_IS_ON = false;
  window.blipitReport = reporter("yes");
  const { container } = render(<RecordingQuestion />);
  startRecordingIfAllowed();
  await Promise.resolve();
  expect(container).toBeEmptyDOMElement();
  expect(recorder.startRecorder).not.toHaveBeenCalled();
});

it("asks nobody and records nothing on the staging site", async () => {
  window.blipitReport = Object.assign(reporter("yes"), { environment: "preview" });
  const { container } = render(<RecordingQuestion />);
  startRecordingIfAllowed();
  await Promise.resolve();
  expect(container).toBeEmptyDOMElement();
  expect(recorder.startRecorder).not.toHaveBeenCalled();
});

it("asks nobody where nothing is reported", () => {
  delete window.blipitReport;
  const { container } = render(<RecordingQuestion />);
  expect(container).toBeEmptyDOMElement();
});

it("records after a yes, and stops when the player changes their mind", async () => {
  render(<RecordingQuestion />);
  startRecordingIfAllowed();
  expect(recorder.startRecorder).not.toHaveBeenCalled();
  click("OK");
  await waitFor(() => expect(recorder.startRecorder).toHaveBeenCalledWith(window.blipitReport));
  expect(screen.getByRole("button", { name: /Screen recording is on/ })).toHaveFocus();
  click(/Screen recording is on/);
  expect(screen.getByRole("heading", { name: /May we record/ })).toHaveFocus();
  click("No thanks");
  await waitFor(() => expect(recorder.stopRecorder).toHaveBeenCalled());
  expect(window.blipitReport!.setAnswer).toHaveBeenLastCalledWith("no");
  expect(screen.getByRole("button", { name: /Screen recording is off/ })).toBeInTheDocument();
});

it("doesn't ask again after a no, nor record", async () => {
  window.blipitReport = reporter("no");
  render(<RecordingQuestion />);
  startRecordingIfAllowed();
  await Promise.resolve();
  expect(screen.queryByText(/May we record/)).not.toBeInTheDocument();
  expect(recorder.startRecorder).not.toHaveBeenCalled();
});

it("goes on recording at the next visit of a player who said yes", async () => {
  window.blipitReport = reporter("yes");
  startRecordingIfAllowed();
  await waitFor(() => expect(recorder.startRecorder).toHaveBeenCalled());
});

it("stops when the player says no in another tab", async () => {
  const open = reporter("yes");
  window.blipitReport = open;
  vi.mocked(open.readAnswer).mockImplementation(() => (open.answer = "no"));
  render(<RecordingQuestion />);
  startRecordingIfAllowed();
  await waitFor(() => expect(recorder.startRecorder).toHaveBeenCalled());
  act(() => void window.dispatchEvent(new Event("storage")));
  await waitFor(() => expect(recorder.stopRecorder).toHaveBeenCalled());
  expect(screen.getByRole("button", { name: /Screen recording is off/ })).toBeInTheDocument();
});
