import { GamePlaceProvider } from "@feat/gameplay/context/gamePlace";
import { GameContext } from "@feat/gameplay/context/index";
import { theme } from "@shared/theme";
import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { describe, expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";
import { makeContextValue } from "@test/testHelpers";

import FinalCard from ".";

describe("FinalCard", () => {
  it("leads back to the schedule after a league game", () => {
    const onNewGame = vi.fn();
    render(
      <ThemeProvider theme={theme}>
        <GameContext.Provider value={makeContextValue(playGame(5).final)}>
          <GamePlaceProvider value={{ leadsTo: "schedule" }}>
            <FinalCard
              onNewGame={onNewGame}
              isCommitting={false}
              onWatchHighlights={null}
              onHide={vi.fn()}
            />
          </GamePlaceProvider>
        </GameContext.Provider>
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Back to schedule" }));
    expect(onNewGame).toHaveBeenCalled();
  });
});
