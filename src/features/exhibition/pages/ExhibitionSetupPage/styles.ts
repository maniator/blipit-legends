import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export { BackBtn, PageContainer, PageHeader } from "@shared/components/PageLayout/styles";

export const SetupForm = styled.form`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: ${({ theme }) => theme.spacing.lg};
  ${mq.mobile} {
    gap: ${({ theme }) => theme.spacing.s10};
  }
  select,
  input[type="text"],
  button[type="submit"] {
    min-height: ${({ theme }) => theme.sizes.btnLg};
    border-radius: ${({ theme }) => theme.radii.lg};
    min-width: 0;
  }
  :is(button, select, input) {
    scroll-margin-block: ${({ theme }) => theme.sizes.btnXxl};
  }
  :is(button, select, input):focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentBright};
    outline-offset: 2px;
  }
`;

export const Utility = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-left: auto;
  gap: ${({ theme }) => theme.spacing.sm};
  min-height: ${({ theme }) => theme.sizes.btnLg};
  min-width: ${({ theme }) => theme.sizes.btnLg};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  padding-inline: ${({ theme }) => theme.spacing.md};
  border-radius: ${({ theme }) => theme.radii.lg};
  background: ${({ theme }) => theme.colors.bgInputSm};
  font: inherit;
  font-size: ${({ theme }) => theme.fontSizes.subLg};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textDialog};
  cursor: pointer;
  &:hover,
  &:focus-visible {
    color: ${({ theme }) => theme.colors.accentBright};
    border-color: currentColor;
  }
  &:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 2px;
  }
`;

export const Settings = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  padding: ${({ theme }) => theme.spacing.xl};
  gap: ${({ theme }) => theme.spacing.lg} ${({ theme }) => theme.spacing.xxl};
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderCard};
  border-radius: ${({ theme }) => theme.radii.xl};
  > div {
    min-width: 0;
    margin: 0;
  }
  > div:has(#esp-starter) {
    grid-column: 1/-1;
  }
  ${mq.mobile} {
    padding: ${({ theme }) => theme.spacing.md};
    gap: ${({ theme }) => theme.spacing.s10};
  }
  ${mq.phone} {
    grid-template-columns: minmax(0, 1fr);
    label:has(input[type="radio"]) {
      font-size: ${({ theme }) => theme.fontSizes.base};
      padding-inline: ${({ theme }) => theme.spacing.xs};
    }
  }
`;

export const SeedRow = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing.sm};
  > button {
    padding: 0;
  }
`;

export const Actions = styled.div`
  ${mq.mobile} {
    position: sticky;
    bottom: 0;
    background: ${({ theme }) => theme.colors.bgGame};
    padding-block: ${({ theme }) => theme.spacing.sm}
      max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-bottom));
  }
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm};
  justify-content: space-between;
  button[type="submit"] {
    width: auto;
    min-width: 190px;
    margin: 0 0 0 auto;
    --icon-accent: currentColor;
  }
  ${Utility} {
    margin: 0;
  }
  ${mq.phone} {
    button[type="submit"],
    ${Utility} {
      min-width: 0;
      flex: 1 0 auto;
      padding-inline: ${({ theme }) => theme.spacing.sm};
    }
  }
`;

export const PageTitle = styled.h1`
  color: ${({ theme }) => theme.colors.accentPrimary};
  font-size: ${({ theme }) => theme.fontSizes.heading};
  margin: 0 0 ${({ theme }) => theme.spacing.xl};

  ${mq.mobile} {
    font-size: ${({ theme }) => theme.fontSizes.xxl};
    margin-bottom: ${({ theme }) => theme.spacing.lg};
  }
`;
