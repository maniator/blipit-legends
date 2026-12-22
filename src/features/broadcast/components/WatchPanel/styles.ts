import styled from "styled-components";

export const Ways = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, auto));
  gap: ${({ theme }) => theme.spacing.xs};
  padding: ${({ theme }) => theme.spacing.xxs};
  background: ${({ theme }) => theme.colors.bgInputSm};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.pill};
`;

export const Way = styled.label`
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding: 0 ${({ theme }) => theme.spacing.sm};
  border-radius: ${({ theme }) => theme.radii.pill};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 600;
  text-align: center;
  cursor: pointer;

  input {
    position: absolute;
    inset: 0;
    margin: 0;
    opacity: 0;
    cursor: inherit;
  }
  &:has(input:checked) {
    background: ${({ theme }) => theme.colors.accentPrimary};
    color: ${({ theme }) => theme.colors.btnPrimaryText};
  }
  &:has(input:disabled) {
    opacity: 0.5;
    cursor: default;
  }
  &:has(input:focus-visible) {
    outline: 3px solid ${({ theme }) => theme.colors.accentBright};
    outline-offset: 2px;
  }
`;

export const Hint = styled.p`
  margin: ${({ theme }) => theme.spacing.xs} 0;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.base};
`;

export const Map = styled.svg`
  display: block;
  width: 100%;
  max-height: 300px;
  touch-action: pan-y;
`;

export const Grass = styled.path`
  fill: ${({ theme }) => theme.colors.fieldGrass};
`;

export const Infield = styled.path`
  fill: ${({ theme }) => theme.colors.fieldDirt};
`;

export const Video = styled.rect`
  fill: ${({ theme }) => theme.colors.accentBright};
`;

export const SectionShape = styled.path<{ $chosen: boolean }>`
  fill: ${({ theme, $chosen }) => ($chosen ? theme.colors.accentPrimary : theme.colors.bgInput)};
  stroke: ${({ theme }) => theme.colors.borderForm};
  stroke-width: 0.6;
  cursor: pointer;

  &:hover {
    fill: ${({ theme }) => theme.colors.accentPrimary};
  }
`;

export const Here = styled.circle`
  fill: ${({ theme }) => theme.colors.textPrimary};
  stroke: ${({ theme }) => theme.colors.bgVoid};
  stroke-width: 1.5;
  pointer-events: none;
`;

/** The names are long, so the list gets a line to itself. */
export const Sections = styled.div`
  display: grid;
`;

export const Slider = styled.div`
  display: grid;
  grid-template-columns: 5em minmax(0, 1fr);
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  font-size: ${({ theme }) => theme.fontSizes.md};

  input {
    width: 100%;
    height: ${({ theme }) => theme.sizes.btnLg};
    accent-color: ${({ theme }) => theme.colors.accentPrimary};
    cursor: pointer;
  }
`;

export const Favorites = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing.sm};
  padding: ${({ theme }) => theme.spacing.xs} 0 ${({ theme }) => theme.spacing.sm};
  overflow-x: auto;
  /* Fades out at the edges, where there is more to scroll to. */
  mask-image: linear-gradient(to right, transparent, #000 16px calc(100% - 16px), transparent);
  scroll-padding: 0 16px;

  &::before,
  &::after {
    content: "";
    flex: 0 0 4px;
  }

  button {
    flex-shrink: 0;
  }
`;
