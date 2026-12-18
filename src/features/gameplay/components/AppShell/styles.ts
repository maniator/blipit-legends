import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

/** Keep the source field measurable. display:none collapses WebGL to 1px. */
export const GameSlot = styled.div`
  display: contents;
  &[inert] {
    display: block;
    position: fixed;
    inset: 0;
    visibility: hidden;
    pointer-events: none;
    overflow: hidden;
  }
`;

/** Fixed volume bar shown on all non-game routes. */
export const AppVolumeBar = styled.div`
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: 20;
  display: flex;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing.lg};
  flex-wrap: wrap;
  padding: ${({ theme }) => theme.spacing.s10} ${({ theme }) => theme.spacing.lg}
    calc(${({ theme }) => theme.spacing.s10} + env(safe-area-inset-bottom))
    ${({ theme }) => theme.spacing.lg};
  background: ${({ theme }) => theme.colors.overlayLight};
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);

  ${mq.noHover} {
    /* A solid surface keeps the controls distinct from rows scrolling beneath them. */
    background: ${({ theme }) => theme.colors.bgVoid};
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    padding-block: 0 env(safe-area-inset-bottom);
    padding-inline: max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-left))
      max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-right));
  }
`;
