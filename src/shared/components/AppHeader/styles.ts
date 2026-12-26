import { mq } from "@shared/utils/mediaQueries";
import styled, { css } from "styled-components";

export const frame = css`
  width: min(94%, ${({ theme }) => theme.sizes.frame});
  margin-inline: auto;
  padding-inline: max(0px, env(safe-area-inset-left) - 3vw)
    max(0px, env(safe-area-inset-right) - 3vw);
`;

export const Bar = styled.header`
  position: sticky;
  top: 0;
  z-index: 15;
  background: ${({ theme }) => theme.colors.bgGameDeep};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderPanel};
  padding-top: env(safe-area-inset-top);
  max-height: 75dvh;
  overflow-y: auto;

  /* Keep the full target in view when focus scrolls the header into a short landscape screen. */
  :is(a, button, input, select) {
    scroll-margin-block: ${({ theme }) => theme.spacing.xs};
  }
  :is(a, button, input, select):focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentBright};
    outline-offset: -2px;
  }
`;

export const Row = styled.div`
  ${frame}
  display:flex;
  align-items: center;
  justify-content: space-between;
  min-height: 75px;
  ${mq.mobile} {
    min-height: 62px;
  }
  ${mq.phoneLandscape} {
    min-height: ${({ theme }) => theme.sizes.btnXl};
  }
`;

export const Tools = styled.nav`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.s6};
  ${mq.mobile} {
    gap: 0;
  }
`;

export const Label = styled.span`
  color: inherit;
  display: none;
  ${mq.desktop} {
    display: inline;
  }
`;

export const Control = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing.sm};
  cursor: pointer;
  border: none;
  border-radius: ${({ theme }) => theme.radii.lg};
  background: transparent;
  font-size: ${({ theme }) => theme.fontSizes.subLg};
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
  padding: 0;
  color: ${({ theme }) => theme.colors.textMuted};
  min-width: ${({ theme }) => theme.sizes.btnLg};
  min-height: ${({ theme }) => theme.sizes.btnLg};
  ${mq.desktop} {
    padding-inline: ${({ theme }) => theme.spacing.md};
  }

  &:hover,
  &[aria-expanded="true"] {
    color: ${({ theme }) => theme.colors.textDialog};
    background: ${({ theme }) => theme.colors.bgInput};
  }
  &:active {
    background: ${({ theme }) => theme.colors.bgNavActive};
  }
  &[aria-current],
  &[data-active="true"] {
    color: ${({ theme }) => theme.colors.accentPrimary};
    box-shadow: inset 0 -3px currentColor;
  }
`;

export const More = styled(Control)`
  flex-direction: column;
  gap: 0;
  font-size: ${({ theme }) => theme.fontSizes.xs};
`;

export const Brand = styled.a`
  min-width: 0;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  display: flex;
  align-items: center;
  text-decoration: none;
  border-radius: ${({ theme }) => theme.radii.md};
  &:hover {
    filter: brightness(1.18);
  }
  &:active {
    opacity: 0.8;
  }
`;

export const Panel = styled.section`
  ${frame}
  border-top:1px solid ${({ theme }) => theme.colors.borderPanel};
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  padding-block: ${({ theme }) => theme.spacing.sm};
  gap: ${({ theme }) => theme.spacing.sm};
  ${Label} {
    display: inline;
  }
  ${mq.phone} {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    ${Control} {
      justify-content: flex-start;
      padding-inline: ${({ theme }) => theme.spacing.sm};
    }
  }
`;
