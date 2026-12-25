import { mq } from "@shared/utils/mediaQueries";
import styled, { css } from "styled-components";

import { FACE_COLUMNS, FACE_ROWS, FACES_PICTURE } from "./faceCatalog";

const ring = css`
  outline: 3px solid ${({ theme }) => theme.colors.accentPrimary};
  outline-offset: 2px;
`;

/** One line of a player's page: what it is, the control, and how it is now. */
export const ControlRow = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  min-height: ${({ theme }) => theme.sizes.btnLg};
  margin-bottom: ${({ theme }) => theme.spacing.sm};
`;

export const ControlLabel = styled.label`
  flex: none;
  width: 84px;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.md};
`;

export const ControlValue = styled.output`
  flex: none;
  width: 88px;
  font-size: ${({ theme }) => theme.fontSizes.md};
  text-align: right;
`;

export const ControlNote = styled.p`
  margin: 0 0 ${({ theme }) => theme.spacing.sm};
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.base};
  line-height: 1.35;
`;

export const Slider = styled.input`
  flex: 1;
  width: 100%;
  min-width: 0;
  height: ${({ theme }) => theme.sizes.btnLg};
  margin: 0;
  accent-color: ${({ theme }) => theme.colors.accentPrimary};
  cursor: pointer;

  &:disabled {
    cursor: not-allowed;
  }
`;

export const StepperButton = styled.button`
  flex: none;
  width: ${({ theme }) => theme.sizes.btnLg};
  height: ${({ theme }) => theme.sizes.btnLg};
  color: ${({ theme }) => theme.colors.textLink};
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.lg};
  font: inherit;
  font-size: ${({ theme }) => theme.fontSizes.f20};
  cursor: pointer;
  touch-action: manipulation;

  &:focus-visible {
    ${ring}
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
`;

/** A native control that covers its drawing, so that taps, arrow keys and screen readers work. */
const covering = css`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;
`;

// ── Faces ─────────────────────────────────────────────────────────────────────

/** Sized by whatever it is put in. */
export const FacePicture = styled.span<{ $at: string }>`
  display: block;
  background: ${({ theme }) => theme.colors.bgInput} url(${FACES_PICTURE});
  background-position: ${({ $at }) => $at};
  background-size: ${FACE_COLUMNS * 100}% ${FACE_ROWS * 100}%;
  border-radius: ${({ theme }) => theme.radii.md};
`;

/** All of them at once, without scrolling. */
export const FaceGrid = styled.fieldset`
  display: grid;
  grid-template-columns: repeat(${FACE_COLUMNS}, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.sm};
  min-width: 0;
  margin: 0;
  padding: 0;
  border: none;
`;

export const Tick = styled.span`
  position: absolute;
  top: -5px;
  left: -4px;
  display: none;
  place-items: center;
  width: 19px;
  height: 19px;
  color: ${({ theme }) => theme.colors.btnPrimaryText};
  background: ${({ theme }) => theme.colors.accentPrimary};
  border-radius: ${({ theme }) => theme.radii.full};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  pointer-events: none;
`;

export const FaceOption = styled.label`
  position: relative;
  display: block;
  height: ${({ theme }) => theme.sizes.btnLg};

  > input {
    ${covering}
  }

  > ${FacePicture} {
    height: 100%;
  }

  > :checked ~ ${FacePicture} {
    outline: 3px solid ${({ theme }) => theme.colors.textPrimary};
    outline-offset: -1px;
  }

  > :checked ~ ${Tick} {
    display: grid;
  }

  > :focus-visible ~ ${FacePicture} {
    ${ring}
  }

  ${mq.desktop} {
    height: 64px;
  }
`;

/** The number of the teammate who has the face already. */
export const WornBy = styled.span`
  position: absolute;
  top: 0;
  right: 0;
  padding: 0 ${({ theme }) => theme.spacing.s3};
  color: ${({ theme }) => theme.colors.brandCream};
  background: ${({ theme }) => theme.colors.bgGame};
  border-radius: 0 ${({ theme }) => theme.radii.md} 0 ${({ theme }) => theme.radii.md};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: 600;
  line-height: 15px;
  pointer-events: none;
`;

// ── Colors ────────────────────────────────────────────────────────────────────

export const SwatchRow = styled.div`
  display: flex;
  flex: 1;
  min-width: 0;
`;

export const SwatchDot = styled.span<{ $color: string }>`
  display: grid;
  place-items: center;
  width: min(34px, 100% - 4px);
  aspect-ratio: 1;
  color: ${({ theme }) => theme.colors.textLink};
  background: ${({ $color }) => $color};
  border: 1px solid ${({ theme }) => theme.colors.textDimmer};
  border-radius: ${({ theme }) => theme.radii.full};
  font-size: ${({ theme }) => theme.fontSizes.f20};
`;

export const Swatch = styled.label`
  position: relative;
  display: grid;
  flex: 1;
  place-items: center;
  height: ${({ theme }) => theme.sizes.btnLg};

  > input {
    ${covering}
  }

  > :checked ~ ${SwatchDot} {
    box-shadow:
      0 0 0 2px ${({ theme }) => theme.colors.bgGame},
      0 0 0 4px ${({ theme }) => theme.colors.textPrimary};
  }

  > :checked ~ ${Tick} {
    display: grid;
  }

  > :focus-visible ~ ${SwatchDot} {
    ${ring}
  }
`;

// ── A few choices side by side ────────────────────────────────────────────────

export const Choices = styled.div`
  display: flex;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.lg};

  &:has(:focus-visible) {
    ${ring}
  }
`;

export const Choice = styled.label`
  position: relative;
  flex: 1;
  color: ${({ theme }) => theme.colors.textLink};
  font-size: ${({ theme }) => theme.fontSizes.md};
  text-align: center;

  & + & {
    border-left: 1px solid ${({ theme }) => theme.colors.borderPanel};
  }

  > input {
    ${covering}
  }

  > span {
    display: grid;
    place-items: center;
    min-height: ${({ theme }) => theme.sizes.btnLg};
  }

  > :checked + span {
    color: ${({ theme }) => theme.colors.textPrimary};
    background: ${({ theme }) => theme.colors.borderCard};
    box-shadow: inset 0 -3px ${({ theme }) => theme.colors.accentPrimary};
    font-weight: 700;
  }
`;

export const ToggleTrack = styled.span`
  position: relative;
  flex: none;
  width: 34px;
  height: 20px;
  background: ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.pill};

  &::after {
    content: "";
    position: absolute;
    top: 2px;
    left: 2px;
    width: 16px;
    height: 16px;
    background: ${({ theme }) => theme.colors.textMuted};
    border-radius: ${({ theme }) => theme.radii.full};
  }
`;

export const Toggle = styled.label`
  position: relative;
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.sm};
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding: 0 ${({ theme }) => theme.spacing.md};
  color: ${({ theme }) => theme.colors.textLink};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.lg};
  font-size: ${({ theme }) => theme.fontSizes.md};

  > input {
    ${covering}
  }

  &:has(:focus-visible) {
    ${ring}
  }

  &:has(:checked) {
    color: ${({ theme }) => theme.colors.textPrimary};
  }

  > :checked ~ ${ToggleTrack} {
    background: ${({ theme }) => theme.colors.accentPrimary};

    &::after {
      left: 16px;
      background: ${({ theme }) => theme.colors.btnPrimaryText};
    }
  }
`;
