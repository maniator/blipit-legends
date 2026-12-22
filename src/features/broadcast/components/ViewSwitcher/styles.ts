import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export const Switch = styled.fieldset`
  display: inline-flex;
  margin: 0;
  padding: ${({ theme }) => theme.spacing.xxs};
  background: ${({ theme }) => theme.colors.bgInputSm};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.pill};
`;

export const Choice = styled.label`
  position: relative;
  display: inline-flex;
  align-items: center;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding: 0 ${({ theme }) => theme.spacing.lg};
  border-radius: ${({ theme }) => theme.radii.pill};
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 600;
  cursor: pointer;

  ${mq.mobile} {
    padding: 0 ${({ theme }) => theme.spacing.md};
  }

  input {
    position: absolute;
    inset: 0;
    margin: 0;
    opacity: 0;
    cursor: inherit;
  }
  &:has(input:checked) {
    background: ${({ theme }) => theme.colors.accentPrimary};
    color: ${({ theme }) => theme.colors.btnPrimaryText};
  }
  &:has(input:focus-visible) {
    outline: 3px solid ${({ theme }) => theme.colors.accentBright};
    outline-offset: 2px;
  }
  &:has(input:disabled) {
    opacity: 0.5;
    cursor: default;
  }
`;

/** On phones the word is only for screen readers, so the page controls fit on one line. */
export const LongLabel = styled.span`
  color: inherit;
  ${mq.mobile} {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
`;

export const Beta = styled.span`
  color: inherit;
  font-weight: 400;
`;

export const Reason = styled.p`
  margin: ${({ theme }) => theme.spacing.xs} 0 0;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.base};
`;
