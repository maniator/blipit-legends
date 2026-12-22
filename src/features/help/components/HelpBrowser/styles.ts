import HelpAnchor from "@feat/help/components/HelpAnchor";
import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export const Layout = styled.div<{ $withSidebar: boolean }>`
  color: ${({ theme }) => theme.colors.textBody};
  font-size: ${({ theme }) => theme.fontSizes.body};
  line-height: 1.6;

  p {
    margin: 0 0 ${({ theme }) => theme.spacing.md};
  }

  strong {
    color: ${({ theme }) => theme.colors.textPrimary};
  }

  /* Headings receive focus from code when the page changes; they are not controls. */
  h1:focus,
  h2:focus,
  h3:focus,
  h4:focus {
    outline: none;
  }

  ${mq.desktop} {
    display: ${({ $withSidebar }) => ($withSidebar ? "grid" : "block")};
    grid-template-columns: 220px minmax(0, 680px);
    gap: ${({ theme }) => theme.spacing.s48};
  }
`;

export const Sidebar = styled.nav`
  display: none;

  ${mq.desktop} {
    display: block;
    position: sticky;
    top: ${({ theme }) => theme.spacing.xxl};
    align-self: start;
    max-height: calc(100dvh - ${({ theme }) => theme.sizes.bottomBar} - 24px);
    overflow-y: auto;
  }
`;

export const SidebarLink = styled(HelpAnchor)`
  display: block;
  padding: ${({ theme }) => theme.spacing.s6} ${({ theme }) => theme.spacing.s10};
  border-left: 3px solid transparent;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.md};
  text-decoration: none;

  &:hover {
    color: ${({ theme }) => theme.colors.textPrimary};
  }

  &[aria-current="page"] {
    border-left-color: ${({ theme }) => theme.colors.accentPrimary};
    background: ${({ theme }) => theme.colors.bgSurface};
    color: ${({ theme }) => theme.colors.textPrimary};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: -2px;
  }
`;

export const GroupTitle = styled.h2`
  margin: ${({ theme }) => theme.spacing.xxl} 0 ${({ theme }) => theme.spacing.s10};
  color: ${({ theme }) => theme.colors.textScoreHeader};
  font-size: ${({ theme }) => theme.fontSizes.bodyLg};
  font-weight: 600;
`;

export const PageHeading = styled.h1`
  margin: 0 0 ${({ theme }) => theme.spacing.md};
  color: ${({ theme }) => theme.colors.accentPrimary};
  font-size: ${({ theme }) => theme.fontSizes.h1};
  line-height: 1.25;
`;

export const Intro = styled.p`
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: ${({ theme }) => theme.fontSizes.bodyXl};
`;

export const Section = styled.section`
  margin-top: ${({ theme }) => theme.spacing.xxxl};
`;

export const SectionHeading = styled.h2`
  margin: 0 0 ${({ theme }) => theme.spacing.s10};
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: ${({ theme }) => theme.fontSizes.h3};
  line-height: 1.3;
  scroll-margin-top: ${({ theme }) => theme.spacing.lg};
`;

export const ChipRow = styled.ul`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm};
  margin: 0;
  padding: 0;
  list-style: none;
`;

export const Chip = styled(HelpAnchor)`
  display: inline-flex;
  align-items: center;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.s14};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.lg};
  background: transparent;
  color: ${({ theme }) => theme.colors.textLink};
  font-family: inherit;
  font-size: ${({ theme }) => theme.fontSizes.md};
  text-align: left;
  text-decoration: none;
  cursor: pointer;

  &:hover {
    background: ${({ theme }) => theme.colors.bgFormAlpha15};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }

  ${mq.notMobile} {
    min-height: ${({ theme }) => theme.sizes.btnMd};
  }
`;

export const CardGrid = styled.ul`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 270px), 1fr));
  gap: ${({ theme }) => theme.spacing.s10};
  margin: 0;
  padding: 0;
  list-style: none;
`;

export const Card = styled(HelpAnchor)`
  display: grid;
  grid-template-columns: auto 1fr;
  column-gap: ${({ theme }) => theme.spacing.md};
  width: 100%;
  height: 100%;
  padding: ${({ theme }) => theme.spacing.md} ${({ theme }) => theme.spacing.s14};
  border: 1px solid ${({ theme }) => theme.colors.borderCard};
  border-radius: ${({ theme }) => theme.radii.card};
  background: ${({ theme }) => theme.colors.bgSurface};
  color: ${({ theme }) => theme.colors.textMuted};
  font-family: inherit;
  font-size: ${({ theme }) => theme.fontSizes.md};
  line-height: 1.45;
  text-align: left;
  text-decoration: none;
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.colors.borderForm};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

export const CardIcon = styled.span`
  grid-row: span 2;
  font-size: ${({ theme }) => theme.fontSizes.xxl};
`;

export const CardTitle = styled.span`
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: ${({ theme }) => theme.fontSizes.bodyLg};
  font-weight: 600;
`;

export const SearchLabel = styled.label`
  display: block;
  margin: 0 0 ${({ theme }) => theme.spacing.s6};
  font-weight: 400;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.md};
`;

/* 16px text, because iOS zooms the page when a smaller field gets focus. */
export const SearchInput = styled.input`
  width: 100%;
  min-height: ${({ theme }) => theme.sizes.btnXl};
  margin-bottom: ${({ theme }) => theme.spacing.md};
  padding: 0 ${({ theme }) => theme.spacing.s14};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.lg};
  background: ${({ theme }) => theme.colors.bgInput};
  color: ${({ theme }) => theme.colors.textPrimary};
  font-family: inherit;
  font-size: ${({ theme }) => theme.fontSizes.display};

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

export const ResultList = styled.ul`
  display: grid;
  gap: ${({ theme }) => theme.spacing.s10};
  margin: 0;
  padding: 0;
  list-style: none;
`;

export const Result = styled(Card)`
  display: block;

  > span {
    display: block;
  }
`;
