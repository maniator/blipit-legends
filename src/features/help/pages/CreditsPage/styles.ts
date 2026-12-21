import styled from "styled-components";

export { PageTitle } from "../HelpPage/styles";
export { BackBtn, PageContainer, PageHeader } from "@shared/components/PageLayout/styles";

export const Copy = styled.p`
  color: ${({ theme }) => theme.colors.textBody};
  margin: 0 0 ${({ theme }) => theme.spacing.md};
  line-height: 1.5;
`;

export const Group = styled.section`
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderPanel};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing.lg};
  margin-bottom: ${({ theme }) => theme.spacing.lg};
`;

export const GroupTitle = styled.h2`
  margin: 0 0 ${({ theme }) => theme.spacing.md};
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: ${({ theme }) => theme.fontSizes.xl};
`;

export const Items = styled.dl`
  margin: 0;
`;

export const Name = styled.dt`
  color: ${({ theme }) => theme.colors.textPrimary};
  font-weight: bold;
`;

export const Detail = styled.dd`
  margin: 0 0 ${({ theme }) => theme.spacing.md};
  color: ${({ theme }) => theme.colors.textBody};
  line-height: 1.5;
`;

export const Links = styled.span`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.lg};
`;

export const ExternalLink = styled.a`
  color: ${({ theme }) => theme.colors.textLink};
  padding: ${({ theme }) => theme.spacing.xs} 0;

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;
