import "@blipit/testing/setup/setup";

import * as React from "react";

import { theme } from "@shared/theme";
import { ThemeProvider } from "styled-components";

import { takeTurn } from "@test/helpers/takeTurn";

vi.mock("@testing-library/react", async (importActual) => {
  const actual = await importActual<typeof import("@testing-library/react")>();

  const ThemeWrapper: React.FunctionComponent<{ children: React.ReactNode }> = ({ children }) =>
    React.createElement(ThemeProvider, { theme }, children);

  return {
    ...actual,
    render: (
      ui: React.ReactNode,
      options?: Parameters<typeof actual.render>[1],
    ): ReturnType<typeof actual.render> => {
      const OriginalWrapper = options?.wrapper;
      const CombinedWrapper: React.FunctionComponent<{ children: React.ReactNode }> = ({
        children,
      }) =>
        React.createElement(
          ThemeWrapper,
          null,
          OriginalWrapper ? React.createElement(OriginalWrapper, null, children) : children,
        );
      return actual.render(ui, { ...options, wrapper: CombinedWrapper });
    },
  };
});

vi.mock("@feat/teamLogos/hooks/useLogoArt", () => ({ useLogoArt: () => null }));

afterEach(takeTurn);
