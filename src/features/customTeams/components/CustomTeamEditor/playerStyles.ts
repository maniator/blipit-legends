import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

/** The tabs of a player. All of them fit side by side on the narrowest phone. */
export const PlayerTabs = styled.div`
  display: flex;
  flex: none;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderPanel};
`;

export const PlayerTabButton = styled.button`
  flex: 1 1 auto;
  min-height: ${({ theme }) => theme.sizes.btnXl};
  padding: 0 ${({ theme }) => theme.spacing.xxs};
  color: ${({ theme }) => theme.colors.textLink};
  background: transparent;
  border: none;
  border-bottom: 3px solid transparent;
  font: inherit;
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 600;
  cursor: pointer;
  touch-action: manipulation;

  &[aria-selected="true"] {
    color: ${({ theme }) => theme.colors.textPrimary};
    border-bottom-color: ${({ theme }) => theme.colors.accentPrimary};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: -2px;
  }
`;

/** Marks what was changed by hand. */
export const ChangedDot = styled.span`
  display: inline-block;
  width: 7px;
  height: 7px;
  margin: 0 0 ${({ theme }) => theme.spacing.s6} ${({ theme }) => theme.spacing.xxs};
  background: ${({ theme }) => theme.colors.accentPrimary};
  border-radius: ${({ theme }) => theme.radii.full};
`;

/** A long list scrolls in here on a phone, while everything around it stays. */
export const PlayerPanel = styled.fieldset`
  min-width: 0;
  margin: 0;
  padding: ${({ theme }) => theme.spacing.sm} 0 0;
  border: none;

  &:disabled {
    opacity: 0.6;
  }
`;

export const InfoGrid = styled.div<{ $short?: boolean }>`
  display: grid;
  grid-template-columns: ${({ $short }) => ($short ? "minmax(0, 1fr) 84px" : "1fr 1fr")};
  gap: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.md};
  margin-bottom: ${({ theme }) => theme.spacing.xs};

  select {
    width: 100%;
  }
`;

/** Over the picture: a button at a lower corner. */
export const PictureButton = styled.button<{ $side: "left" | "right" }>`
  position: absolute;
  bottom: ${({ theme }) => theme.spacing.s6};
  ${({ $side }) => $side}: ${({ theme }) => theme.spacing.sm};
  z-index: 1;
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.s7};
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding: 0 ${({ theme }) => theme.spacing.md};
  color: ${({ theme }) => theme.colors.textPrimary};
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.pill};
  font: inherit;
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-weight: 600;
  cursor: pointer;
  touch-action: manipulation;

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }

  ${mq.canHover} {
    &:hover {
      border-color: ${({ theme }) => theme.colors.textSecondaryLink};
    }
  }
`;

/** Over the picture, at the top: something about what is shown. */
export const PictureMessage = styled.p`
  position: absolute;
  top: ${({ theme }) => theme.spacing.s6};
  left: 50%;
  z-index: 1;
  max-width: 94%;
  margin: 0;
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.md};
  overflow: hidden;
  transform: translateX(-50%);
  color: ${({ theme }) => theme.colors.textPrimary};
  background: ${({ theme }) => theme.colors.bgSurface};
  border-radius: ${({ theme }) => theme.radii.dialog};
  font-size: ${({ theme }) => theme.fontSizes.base};
  text-overflow: ellipsis;
  white-space: nowrap;

  &:empty {
    display: none;
  }
`;

/** Somebody's face beside their uniform, until the 3D is ready or where it can't run. */
export const PlayerDrawing = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
`;

export const StillFace = styled.div`
  flex: none;
  height: 60%;
  max-width: 50%;
  aspect-ratio: 159 / 138;

  > span {
    height: 100%;
  }
`;

/** What was just undone, with the way to do it again. It goes by itself. */
export const Toast = styled.div`
  position: absolute;
  right: ${({ theme }) => theme.spacing.md};
  bottom: calc(100% + ${({ theme }) => theme.spacing.sm});
  left: ${({ theme }) => theme.spacing.md};
  z-index: 11;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.sm};
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.s14};
  color: ${({ theme }) => theme.colors.btnPrimaryText};
  background: ${({ theme }) => theme.colors.brandCream};
  border-radius: ${({ theme }) => theme.radii.xl};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 600;

  ${mq.desktop} {
    left: auto;
    width: 360px;
  }

  > button {
    min-height: ${({ theme }) => theme.sizes.btnLg};
    padding: 0 ${({ theme }) => theme.spacing.md};
    color: ${({ theme }) => theme.colors.brandTeal};
    background: transparent;
    border: none;
    font: inherit;
    font-weight: 700;
    text-decoration: underline;
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid ${({ theme }) => theme.colors.brandTeal};
    }
  }
`;

// ── Windows ───────────────────────────────────────────────────────────────────

export const WindowBody = styled.div`
  display: grid;
  gap: ${({ theme }) => theme.spacing.md};

  p {
    margin: 0;
  }
`;

/** Something to pick from in a window. Several can be on at once. */
export const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm};
`;

export const Chip = styled.button`
  flex: 1 1 auto;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding: 0 ${({ theme }) => theme.spacing.md};
  color: ${({ theme }) => theme.colors.textLink};
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.lg};
  font: inherit;
  cursor: pointer;

  &[aria-pressed="true"] {
    color: ${({ theme }) => theme.colors.textPrimary};
    background: ${({ theme }) => theme.colors.borderCard};
    border-color: ${({ theme }) => theme.colors.accentPrimary};
    box-shadow: inset 0 0 0 1px ${({ theme }) => theme.colors.accentPrimary};
    font-weight: 600;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
`;
