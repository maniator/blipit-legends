import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export const FieldWrapper = styled.div`
  position: relative;
  overflow: hidden;
  height: 280px;
  width: 100%;
  flex-shrink: 0;

  ${mq.desktop} {
    /*
     * --desktop-field scales the whole field responsively.
     * Capped at 560 px so very wide monitors don't get an oversized field.
     * The height is proportional (280/300 ≈ 0.933) to maintain the same
     * visible crop of the outfield that the design uses.
     */
    --desktop-field: clamp(300px, min(38vw, 52dvh), 560px);
    height: calc(var(--desktop-field) * 0.933);
  }

  ${mq.tablet} {
    /*
     * On portrait tablet the field takes the full column width; scale by the
     * narrower of viewport-width and viewport-height so the field is large
     * but doesn't overflow the screen vertically.
     */
    --desktop-field: clamp(300px, min(60vw, 38dvh), 520px);
    height: calc(var(--desktop-field) * 0.933);
  }

  ${mq.mobile} {
    /* Reserve space for the absolute diamond, including the home-plate
       corner after rotation. Never squeeze it into leftover viewport space. */
    --mobile-field: min(64vw, 300px);
    height: calc(var(--mobile-field) * 1.03);
  }
`;

export const OutfieldDiv = styled.div`
  height: 300px;
  width: 300px;
  background: ${({ theme }) => theme.colors.fieldGrass};
  border-radius: 100% 0 0 0;
  position: absolute;
  /* Center the field horizontally so it doesn't hug one edge in wide containers */
  left: 50%;
  bottom: 65px;
  transform: translateX(-50%) rotate(45deg);

  ${mq.notMobile} {
    /*
     * --desktop-field is set on FieldWrapper and cascades to all children.
     * bottom scales proportionally (65/300 ≈ 0.217) to keep the same
     * visual crop as the base 300 px design.
     */
    height: var(--desktop-field, 300px);
    width: var(--desktop-field, 300px);
    bottom: calc(var(--desktop-field, 300px) * 0.217);
  }

  ${mq.mobile} {
    height: var(--mobile-field);
    width: var(--mobile-field);
    top: 0;
    bottom: auto;
    transform: translateX(-50%) translateY(-20%) rotate(45deg);
  }
`;

export const DiamondDiv = styled.div`
  background: ${({ theme }) => theme.colors.fieldDirt};
  height: 150px;
  width: 150px;
  position: absolute;
  bottom: 0;
  right: 0;

  ${mq.notMobile} {
    /* 50% of OutfieldDiv — same ratio as desktop (150/300) */
    height: calc(var(--desktop-field, 300px) / 2);
    width: calc(var(--desktop-field, 300px) / 2);
  }

  ${mq.mobile} {
    /* 50% of OutfieldDiv — same ratio as mobile (150/300) */
    height: calc(var(--mobile-field, 140px) / 2);
    width: calc(var(--mobile-field, 140px) / 2);
  }
`;

export const Mound = styled.div`
  height: 100px;
  width: 100px;
  background: ${({ theme }) => theme.colors.fieldGrass};
  position: absolute;
  left: calc(50% - 50px);
  top: calc(50% - 50px);

  &:after {
    display: block;
    content: "";
    position: absolute;
    height: 50px;
    width: 50px;
    border-radius: 100%;
    background: ${({ theme }) => theme.colors.fieldDirt};
    left: calc(50% - 25px);
    top: calc(50% - 25px);
  }

  ${mq.notMobile} {
    /* ~1/3 of OutfieldDiv — same ratio as desktop (100/300) */
    height: calc(var(--desktop-field, 300px) / 3);
    width: calc(var(--desktop-field, 300px) / 3);
    left: calc(50% - var(--desktop-field, 300px) / 6);
    top: calc(50% - var(--desktop-field, 300px) / 6);

    &:after {
      /* ~1/6 of OutfieldDiv — same ratio as desktop (50/300) */
      height: calc(var(--desktop-field, 300px) / 6);
      width: calc(var(--desktop-field, 300px) / 6);
      left: calc(50% - var(--desktop-field, 300px) / 12);
      top: calc(50% - var(--desktop-field, 300px) / 12);
    }
  }

  ${mq.mobile} {
    /* ~1/3 of OutfieldDiv — same ratio as mobile (100/300) */
    height: calc(var(--mobile-field, 140px) / 3);
    width: calc(var(--mobile-field, 140px) / 3);
    left: calc(50% - var(--mobile-field, 140px) / 6);
    top: calc(50% - var(--mobile-field, 140px) / 6);

    &:after {
      /* ~1/6 of OutfieldDiv — same ratio as mobile (50/300) */
      height: calc(var(--mobile-field, 140px) / 6);
      width: calc(var(--mobile-field, 140px) / 6);
      left: calc(50% - var(--mobile-field, 140px) / 12);
      top: calc(50% - var(--mobile-field, 140px) / 12);
    }
  }
`;

export const BaseDiv = styled.div<{ $playerOnBase?: boolean; $isHome?: boolean; $base: number }>`
  background: ${({ $playerOnBase, $isHome, theme }) =>
    $playerOnBase
      ? theme.colors.baseOccupied
      : $isHome
        ? theme.colors.textPrimary
        : theme.colors.baseAway};
  height: 10px;
  width: 10px;
  position: absolute;
  right: ${({ $base }) => ($base === 1 || $base === 0 ? 0 : null)};
  bottom: ${({ $base }) => ($base === 3 || $base === 0 ? 0 : null)};
  left: ${({ $base }) => ($base === 2 ? 0 : null)};
`;
