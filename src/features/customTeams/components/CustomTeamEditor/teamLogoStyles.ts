import styled from "styled-components";

import { SwatchRadio } from "./teamColorsStyles";

export const LogoLayout = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.lg};
  margin-bottom: ${({ theme }) => theme.spacing.lg};

  & > div {
    flex: 1 1 200px;
  }
`;

export const LogoButtons = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm};
  margin-top: ${({ theme }) => theme.spacing.md};

  & > [aria-disabled="true"] {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

export const OnUniforms = styled.label`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  min-height: 44px;
  color: ${({ theme }) => theme.colors.textBody};
  font-size: ${({ theme }) => theme.fontSizes.base};
  cursor: pointer;

  & > input {
    accent-color: ${({ theme }) => theme.colors.accentPrimary};
    cursor: pointer;
  }
`;

export const MascotGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(68px, 1fr));
  gap: ${({ theme }) => theme.spacing.xs};
  margin-top: ${({ theme }) => theme.spacing.sm};
`;

export const MascotLabel = styled.label`
  position: relative;
  display: grid;
  place-items: center;
  cursor: pointer;
`;

export const MascotPicture = styled.span`
  display: block;
  padding: ${({ theme }) => theme.spacing.xs};
  border-radius: ${({ theme }) => theme.radii.lg};
  line-height: 0;
`;

/** Invisible but still focusable, so the group works with arrow keys and screen readers. */
export const MascotRadio = styled(SwatchRadio)`
  &:checked + ${MascotPicture} {
    outline: 3px solid ${({ theme }) => theme.colors.textPrimary};
  }

  &:focus-visible + ${MascotPicture} {
    outline: 3px solid ${({ theme }) => theme.colors.accentPrimary};
  }
`;
