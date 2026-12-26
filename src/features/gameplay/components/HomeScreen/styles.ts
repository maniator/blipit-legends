import { frame } from "@shared/components/AppHeader/styles";
import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export const HomeContainer = styled.main`
  ${frame}
  display:grid;
  grid-template-columns: minmax(0, 1fr);
  align-content: start;
  gap: ${({ theme }) => theme.spacing.lg};
  padding-block: ${({ theme }) => theme.spacing.xxxl}
    calc(${({ theme }) => theme.spacing.lg} + ${({ theme }) => theme.sizes.bottomRoom});
  :is(button, a):focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentBright};
    outline-offset: 2px;
  }
  ${mq.mobile} {
    overflow-y: auto;
    height: ${({ theme }) => theme.sizes.page};
    scroll-padding-bottom: ${({ theme }) => theme.sizes.bottomRoom};
    padding-top: ${({ theme }) => theme.spacing.s14};
    gap: ${({ theme }) => theme.spacing.s10};
  }
`;

export const Artwork = styled.picture`
  position: absolute;
  inset: 0;
  z-index: -2;
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: 70% center;
    filter: contrast(1.08) saturate(1.15);
  }
  ${mq.narrowHero} {
    height: 68%;
    img {
      object-position: center 26%;
    }
  }
`;

export const Actions = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing.md};
  margin-top: ${({ theme }) => theme.spacing.xxxl};
  ${mq.tablet} {
    flex-direction: column;
    max-width: 260px;
  }
  ${mq.mobile} {
    flex-direction: column;
    max-width: 240px;
    gap: ${({ theme }) => theme.spacing.sm};
  }
  ${mq.narrowHero} {
    max-width: none;
    margin-top: ${({ theme }) => theme.spacing.lg};
  }
`;

export const StartLeague = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing.sm};
  padding: ${({ theme }) => theme.spacing.md} ${({ theme }) => theme.spacing.xl};
  font-weight: 650;
  font-size: ${({ theme }) => theme.fontSizes.body};
  min-height: ${({ theme }) => theme.sizes.btnXxl};
  background: ${({ theme }) => theme.colors.bgInput};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  color: ${({ theme }) => theme.colors.textDialog};
  border-radius: ${({ theme }) => theme.radii.lg};
  cursor: pointer;
  width: 100%;
  &:hover {
    background: ${({ theme }) => theme.colors.bgNavActive};
  }
  &:active {
    filter: brightness(0.9);
  }
  &:disabled {
    opacity: 0.75;
    cursor: wait;
  }
  ${mq.mobile} {
    min-height: ${({ theme }) => theme.sizes.btnLg};
  }
`;

export const PrimaryBtn = styled(StartLeague)`
  --icon-accent: currentColor;
  color: ${({ theme }) => theme.colors.btnPrimaryText};
  background: ${({ theme }) => theme.colors.accentPrimary};
  border-color: transparent;
  font-weight: 750;
  &:hover {
    background: ${({ theme }) => theme.colors.accentBright};
  }
  ${mq.desktop} {
    width: auto;
  }
`;

export const Resume = styled(StartLeague)`
  justify-content: flex-start;
  color: ${({ theme }) => theme.colors.accentBright};
  svg:last-child {
    margin-left: auto;
  }
`;

export const LeagueRows = styled.ul`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: ${({ theme }) => theme.spacing.sm};
  padding: 0;
  margin: 0;
  list-style: none;
`;

export const LeagueRow = styled(Resume)`
  text-align: left;
  background: ${({ theme }) => theme.colors.bgSurface};
  span {
    min-width: 0;
    overflow-wrap: anywhere;
    color: ${({ theme }) => theme.colors.textDialog};
  }
`;

export const Progress = styled.small`
  font-size: ${({ theme }) => theme.fontSizes.sub};
  color: ${({ theme }) => theme.colors.textMuted};
  font-weight: 500;
  ${mq.mobile} {
    display: block;
  }
`;

export const Footer = styled.footer`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0 ${({ theme }) => theme.spacing.lg};
  border-top: 1px solid ${({ theme }) => theme.colors.borderPanel};
  margin-top: ${({ theme }) => theme.spacing.md};
  padding-top: ${({ theme }) => theme.spacing.md};
  div {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 0 ${({ theme }) => theme.spacing.lg};
  }
  ${mq.mobile} {
    justify-content: center;
    padding-top: ${({ theme }) => theme.spacing.xs};
    margin-top: ${({ theme }) => theme.spacing.xs};
  }
`;

export const FooterLink = styled.a`
  display: inline-flex;
  gap: ${({ theme }) => theme.spacing.xs};
  align-items: center;
  justify-content: center;
  color: ${({ theme }) => theme.colors.textLink};
  font-size: ${({ theme }) => theme.fontSizes.base};
  min-height: ${({ theme }) => theme.sizes.btnLg};
  text-decoration: none;
  &:hover {
    color: ${({ theme }) => theme.colors.textDialog};
    text-decoration: underline;
  }
`;
