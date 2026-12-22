import styled from "styled-components";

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
