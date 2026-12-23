import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

import { SwatchRadio } from "./teamColorsStyles";

export const JerseyGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
  gap: ${({ theme }) => theme.spacing.sm};
  margin-top: ${({ theme }) => theme.spacing.sm};

  /* Four across, so that the fronts fit in one row. */
  ${mq.mobile} {
    grid-template-columns: repeat(auto-fill, minmax(70px, 1fr));
  }
`;

export const JerseyLabel = styled.label`
  position: relative;
  display: block;
  cursor: pointer;
`;

export const JerseySvg = styled.svg`
  display: block;
  width: 100%;
  max-height: 110px;
  background: ${({ theme }) => theme.colors.fieldGrass};
  border-radius: ${({ theme }) => theme.radii.lg};
`;

/** The jersey and its name below, with a frame and a check mark once it is picked. */
export const JerseyOption = styled.span`
  display: block;
  padding: ${({ theme }) => theme.spacing.xs};
  border: 2px solid ${({ theme }) => theme.colors.borderDark};
  border-radius: ${({ theme }) => theme.radii.lg};
  color: ${({ theme }) => theme.colors.textBody};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  text-align: center;
`;

export const JerseyName = styled.span`
  display: block;
  padding: ${({ theme }) => theme.spacing.xs} 0;
`;

/** Invisible but still focusable, so the group works with arrow keys and screen readers. */
export const JerseyRadio = styled(SwatchRadio)`
  &:checked + ${JerseyOption} {
    border-color: ${({ theme }) => theme.colors.textPrimary};
    color: ${({ theme }) => theme.colors.textPrimary};
  }

  &:checked + ${JerseyOption} ${JerseyName}::before {
    content: "✓ ";
  }

  &:focus-visible + ${JerseyOption} {
    outline: 3px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;
