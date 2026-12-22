import styled from "styled-components";

export const ModelFrame = styled.div`
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 5 / 4;
  max-width: 560px;
  margin: 0 auto;
  overflow: hidden;
  background: ${({ theme }) => theme.colors.fieldGrass};
  border-radius: ${({ theme }) => theme.radii.lg};
  cursor: grab;
  /* Sideways drags turn the players; up and down still scrolls the page. */
  touch-action: pan-y;
`;

export const ModelCanvas = styled.canvas`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
`;

export const ModelNote = styled.p`
  position: relative;
  margin: 0;
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: ${({ theme }) => theme.fontSizes.base};
`;

export const TurnLabel = styled.label`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing.md};
  min-height: ${({ theme }) => theme.sizes.btnLg};
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.md};
`;

export const TurnSlider = styled.input`
  flex: 0 1 220px;
  min-width: 0;
  accent-color: ${({ theme }) => theme.colors.accentPrimary};
  height: ${({ theme }) => theme.sizes.btnLg};
`;
