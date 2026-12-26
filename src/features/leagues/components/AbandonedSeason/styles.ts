import { NextSteps } from "@feat/leagues/components/NextSeasonButton/styles";
import styled from "styled-components";

export const Panel = styled.div`
  margin-bottom: ${({ theme }) => theme.spacing.lg};
  padding: ${({ theme }) => theme.spacing.lg};
  border: 1px solid ${({ theme }) => theme.colors.borderCard};
  border-radius: ${({ theme }) => theme.radii.dialog};
  background: ${({ theme }) => theme.colors.bgSurface};

  ${NextSteps} {
    margin-bottom: 0;
  }
`;

export const Heading = styled.h2`
  margin: 0 0 ${({ theme }) => theme.spacing.sm};
  font-size: ${({ theme }) => theme.fontSizes.h3};
  color: ${({ theme }) => theme.colors.textPrimary};
  overflow-wrap: anywhere;
`;

export const Note = styled.p`
  margin: 0 0 ${({ theme }) => theme.spacing.lg};
  font-size: ${({ theme }) => theme.fontSizes.body};
  line-height: 1.5;
  color: ${({ theme }) => theme.colors.textBody};
`;
