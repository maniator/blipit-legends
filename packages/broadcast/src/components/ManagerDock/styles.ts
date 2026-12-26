import styled from "styled-components";

import { cq } from "../containerQueries";

/**
 * Hosts Classic's manager components unchanged. Only their fit is adjusted here: touch-sized
 * controls, and the tuning sheet laid out inside the dock instead of over the page.
 */
export const ManagerScope = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};

  && button,
  && select {
    min-height: ${({ theme }) => theme.sizes.btnLg};
    max-width: 100%;
  }
  && button {
    min-width: ${({ theme }) => theme.sizes.btnLg};
  }
  && select {
    min-width: 0;
    background: ${({ theme }) => theme.colors.bgInput};
    border: 1px solid ${({ theme }) => theme.colors.borderForm};
    border-radius: ${({ theme }) => theme.radii.lg};
    color: ${({ theme }) => theme.colors.textPrimary};
    font-family: inherit;
    font-size: ${({ theme }) => theme.fontSizes.display};
  }
  && label {
    max-width: 100%;
    min-width: 0;
  }
  && label:has(input[type="checkbox"]) {
    min-height: ${({ theme }) => theme.sizes.btnLg};
  }
  && input[type="range"] {
    height: ${({ theme }) => theme.sizes.btnLg};
  }

  && [data-testid="manager-decision-tuning-container"] {
    width: 100%;
  }
  && [data-testid="manager-decision-tuning-container"] [role="dialog"] {
    position: static;
    min-width: 0;
    max-width: none;
    max-height: none;
    border-radius: ${({ theme }) => theme.radii.card};
  }
  && [data-testid="manager-decision-tuning-container"] > [aria-label^="Close"] {
    display: none;
  }
`;

export const DecisionRegion = styled.div<{ $yields: boolean }>`
  pointer-events: auto;
  flex-shrink: 0;
  max-height: 100%;
  overflow-y: auto;
  border-radius: ${({ theme }) => theme.radii.xl};

  ${cq.phone} {
    display: ${({ $yields }) => ($yields ? "none" : "block")};
  }

  &:focus {
    outline: none;
  }
  &:focus-visible {
    outline: 3px solid ${({ theme }) => theme.colors.accentBright};
    outline-offset: -3px;
  }

  && [data-testid="manager-decision-panel"] {
    width: 100%;
    margin-top: 0;
    padding: ${({ theme }) => theme.spacing.md};
  }
  && [data-testid="pinch-hitter-select"] {
    width: 100%;
  }
  ${cq.squat} {
    && [data-testid="manager-decision-panel"] {
      gap: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.sm};
      padding: ${({ theme }) => theme.spacing.s6} ${({ theme }) => theme.spacing.sm};
    }
  }

  /* A pinch-hit choice carries many facts. Keep the timer and the buttons in view above them;
     only plain text moves, so the focus order is unchanged. */
  && [data-testid="manager-decision-panel"]:has([data-testid="pinch-hitter-select"]) {
    > div {
      order: 1;
    }
    > select,
    > button {
      order: 2;
    }
    > span:not(:first-child) {
      order: 3;
    }
  }

  /* Likewise when every strategy is spelled out: the timer goes above the list. */
  && [data-testid="manager-decision-panel"] > [role="group"] {
    order: 1;
  }
`;
