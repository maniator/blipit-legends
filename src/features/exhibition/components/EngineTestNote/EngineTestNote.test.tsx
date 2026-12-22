import { isNewEngineOn, setEngineTrial } from "@feat/gameplay/engineAdapter/switch";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import EngineTestNote from ".";

describe("EngineTestNote", () => {
  afterEach(() => localStorage.clear());

  it("is only there while the new engine is tried out, and goes back to today's", () => {
    const { unmount } = render(<EngineTestNote />);
    expect(screen.queryByText("Trying the new engine")).not.toBeInTheDocument();
    unmount();
    setEngineTrial(true);
    render(<EngineTestNote />);
    expect(screen.getByText("Trying the new engine")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("engine-trial-off"));
    expect(screen.queryByText("Trying the new engine")).not.toBeInTheDocument();
    expect(isNewEngineOn()).toBe(false);
  });
});
