import * as React from "react";

import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

/** The wordmark is the bottom 348 units of the 867 × 722 master, including the red dot.
 * Keep the HTML name for assistive technology, text selection and forced colors. */
const Stamp = styled.span<{ $large: boolean }>`
  display: block;
  width: ${({ $large }) => ($large ? "min(43%, 400px)" : "110px")};
  aspect-ratio: 867 / 348;
  background: url("/images/logo.svg") center bottom / 100% auto no-repeat;
  color: transparent;
  ${mq.forcedColors} {
    color: CanvasText;
    background: none;
  }
  font-size: ${({ theme }) => theme.fontSizes.base};
  ${mq.mobile} {
    width: ${({ $large }) => ($large ? "46%" : "110px")};
  }
  ${mq.phoneLandscape} {
    width: ${({ $large }) => ($large ? "min(42%, 215px)" : "110px")};
  }
  ${mq.narrowHero} {
    width: ${({ $large }) => ($large ? "min(84%, 275px)" : "110px")};
  }
`;

export default function NameStamp({ $large = false }: { $large?: boolean }) {
  return <Stamp $large={$large}>BlipIt Baseball Legends</Stamp>;
}
