import styled from "styled-components";

export const ModelFrame = styled.div`
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 5 / 4;
  max-width: 560px;
  margin: 0 auto;
  overflow: hidden;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-radius: ${({ theme }) => theme.radii.lg};
  cursor: grab;
  /* Sideways drags turn the players; up and down still scrolls the page. */
  touch-action: pan-y;
`;

export const CanvasHolder = styled.div`
  position: absolute;
  inset: 0;

  & > canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
`;

export const ModelNote = styled.p`
  position: relative;
  display: grid;
  justify-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  margin: 0;
  padding: ${({ theme }) => theme.spacing.md};
  text-align: center;
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: ${({ theme }) => theme.fontSizes.base};
`;

/** Names the uniforms, each under its player. */
export const Captions = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  max-width: 480px;
  margin: ${({ theme }) => theme.spacing.xs} auto 0;
  text-align: center;
`;

export const Caption = styled.span`
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.sm};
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
