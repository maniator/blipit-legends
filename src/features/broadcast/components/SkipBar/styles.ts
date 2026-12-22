import styled from "styled-components";

import { panelSurface } from "../shared.styles";

export const Bar = styled.div`
  ${panelSurface}
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.md};
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.sm}
    ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.md};
  border-radius: ${({ theme }) => theme.radii.lg};

  button {
    flex-shrink: 0;
  }
`;

export const Message = styled.span`
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 700;
`;
