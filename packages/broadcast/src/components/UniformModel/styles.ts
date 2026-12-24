import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

import { QuietButton } from "../shared.styles";

/** As large as whatever it is put in. */
export const ModelFrame = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: ${({ theme }) => theme.colors.fieldGrass};
  border-radius: ${({ theme }) => theme.radii.lg};
  cursor: grab;
  /* Sideways drags turn the players; up and down still scrolls the page. */
  touch-action: pan-y;
`;

export const ModelPicture = styled.div`
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
`;

export const CanvasHolder = styled.div<{ $shown: boolean }>`
  position: absolute;
  inset: 0;
  visibility: ${({ $shown }) => ($shown ? "visible" : "hidden")};

  & > canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
`;

export const StandIn = styled.div`
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
`;

/** At the foot of the picture, so that it doesn't cover the drawing. */
export const ModelNote = styled.p`
  position: absolute;
  bottom: ${({ theme }) => theme.spacing.sm};
  left: 50%;
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  width: max-content;
  max-width: calc(100% - ${({ theme }) => theme.spacing.lg});
  margin: 0;
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.md};
  transform: translateX(-50%);
  color: ${({ theme }) => theme.colors.textPrimary};
  background: ${({ theme }) => theme.colors.bgSurface};
  border-radius: ${({ theme }) => theme.radii.lg};
  font-size: ${({ theme }) => theme.fontSizes.base};
`;

/** At both edges, where the buttons cover nobody. */
export const TurnButtons = styled.div`
  position: absolute;
  inset: 0 ${({ theme }) => theme.spacing.sm};
  display: flex;
  align-items: center;
  justify-content: space-between;
  pointer-events: none;

  > button {
    pointer-events: auto;
  }
`;

export const TurnButton = styled.button`
  display: grid;
  place-items: center;
  width: ${({ theme }) => theme.sizes.btnLg};
  height: ${({ theme }) => theme.sizes.btnLg};
  color: ${({ theme }) => theme.colors.textPrimary};
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.full};
  font-size: ${({ theme }) => theme.fontSizes.lg};
  cursor: pointer;

  ${mq.canHover} {
    &:hover {
      border-color: ${({ theme }) => theme.colors.textSecondaryLink};
    }
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

export const PreviewActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing.xs};
  padding: ${({ theme }) => theme.spacing.xs};
  background: ${({ theme }) => theme.colors.bgSurface};
`;

export const FaceButton = styled(QuietButton)``;

export const EquipmentButton = FaceButton;
