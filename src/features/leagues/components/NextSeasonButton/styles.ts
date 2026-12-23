import { mq } from "@shared/utils/mediaQueries";
import { Link } from "react-router";
import styled, { css } from "styled-components";

export const NextSteps = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.md};
  margin-bottom: ${({ theme }) => theme.spacing.md};
`;

const button = css`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  min-height: ${({ theme }) => theme.sizes.btnXl};
  padding: ${({ theme }) => `${theme.spacing.sm} ${theme.spacing.xl}`};
  border-radius: ${({ theme }) => theme.radii.lg};
  font-size: ${({ theme }) => theme.fontSizes.bodyLg};
  font-weight: 700;
  text-decoration: none;
  overflow-wrap: anywhere;

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }

  ${mq.mobile} {
    flex: 1 1 auto;
  }
`;

const playButton = css`
  ${button}
  gap: ${({ theme }) => theme.spacing.sm};
  /* Seen only where the system replaces the colors. */
  border: 1px solid transparent;
  font-family: inherit;
  cursor: pointer;
  --icon-accent: currentColor;

  /* A row of its own, or the next button moves under the finger while this one says "Starting…". */
  ${mq.mobile} {
    flex-basis: 100%;
  }

  background: ${({ theme }) => theme.colors.accentPrimary};
  color: ${({ theme }) => theme.colors.btnPrimaryText};

  &:hover:not(:disabled) {
    background: ${({ theme }) => theme.colors.accentBright};
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

export const PlayButton = styled.button`
  ${playButton}
`;

export const PlayLink = styled(Link)`
  ${playButton}
`;

const outline = css`
  ${button}
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  color: ${({ theme }) => theme.colors.textLink};

  &:hover {
    border-color: ${({ theme }) => theme.colors.textLink};
  }
`;

/** For a list of leagues, where one bright button each would shout. */
export const QuietPlayButton = styled.button`
  ${outline}
  gap: ${({ theme }) => theme.spacing.sm};
  background: none;
  font-family: inherit;
  cursor: pointer;
  --icon-accent: currentColor;

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

export const StepLink = styled(Link)`
  ${outline}
`;

export const Problem = styled.p.attrs({ role: "alert" })`
  flex-basis: 100%;
  margin: 0;
  color: ${({ theme }) => theme.colors.textDanger};
  font-size: ${({ theme }) => theme.fontSizes.body};
`;
