import { PageContainer } from "@shared/components/PageLayout/styles";
import styled from "styled-components";

export {
  GamesStatus,
  MoreButton,
  SectionLabel,
  StatsTable,
  TabBar,
  TabBtn,
  TableWrapper,
  Td,
  Th,
} from "../../styles";

export const PlayerCareerContainer = PageContainer;

/** Prev/Next navigation row. */
export const NavRow = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing.sm};
  margin-bottom: ${({ theme }) => theme.spacing.lg};
`;

/** Prev/Next button. */
export const NavBtn = styled.button`
  background: ${({ theme }) => theme.colors.bgSurfaceAlt};
  border: 1px solid ${({ theme }) => theme.colors.borderLog};
  color: ${({ theme }) => theme.colors.textLight};
  padding: ${({ theme }) => theme.spacing.s6} ${({ theme }) => theme.spacing.s14};
  border-radius: ${({ theme }) => theme.radii.sm};
  cursor: pointer;
  font-size: ${({ theme }) => theme.fontSizes.base};
  &:hover:not(:disabled) {
    background: ${({ theme }) => theme.colors.bgPaginationHover};
    color: ${({ theme }) => theme.colors.textPrimary};
  }
  &:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }
`;
