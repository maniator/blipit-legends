import StatusBanner from "@shared/components/StatusBanner";
import styled from "styled-components";

export const Notice = styled(StatusBanner)`
  margin: ${({ theme }) => theme.spacing.md} 0;
  overflow-wrap: anywhere;
`;
