import { mq } from "@shared/utils/mediaQueries";
import type * as React from "react";
import styled, { css } from "styled-components";

export const HomeContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 100dvh;
  padding: ${({ theme }) => theme.spacing.xxxl} ${({ theme }) => theme.spacing.xxl}
    calc(${({ theme }) => theme.spacing.xxxl} + ${({ theme }) => theme.sizes.bottomRoom});
  gap: ${({ theme }) => theme.spacing.lg};

  /* Compact layout for short non-mobile viewports (e.g. 1280×720) so more
     of the menu shows above the fixed audio bar. */
  ${mq.shortNotMobile} {
    padding-top: ${({ theme }) => theme.spacing.xs};
    padding-bottom: calc(
      ${({ theme }) => theme.spacing.xxxl} + ${({ theme }) => theme.sizes.bottomRoom}
    );
    gap: ${({ theme }) => theme.spacing.md};
  }

  ${mq.mobile} {
    justify-content: flex-start;
    max-height: 100dvh;
    overflow-y: auto;
    scroll-padding-bottom: ${({ theme }) => theme.sizes.bottomRoom};
    -webkit-overflow-scrolling: touch;
    gap: ${({ theme }) => theme.spacing.md};

    > * {
      flex-shrink: 0;
    }
  }
`;

export const HomeLogo = styled.h1`
  width: ${({ theme }) => theme.sizes.logoMd};
  margin: 0;

  img {
    width: 100%;
    height: auto;
    display: block;
  }

  ${mq.shortNotMobile} {
    width: ${({ theme }) => theme.sizes.logoSm};
  }

  ${mq.mobile} {
    /* Smaller on a short phone, so the whole menu still fits. */
    width: min(${({ theme }) => theme.sizes.logoXs}, 21dvh);
  }
`;

export const HomeSubtitle = styled.p`
  color: ${({ theme }) => theme.colors.textSubdued};
  font-size: ${({ theme }) => theme.fontSizes.body};
  margin: 0;
  text-align: center;
`;

export const MenuGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.s14};
  width: min(100%, 300px);
  margin-top: ${({ theme }) => theme.spacing.lg};

  ${mq.shortNotMobile} {
    margin-top: ${({ theme }) => theme.spacing.sm};
  }

  ${mq.mobile} {
    margin-top: 0;
    gap: ${({ theme }) => theme.spacing.s10};
  }
`;

export const PrimaryBtn = styled.button`
  background: ${({ theme }) => theme.colors.btnPrimaryBg};
  color: ${({ theme }) => theme.colors.accentPrimary};
  border: 1px solid ${({ theme }) => theme.colors.borderAccent};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing.lg} ${({ theme }) => theme.spacing.xl};
  font-size: ${({ theme }) => theme.fontSizes.bodyXl};
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  min-height: ${({ theme }) => theme.sizes.btnXxl};
  text-align: center;

  &:hover {
    background: ${({ theme }) => theme.colors.btnPrimaryBgHover};
  }

  &:active {
    background: ${({ theme }) => theme.colors.btnPrimaryBgActive};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

/** Who is playing in the game that the button above goes on with. */
export const ResumeTeams = styled.span`
  display: block;
  margin-top: ${({ theme }) => theme.spacing.xs};
  font-size: ${({ theme }) => theme.fontSizes.sub};
  font-weight: 400;
  overflow-wrap: anywhere;
`;

export const SecondaryBtn = styled.button`
  background: transparent;
  color: ${({ theme }) => theme.colors.textLink};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing.s14} ${({ theme }) => theme.spacing.xl};
  font-size: ${({ theme }) => theme.fontSizes.body};
  font-family: inherit;
  cursor: pointer;
  min-height: ${({ theme }) => theme.sizes.btnXl};
  text-align: center;

  &:hover {
    background: ${({ theme }) => theme.colors.bgSurface};
    border-color: ${({ theme }) => theme.colors.textSecondaryLink};
    color: ${({ theme }) => theme.colors.textBody};
  }

  &:active {
    background: ${({ theme }) => theme.colors.bgGameDeep};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

const SecondaryQuietBtn = styled(SecondaryBtn)`
  color: ${({ theme }) => theme.colors.textSecondaryLink};
  border-color: ${({ theme }) => theme.colors.borderPanel};
  background: ${({ theme }) => theme.colors.bgSubtle};

  &:hover {
    background: ${({ theme }) => theme.colors.bgSurface};
    border-color: ${({ theme }) => theme.colors.borderForm};
    color: ${({ theme }) => theme.colors.textLink};
  }

  &:active {
    background: ${({ theme }) => theme.colors.bgGameDeep};
  }
`;

/** A link that looks like the quiet menu button. */
export const QuietLinkBtn = styled(SecondaryQuietBtn).attrs({ as: "a" })<
  React.AnchorHTMLAttributes<HTMLAnchorElement>
>`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.25em;
  text-decoration: none;
`;

/** Thin rule that visually separates utility actions from main nav buttons. */
export const MenuDivider = styled.hr`
  width: 100%;
  border: 0;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  margin: ${({ theme }) => theme.spacing.xs} 0 0;
`;

/** League Mode card — hero section at the top of the home screen. */
export const LeagueTeaserBox = styled.div`
  padding: ${({ theme }) => theme.spacing.md} ${({ theme }) => theme.spacing.xl};
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderPanel};
  border-radius: ${({ theme }) => theme.radii.lg};
  width: min(100%, 300px);
  text-align: center;
`;

/** Small muted label that visually groups the exhibition buttons below the league card. */
export const SectionLabel = styled.h2`
  color: ${({ theme }) => theme.colors.textSubdued};
  font-size: ${({ theme }) => theme.fontSizes.sub};
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  margin: 0;
  width: min(100%, 300px);
  text-align: left;
`;

export const LeagueTeaserTitle = styled.h2`
  overflow-wrap: anywhere;
  color: ${({ theme }) => theme.colors.textAccent};
  font-size: ${({ theme }) => theme.fontSizes.subLg};
  font-weight: 600;
  margin: 0 0 ${({ theme }) => theme.spacing.xs};
`;

export const LeagueTeaserSub = styled.p`
  overflow-wrap: anywhere;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.sub};
  margin: 0;
  line-height: 1.4;
`;

/** The room that a league with its two buttons takes. */
export const LeaguePlaceholder = styled.div`
  height: 166px;
`;

/** The league card's buttons, one under the other. */
export const LeagueButtons = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.sm};
  margin-top: ${({ theme }) => theme.spacing.md};
`;

/** The leagues in play, when there are several, and the way to all of them. */
export const LeagueRows = styled.ul`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.sm};
  margin: ${({ theme }) => theme.spacing.sm} 0 0;
  padding: 0;
  list-style: none;
`;

const leagueRow = css`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  width: 100%;
  min-height: ${({ theme }) => theme.sizes.btnXxl};
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.s14};
  text-align: left;
`;

/** The league played last stands out. */
export const FirstLeagueRowBtn = styled(PrimaryBtn)`
  ${leagueRow}
`;

export const LeagueRowBtn = styled(SecondaryBtn)`
  ${leagueRow}
`;

export const LeagueRowText = styled.span`
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
`;

export const LeagueRowName = styled.span`
  display: block;
  font-size: ${({ theme }) => theme.fontSizes.body};
  font-weight: 600;
`;

export const LeagueRowDay = styled.span`
  display: block;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.sub};
  font-weight: 400;
`;

export const AllLeaguesBtn = styled(SecondaryBtn)`
  width: 100%;
`;

export const Attribution = styled.p`
  margin: ${({ theme }) => theme.spacing.sm} 0 0;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.sub};
  text-align: center;
`;

export const AttributionLink = styled.a`
  position: relative;
  color: ${({ theme }) => theme.colors.textLink};
  text-underline-offset: 2px;

  /* A finger needs 44px. Less of it below, where the recording line has its own button. */
  &::before {
    content: "";
    position: absolute;
    inset: -${({ theme }) => theme.spacing.lg} -${({ theme }) => theme.spacing.md};
    bottom: -${({ theme }) => theme.spacing.md};
  }

  &:hover {
    color: ${({ theme }) => theme.colors.textSecondaryLink};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
    border-radius: ${({ theme }) => theme.radii.sm};
  }
`;

/** The version number, and beside it the way back to an update that was put off. */
export const VersionRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.md};
  font-size: ${({ theme }) => theme.fontSizes.sub};
`;

export const VersionLink = styled(AttributionLink)`
  display: inline-flex;
  align-items: center;
  min-height: ${({ theme }) => theme.sizes.btnLg};

  /* Its own box is tall enough for a finger. */
  &::before {
    content: none;
  }
`;
