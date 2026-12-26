import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

import { SeedInput } from "./styles";

export const DivisionIntro = styled.div`
  h2 {
    margin: 0;
  }
  ${mq.mobile} {
    /* The progress strip already names this step. */
    display: none;
  }
`;

export const SwapStatus = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: ${({ theme }) => theme.fontSizes.md};
  overflow-wrap: anywhere;
`;

export const SwapError = styled.span`
  color: ${({ theme }) => theme.colors.textDanger};
`;

/** Keep swap feedback beside the draw control as the teams scroll. */
export const DrawHeader = styled.div`
  position: sticky;
  top: 0;
  z-index: 1;
  padding-block: ${({ theme }) => theme.spacing.sm};
  background: ${({ theme }) => theme.colors.bgSurface};
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.sm};
  button {
    flex-shrink: 0;
    padding-inline: ${({ theme }) => theme.spacing.md};
  }
  ${mq.mobile} {
    padding-block: ${({ theme }) => theme.spacing.s6};
  }
`;

export const LeagueGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.lg};
  ${mq.mobile} {
    grid-template-columns: minmax(0, 1fr);
    gap: ${({ theme }) => theme.spacing.sm};
  }
`;

export const LeagueBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.sm};
  min-width: 0;

  ${mq.mobile} {
    gap: ${({ theme }) => theme.spacing.xs};
  }

  /* Going back with the keyboard must not end behind the line that stays in view. */
  & button,
  & input {
    scroll-margin-top: calc(2 * ${({ theme }) => theme.spacing.s40});
  }
`;

export const NameInput = styled(SeedInput)`
  flex: none;
  width: 100%;
  font-weight: 600;
`;

export const LeagueNameInput = styled(NameInput)`
  color: ${({ theme }) => theme.colors.accentBright};
  font-size: ${({ theme }) => theme.fontSizes.xl};
  font-weight: 700;
`;

/** Side by side on a phone too, which halves the way between two teams that trade places. */
export const DivisionPair = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.lg};

  ${mq.mobile} {
    gap: ${({ theme }) => theme.spacing.sm};
  }
`;

export const DivisionBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.xs};
`;

export const SwapTeamButton = styled.button`
  /* A name of two lines makes the buttons of the division beside it taller too. */
  flex: 1 0 auto;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.s6};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.lg};
  background: ${({ theme }) => theme.colors.bgInputSm};
  color: ${({ theme }) => theme.colors.textBody};
  font-family: inherit;
  font-size: ${({ theme }) => theme.fontSizes.base};
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;

  /* Not the gold of a picked team: on a phone the last team tapped keeps its hover style. */
  &:hover {
    background: ${({ theme }) => theme.colors.bgInput};
  }

  &[aria-pressed="true"] {
    border-color: ${({ theme }) => theme.colors.accentPrimary};
    background: ${({ theme }) => theme.colors.accentPrimary};
    color: ${({ theme }) => theme.colors.btnPrimaryText};
    font-weight: 700;
  }
`;
