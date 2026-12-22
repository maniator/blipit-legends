import { mq } from "@shared/utils/mediaQueries";
import styled, { css, keyframes } from "styled-components";

/** Sits behind the ordinary overlay, clear of the scorebug above and the controls below. */
export const Set = styled.div<{ $introducing: boolean }>`
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing.md};
  /* The scorebug's height above and the controls' below. */
  padding: 96px ${({ theme }) => theme.spacing.xl} 84px;
  box-sizing: border-box;
  overflow: hidden;
  color: ${({ theme }) => theme.colors.textPrimary};
  text-align: center;
  background: radial-gradient(
    ellipse at 50% 120%,
    ${({ theme }) => theme.colors.bgInputSm},
    ${({ theme }) => theme.colors.bgVoid} 75%
  );

  /* On an upright phone the card needs the room under the words, and it names the teams itself. */
  ${({ $introducing }) =>
    $introducing &&
    css`
      ${mq.mobile} {
        padding-bottom: 154px;
        [data-spare] {
          display: none;
        }
        p {
          line-height: 1.3;
        }
      }
    `}

  /* Sideways phones: the scorebug sits beside the words, and the bars make room for them. */
  ${mq.phoneLandscape} {
    padding: ${({ theme }) => theme.spacing.md} 200px 64px;
    gap: ${({ theme }) => theme.spacing.xs};
  }
`;

export const OnAir = styled.span<{ $lit: boolean }>`
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.lg};
  border: 2px solid currentColor;
  border-radius: ${({ theme }) => theme.radii.md};
  color: ${({ theme, $lit }) => ($lit ? theme.colors.accentBright : theme.colors.textMuted)};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 700;
`;

export const Matchup = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.md};
`;

const talk = keyframes`
  from { transform: scaleY(0.25); }
  to { transform: scaleY(1); }
`;

export const Bars = styled.div<{ $moving: boolean }>`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.xs};
  height: ${({ theme }) => theme.sizes.btnLg};
  flex-shrink: 0;

  ${mq.phoneLandscape} {
    display: none;
  }

  i {
    width: 5px;
    border-radius: ${({ theme }) => theme.radii.pill};
    background: ${({ theme }) => theme.colors.accentBright};
    transform: scaleY(0.12);
    ${({ $moving }) =>
      $moving &&
      css`
        animation: ${talk} 0.42s ease-in-out infinite alternate;
      `}
  }
`;

export const Speaker = styled.strong`
  font-size: ${({ theme }) => theme.fontSizes.md};
`;

export const Line = styled.p`
  max-width: 30em;
  margin: 0;
  font-size: ${({ theme }) => theme.fontSizes.display};
  line-height: 1.45;

  ${mq.desktop} {
    font-size: ${({ theme }) => theme.fontSizes.dialogTitle};
  }
`;
