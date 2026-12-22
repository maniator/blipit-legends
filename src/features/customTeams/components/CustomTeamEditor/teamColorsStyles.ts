import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

import { FieldHint } from "./styles";

/** On short, wide screens the uniforms stay beside the swatches, so every pick can be seen. */
export const ColorsLayout = styled.div`
  ${mq.shortNotMobile} {
    display: grid;
    grid-template-columns: 256px minmax(0, 1fr);
    gap: ${({ theme }) => theme.spacing.xl};
    align-items: start;
  }
`;

export const PreviewColumn = styled.div`
  ${mq.shortNotMobile} {
    position: sticky;
    top: ${({ theme }) => theme.spacing.sm};
  }
`;

/** Keeps the note about road games clear of the swatches below it. */
export const RoadHint = styled(FieldHint)`
  margin-bottom: ${({ theme }) => theme.spacing.lg};
`;

/** Keeps the reset button clear of the hint above it. */
export const ResetRow = styled.div`
  margin-top: ${({ theme }) => theme.spacing.md};
`;

export const PreviewRow = styled.div`
  display: flex;
  justify-content: center;
  margin: ${({ theme }) => theme.spacing.sm} 0 ${({ theme }) => theme.spacing.md};
`;

export const UniformRow = styled.div`
  display: flex;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing.xxxl};
  margin-bottom: ${({ theme }) => theme.spacing.md};
`;

export const UniformFigure = styled.figure`
  margin: 0;
  text-align: center;
`;

export const UniformSvg = styled.svg`
  display: block;
  width: 112px;
  height: 140px;
  padding: ${({ theme }) => theme.spacing.xs};
  background: ${({ theme }) => theme.colors.fieldGrass};
  border-radius: ${({ theme }) => theme.radii.lg};
`;

export const UniformCaption = styled.figcaption`
  margin-top: ${({ theme }) => theme.spacing.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.sm};
`;

export const ColorFieldset = styled.fieldset`
  min-width: 0;
  margin: 0 0 ${({ theme }) => theme.spacing.lg};
  padding: 0;
  border: none;
`;

export const ColorLegend = styled.legend`
  padding: 0;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.md};

  & strong {
    color: ${({ theme }) => theme.colors.textPrimary};
  }
`;

export const SwatchGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, ${({ theme }) => theme.sizes.btnLg});
`;

/** The 44px tap area around a smaller swatch. */
export const SwatchLabel = styled.label`
  position: relative;
  display: grid;
  place-items: center;
  height: ${({ theme }) => theme.sizes.btnLg};
  cursor: pointer;
`;

export const Swatch = styled.span`
  /* High contrast themes would otherwise paint every swatch the same. */
  forced-color-adjust: none;
  width: ${({ theme }) => theme.sizes.inputMd};
  height: ${({ theme }) => theme.sizes.inputMd};
  border: 1px solid ${({ theme }) => theme.colors.borderWhiteAlpha};
  border-radius: ${({ theme }) => theme.radii.full};
`;

/** Invisible but still focusable, so the group works with arrow keys and screen readers. */
export const SwatchRadio = styled.input`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;

  &:checked + ${Swatch} {
    outline: 3px solid ${({ theme }) => theme.colors.textPrimary};
    outline-offset: 2px;
  }

  &:focus-visible + ${Swatch} {
    outline: 3px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

export const CustomColorLabel = styled.label`
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  min-height: ${({ theme }) => theme.sizes.btnLg};
  color: ${({ theme }) => theme.colors.textSecondaryLink};
  font-size: ${({ theme }) => theme.fontSizes.base};
  cursor: pointer;
`;

export const CustomColorInput = styled.input`
  width: ${({ theme }) => theme.sizes.btnLg};
  height: ${({ theme }) => theme.sizes.inputMd};
  padding: ${({ theme }) => theme.spacing.xxs};
  background: ${({ theme }) => theme.colors.bgInput};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.md};
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;
