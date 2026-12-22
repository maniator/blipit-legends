import { mq } from "@shared/utils/mediaQueries";
import styled, { css } from "styled-components";

const focusRing = css`
  /* Tabbing backwards must not leave it under the panel's sticky title. */
  scroll-margin: ${({ theme }) => `calc(${theme.sizes.btnLg} + ${theme.spacing.lg})`} 0
    ${({ theme }) => theme.spacing.sm};
  &:focus-visible {
    outline: 3px solid ${({ theme }) => theme.colors.accentBright};
    outline-offset: 2px;
  }
`;

/** A row to itself: the words need the width. */
export const Picker = styled.div`
  flex: 1 1 100%;
  min-width: 0;
  text-align: left;

  > * {
    max-width: ${({ theme }) => theme.sizes.strategyPicker};
  }
`;

export const OpenButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.sm};
  width: 100%;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding: ${({ theme }) => theme.spacing.s6} ${({ theme }) => theme.spacing.md};
  background: ${({ theme }) => theme.colors.bgInput};
  color: ${({ theme }) => theme.colors.textPrimary};
  border: 1px solid ${({ theme }) => theme.colors.textSecondaryLink};
  border-radius: ${({ theme }) => theme.radii.lg};
  font-family: inherit;
  font-size: ${({ theme }) => theme.fontSizes.md};
  text-align: left;
  cursor: pointer;
  ${focusRing}
`;

export const Current = styled.strong`
  color: inherit;
`;

export const Arrow = styled.span<{ $open: boolean }>`
  color: inherit;
  transform: ${({ $open }) => ($open ? "rotate(180deg)" : "none")};
`;

export const Effect = styled.span`
  display: block;
  margin-top: ${({ theme }) => theme.spacing.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-weight: 400;
  line-height: 1.35;
`;

export const Choices = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.s6};
  width: 100%;
  margin-top: ${({ theme }) => theme.spacing.sm};
`;

export const Choice = styled.button<{ $chosen: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.sm};
  width: 100%;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding: ${({ theme }) => theme.spacing.s6} ${({ theme }) => theme.spacing.md};
  background: ${({ theme }) => theme.colors.bgInput};
  color: ${({ theme }) => theme.colors.textPrimary};
  border: 2px solid
    ${({ $chosen, theme }) => ($chosen ? theme.colors.accentPrimary : theme.colors.borderForm)};
  border-radius: ${({ theme }) => theme.radii.lg};
  font-family: inherit;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: ${({ theme }) => theme.colors.helpButtonBgHover};
  }
  ${focusRing}
`;

export const Name = styled.span`
  display: block;
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 700;

  & + ${Effect} {
    margin-top: 0;
  }
`;

export const Mark = styled.span`
  flex-shrink: 0;
  color: ${({ theme }) => theme.colors.accentPrimary};

  svg,
  path {
    color: inherit;
  }
`;

/** Phones: every strategy at once, over the bottom of the screen. */
export const Sheet = styled.div`
  && {
    position: fixed;
    inset: auto 0 0;
    width: 100%;
    max-width: none;
  }
  z-index: 1;
  max-height: 88dvh;
  margin: 0;
  padding: 0 ${({ theme }) => theme.spacing.md}
    calc(${({ theme }) => theme.spacing.s14} + env(safe-area-inset-bottom, 0px));
  overflow-y: auto;
  overscroll-behavior: contain;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 0;
  border-top: 2px solid ${({ theme }) => theme.colors.textSecondaryLink};
  border-radius: ${({ theme }) => theme.radii.dialog} ${({ theme }) => theme.radii.dialog} 0 0;
  text-align: left;

  ${Effect} {
    font-size: ${({ theme }) => theme.fontSizes.md};
  }

  ${mq.motionOk} {
    animation: strategy-sheet-in 0.2s ease-out;
  }
  @keyframes strategy-sheet-in {
    from {
      transform: translateY(100%);
    }
  }

  /* Held sideways there is no height for five rows. */
  ${mq.phoneLandscape} {
    ${Choices} {
      display: grid;
      grid-template-columns: 1fr 1fr;
    }
  }
`;

export const SheetHeader = styled.div`
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: ${({ theme }) => theme.colors.bgSurface};
`;

export const SheetTitle = styled.h2`
  margin: 0;
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: ${({ theme }) => theme.fontSizes.dialogTitle};
  font-weight: 700;
`;

export const CloseButton = styled.button`
  display: grid;
  place-items: center;
  width: ${({ theme }) => theme.sizes.btnLg};
  height: ${({ theme }) => theme.sizes.btnLg};
  background: none;
  border: 0;
  color: ${({ theme }) => theme.colors.textPrimary};
  cursor: pointer;
  ${focusRing}
`;
