import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export const Window = styled.dialog`
  box-sizing: border-box;
  width: min(420px, calc(100vw - 24px));
  max-height: calc(100dvh - 24px);
  padding: 0;
  overflow: hidden;
  background: ${({ theme }) => theme.colors.bgSurface};
  color: ${({ theme }) => theme.colors.textDialog};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.dialog};
  font-family: inherit;
  font-size: ${({ theme }) => theme.fontSizes.md};
  text-align: left;

  &[open] {
    display: flex;
    flex-direction: column;
  }

  &::backdrop {
    background: ${({ theme }) => theme.colors.overlayDark};
  }
`;

/** Long text scrolls, and the buttons below it stay in view. */
export const Body = styled.div`
  min-height: 0;
  overflow-y: auto;
  overflow-wrap: anywhere;
  padding: ${({ theme }) => theme.spacing.xl};
`;

export const Title = styled.h2`
  margin: 0 0 ${({ theme }) => theme.spacing.md};
  color: ${({ theme }) => theme.colors.accentPrimary};
  font-size: ${({ theme }) => theme.fontSizes.dialogTitle};
`;

export const Actions = styled.div`
  flex-shrink: 0;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.md};
  padding: ${({ theme }) => theme.spacing.lg} ${({ theme }) => theme.spacing.xl};
  border-top: 1px solid ${({ theme }) => theme.colors.borderFormAlpha30};
`;

const Button = styled.button`
  min-height: ${({ theme }) => theme.sizes.btnLg};
  min-width: ${({ theme }) => theme.sizes.btnLg};
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.xl};
  background: none;
  border: 1px solid;
  border-radius: ${({ theme }) => theme.radii.pill};
  font-family: inherit;
  font-size: ${({ theme }) => theme.fontSizes.md};
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

export const WayOutButton = styled(Button)`
  color: ${({ theme }) => theme.colors.textBody};
  border-color: ${({ theme }) => theme.colors.borderForm};

  ${mq.canHover} {
    &:hover {
      color: ${({ theme }) => theme.colors.textLink};
      border-color: ${({ theme }) => theme.colors.accentPrimary};
    }
  }
`;

export const GoAheadButton = styled(Button)<{ $isSafe?: boolean }>`
  color: ${({ theme, $isSafe }) =>
    $isSafe ? theme.colors.btnPrimaryText : theme.colors.dangerText};
  background: ${({ theme, $isSafe }) => ($isSafe ? theme.colors.accentPrimary : "none")};
  border-color: ${({ theme, $isSafe }) =>
    $isSafe ? theme.colors.accentPrimary : theme.colors.borderDanger};

  ${mq.canHover} {
    &:hover {
      background: ${({ theme, $isSafe }) =>
        $isSafe ? theme.colors.accentBright : theme.colors.dangerHoverBg};
      border-color: ${({ theme, $isSafe }) =>
        $isSafe ? theme.colors.accentBright : theme.colors.dangerHoverBorder};
    }
  }
`;
