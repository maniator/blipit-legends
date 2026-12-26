import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export const Hero = styled.section`
  position: relative;
  display: flex;
  align-items: center;
  isolation: isolate;
  overflow: hidden;
  min-height: clamp(380px, 37vw, 520px);
  border-radius: ${({ theme }) => theme.radii.hero};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  background: ${({ theme }) => theme.colors.bgGameDeep};
  &::after {
    content: "";
    position: absolute;
    inset: 0;
    z-index: -1;
    background: linear-gradient(
      90deg,
      ${({ theme }) => theme.colors.bgDeep} 0%,
      ${({ theme }) => theme.colors.bgGameDeep}e6 24%,
      transparent 65%
    );
  }
  ${mq.narrowHero} {
    align-items: flex-end;
    min-height: clamp(430px, 54dvh, 500px);
    &::after {
      background: linear-gradient(
        transparent 22%,
        ${({ theme }) => theme.colors.bgGameDeep}c9 47%,
        ${({ theme }) => theme.colors.bgGameDeep} 72%
      );
    }
  }
`;

export const Copy = styled.div`
  padding: 4.2% 5.2%;
  width: 100%;
  p {
    margin: 0;
    font-weight: 500;
    font-size: ${({ theme }) => theme.fontSizes.bodyXl};
    line-height: 1.45;
    color: ${({ theme }) => theme.colors.textDialog};
    text-shadow: 0 1px 4px ${({ theme }) => theme.colors.bgVoid};
  }
  ${mq.narrowHero} {
    padding-block: ${({ theme }) => theme.spacing.xl};
    p {
      font-size: ${({ theme }) => theme.fontSizes.subLg};
      text-wrap: balance;
    }
  }
`;

export const Kicker = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  letter-spacing: 0.16em;
  text-transform: uppercase;
  font-weight: 750;
  color: ${({ theme }) => theme.colors.accentBright};
  &::before {
    content: "";
    background: currentColor;
    width: ${({ theme }) => theme.spacing.s40};
    height: ${({ theme }) => theme.spacing.s3};
    transform: skewX(-24deg);
  }
`;

export const Title = styled.h1`
  font: italic 800 ${({ theme }) => theme.fontSizes.hero} / 1 ${({ theme }) => theme.fonts.heading};
  letter-spacing: -0.035em;
  text-transform: uppercase;
  margin: 0.16em 0 0.2em;
  color: ${({ theme }) => theme.colors.brandCream};
  em {
    font: inherit;
    color: ${({ theme }) => theme.colors.brandMustard};
  }
  ${mq.narrowHero} {
    font-size: ${({ theme }) => theme.fontSizes.heroPhone};
  }
`;

export const Shortcuts = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.lg};
  ${mq.desktop} {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  ${mq.phone} {
    gap: ${({ theme }) => theme.spacing.sm};
  }
`;

export const Tile = styled.button`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderPanel};
  padding: ${({ theme }) => theme.spacing.xxl} ${({ theme }) => theme.spacing.xl};
  text-align: left;
  border-radius: ${({ theme }) => theme.radii.xl};
  color: ${({ theme }) => theme.colors.accentPrimary};
  cursor: pointer;
  span {
    flex: 1;
    font: 700 ${({ theme }) => theme.fontSizes.h2} / 1.15 ${({ theme }) => theme.fonts.heading};
    text-transform: uppercase;
    color: ${({ theme }) => theme.colors.textDialog};
  }
  small {
    display: block;
    margin-top: ${({ theme }) => theme.spacing.xs};
    font: 500 ${({ theme }) => theme.fontSizes.base} / 1.4 ${({ theme }) => theme.fonts.sans};
    text-transform: none;
    color: ${({ theme }) => theme.colors.textMuted};
  }
  &:hover {
    background: ${({ theme }) => theme.colors.bgInput};
    border-color: ${({ theme }) => theme.colors.borderForm};
  }
  &:active {
    background: ${({ theme }) => theme.colors.bgNavActive};
  }
  ${mq.narrowHero} {
    padding: ${({ theme }) => theme.spacing.s14} ${({ theme }) => theme.spacing.s10};
    gap: ${({ theme }) => theme.spacing.sm};
    span {
      font-size: ${({ theme }) => theme.fontSizes.h3};
    }
    small {
      font-size: ${({ theme }) => theme.fontSizes.xs};
    }
    svg:first-child {
      width: ${({ theme }) => theme.spacing.xl};
    }
    svg:last-child {
      display: none;
    }
  }
`;
