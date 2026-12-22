import styled from "styled-components";

import { panelSurface } from "../shared.styles";

export const Call = styled.p`
  ${panelSurface}
  margin: 0;
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.md};
  border-radius: ${({ theme }) => theme.radii.md};
  font-size: ${({ theme }) => theme.fontSizes.md};
`;
