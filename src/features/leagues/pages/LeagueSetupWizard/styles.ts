import { RadioOption } from "@shared/components/Choices/styles";
export { RadioOption, RadioRow } from "@shared/components/Choices/styles";
import ModalShell from "@shared/components/ModalShell";
import {
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from "@shared/components/ModalShell/styles";
import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export const WizardDialog = styled(ModalShell)<{ $wide: boolean }>`
  && {
    --gutter: ${({ theme }) => theme.spacing.xxl};
    max-width: min(
      ${({ $wide }) => ($wide ? "1000px" : "640px")},
      94vw,
      100vw - env(safe-area-inset-left) - env(safe-area-inset-right)
    );
    max-height: min(
      ${({ $wide }) => ($wide ? "98dvh, 880px" : "92dvh, 820px")},
      100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom)
    );
    border: 1px solid ${({ theme }) => theme.colors.borderForm};
    border-radius: ${({ theme }) => theme.radii.hero};
    ${mq.phone} {
      --gutter: ${({ theme }) => theme.spacing.md};
    }
  }
  ${ModalHeader}, ${ModalFooter} {
    padding: ${({ theme }) => theme.spacing.md} var(--gutter);
    border-color: ${({ theme }) => theme.colors.borderCard};
    ${mq.mobile} {
      padding-block: ${({ theme, $wide }) => ($wide ? theme.spacing.xs : theme.spacing.md)};
    }
    ${mq.phoneLandscape} {
      padding-block: ${({ theme }) => theme.spacing.xs};
    }
  }
  ${ModalTitle} {
    font-family: ${({ theme }) => theme.fonts.heading};
    text-transform: uppercase;
    font-size: ${({ theme }) => theme.fontSizes.heading};
    color: ${({ theme }) => theme.colors.textDialog};
  }
  ${ModalBody} {
    padding: 0 var(--gutter) var(--gutter);
    overscroll-behavior: contain;
    ${mq.mobile} {
      padding-bottom: ${({ theme, $wide }) => ($wide ? theme.spacing.sm : "var(--gutter)")};
      > ol {
        margin-bottom: ${({ theme, $wide }) => ($wide ? 0 : theme.spacing.lg)};
      }
    }
  }
  :is(button, input, select):focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentBright};
    outline-offset: 2px;
  }
`;

export const Progress = styled.ol`
  display: flex;
  list-style: none;
  gap: ${({ theme }) => theme.spacing.xs};
  margin: 0 0 ${({ theme }) => theme.spacing.lg};
  padding: 0;
  font-size: ${({ theme }) => theme.fontSizes.sub};
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textMuted};
  ${mq.phone} {
    font-size: ${({ theme }) => theme.fontSizes.sm};
  }
  li {
    display: grid;
    place-items: center;
    flex: 1 0 auto;
    min-height: ${({ theme }) => theme.sizes.btnLg};
    border-bottom: 3px solid ${({ theme }) => theme.colors.borderCard};
  }
  li[aria-current] {
    color: ${({ theme }) => theme.colors.accentPrimary};
    border-color: currentColor;
  }
  li:has(button) {
    border-color: ${({ theme }) => theme.colors.borderForm};
  }
  button {
    width: 100%;
    min-height: ${({ theme }) => theme.sizes.btnLg};
    padding: 0;
    background: transparent;
    border: 0;
    color: ${({ theme }) => theme.colors.textLink};
    cursor: pointer;
    font: inherit;
    &:hover {
      text-decoration: underline;
    }
    &&:focus-visible {
      outline-offset: -2px;
    }
  }
`;

export const StepContainer = styled.div`
  overflow-wrap: anywhere;
`;

export const StepTitle = styled.h2`
  font-family: ${({ theme }) => theme.fonts.heading};
  text-transform: uppercase;
  font-size: ${({ theme }) => theme.fontSizes.displaySm};
  color: ${({ theme }) => theme.colors.textDialog};
  margin: 0 0 ${({ theme }) => theme.spacing.lg};
`;

export const FieldGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};
`;

export const FieldLabel = styled.label`
  font-size: ${({ theme }) => theme.fontSizes.label};
  color: ${({ theme }) => theme.colors.textLink};
  text-transform: uppercase;
  font-weight: 700;
  letter-spacing: ${({ theme }) => theme.letterSpacing.wide};
  display: block;
  margin-bottom: ${({ theme }) => theme.spacing.sm};
`;

export const SeedRow = styled.div`
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
`;

export const SeedInput = styled.input`
  min-height: ${({ theme }) => theme.sizes.btnLg};
  background: ${({ theme }) => theme.colors.bgInput};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  color: ${({ theme }) => theme.colors.textPrimary};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.s10};
  font-family: inherit;
  font-size: ${({ theme }) => theme.fontSizes.md};
  flex: 1;
  /* An input is otherwise never narrower than about 20 letters, which pushes its button out. */
  min-width: 0;

  ${mq.mobile} {
    padding: ${({ theme }) => theme.spacing.s6} ${({ theme }) => theme.spacing.s10};
  }
`;

export const TeamFieldset = styled.fieldset`
  border: none;
  margin: 0;
  padding: 0;
  min-width: 0;
`;

export const TeamLegend = styled.legend`
  font-size: ${({ theme }) => theme.fontSizes.label};
  color: ${({ theme }) => theme.colors.textHint};
  padding: 0;
  margin-bottom: ${({ theme }) => theme.spacing.xs};
`;

export const TeamGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: ${({ theme }) => theme.spacing.md};
`;

export const TeamOption = styled(RadioOption)`
  justify-content: flex-start;
  min-width: 0;

  & span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
`;

export const FieldHint = styled.p`
  margin: ${({ theme }) => theme.spacing.xs} 0 0;
  font-size: ${({ theme }) => theme.fontSizes.sub};
  color: ${({ theme }) => theme.colors.textMuted};
  line-height: 1.5;
`;

export const ErrorList = styled.div`
  margin-top: ${({ theme }) => theme.spacing.md};
`;

export const ErrorText = styled.p`
  margin: ${({ theme }) => theme.spacing.xs} 0;
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDanger};
`;

export const FooterActions = styled.div`
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  width: 100%;
  gap: ${({ theme }) => theme.spacing.md};
`;

export const CheckboxRow = styled.label`
  min-height: ${({ theme }) => theme.sizes.btnLg};
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  cursor: pointer;
  font-size: ${({ theme }) => theme.fontSizes.base};
  color: ${({ theme }) => theme.colors.textBody};
  padding: ${({ theme }) => theme.spacing.xs} 0;

  & input[type="checkbox"] {
    accent-color: ${({ theme }) => theme.colors.accentPrimary};
    cursor: pointer;
  }

  &:has(input:disabled) {
    cursor: not-allowed;

    &,
    * {
      color: ${({ theme }) => theme.colors.textMuted};
    }
  }
`;

/** Why a team can't be chosen. */
export const PlayingIn = styled.span`
  display: block;
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textMuted};
`;

export const ActionButton = styled.button`
  background: ${({ theme }) => theme.colors.accentPrimary};
  color: ${({ theme }) => theme.colors.btnPrimaryText};
  border: none;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.lg};
  font-family: inherit;
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  &:hover:not(:disabled) {
    opacity: 0.9;
  }
`;

export const SecondaryButton = styled.button`
  background: none;
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  color: ${({ theme }) => theme.colors.textBody};
  min-height: ${({ theme }) => theme.sizes.btnLg};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.lg};
  font-family: inherit;
  font-size: ${({ theme }) => theme.fontSizes.md};
  cursor: pointer;

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  &:hover:not(:disabled) {
    border-color: ${({ theme }) => theme.colors.accentPrimary};
    color: ${({ theme }) => theme.colors.textLink};
  }
`;

export const SummaryTable = styled.dl`
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.lg};
  font-size: ${({ theme }) => theme.fontSizes.base};
  margin: 0 0 ${({ theme }) => theme.spacing.md};
`;

export const SummaryKey = styled.dt`
  color: ${({ theme }) => theme.colors.textHint};
  font-size: ${({ theme }) => theme.fontSizes.label};
  text-transform: uppercase;
`;

export const SummaryValue = styled.dd`
  color: ${({ theme }) => theme.colors.textBody};
  margin: 0;
  min-width: 0;
  overflow-wrap: anywhere;
`;

export const RangeInput = styled.input`
  min-height: ${({ theme }) => theme.sizes.btnLg};
  flex: 1;
  min-width: 0;
  accent-color: ${({ theme }) => theme.colors.accentPrimary};
`;
