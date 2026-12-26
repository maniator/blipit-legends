import styled from "styled-components";

import { panelSurface } from "../shared.styles";

export const Bar = styled.div`
  ${panelSurface}
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  width: 100%;
  max-width: 560px;
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.sm};
  border-radius: ${({ theme }) => theme.radii.lg};
`;

export const Badge = styled.span`
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.sm};
  background: ${({ theme }) => theme.colors.accentBright};
  border-radius: ${({ theme }) => theme.radii.sm};
  color: ${({ theme }) => theme.colors.btnPrimaryText};
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-weight: 800;
`;

export const Seek = styled.input`
  flex: 1;
  min-width: 48px;
  height: ${({ theme }) => theme.sizes.btnLg};
  accent-color: ${({ theme }) => theme.colors.accentPrimary};
  cursor: pointer;
`;
