import styled from "styled-components";

export { MoreButton } from "../../styles";

export const Section = styled.section`
  margin-bottom: ${({ theme }) => theme.spacing.xl};
`;

export const SectionTitle = styled.h2`
  color: ${({ theme }) => theme.colors.textSubdued};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.letterSpacing.widest};
  margin: 0 0 ${({ theme }) => theme.spacing.sm};
  font-weight: 600;
`;

export const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-variant-numeric: tabular-nums;
  color: ${({ theme }) => theme.colors.textBody};

  th,
  td {
    padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.s6};
    text-align: right;
    white-space: nowrap;
  }

  th:first-child {
    width: 50%;
    text-align: left;
    white-space: normal;
  }

  thead th {
    color: ${({ theme }) => theme.colors.textSubdued};
    font-size: ${({ theme }) => theme.fontSizes.label};
    border-bottom: 1px solid ${({ theme }) => theme.colors.borderPanel};
  }
`;

export const LeagueRow = styled.tr`
  && th {
    color: ${({ theme }) => theme.colors.accentPrimary};
    font-size: ${({ theme }) => theme.fontSizes.base};
    padding-top: ${({ theme }) => theme.spacing.md};
  }
`;

export const PartRow = styled.tr<{ $chosen: boolean; $total: boolean }>`
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ $chosen, theme }) => ($chosen ? theme.colors.bgInput : "transparent")};
  box-shadow: ${({ $chosen, theme }) =>
    $chosen ? `inset 3px 0 0 ${theme.colors.accentPrimary}` : "none"};
  font-weight: ${({ $total }) => ($total ? 700 : 400)};

  &:hover {
    background: ${({ $chosen, theme }) =>
      $chosen ? theme.colors.bgInput : theme.colors.bgSurface};
  }
`;

export const PartButton = styled.button<{ $indented: boolean }>`
  display: flex;
  flex-direction: column;
  justify-content: center;
  width: 100%;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding: 0 0 0 ${({ $indented, theme }) => ($indented ? theme.spacing.xl : theme.spacing.xs)};
  background: none;
  border: none;
  color: ${({ theme }) => theme.colors.textLink};
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: -2px;
  }
`;

export const Note = styled.span<{ $champions: boolean }>`
  color: ${({ $champions, theme }) =>
    $champions ? theme.colors.accentPrimary : theme.colors.textDimmer};
  font-size: ${({ theme }) => theme.fontSizes.label};
  font-weight: 400;
`;
