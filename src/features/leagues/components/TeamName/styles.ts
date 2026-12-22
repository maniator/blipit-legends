import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

/** For upright phones, which have no room for full names. */
export const ShortTeamName = styled.span`
  ${mq.notMobile} {
    display: none;
  }

  ${mq.phoneLandscape} {
    display: none;
  }
`;

export const FullTeamName = styled.span`
  display: none;

  ${mq.notMobile} {
    display: inline;
  }

  ${mq.phoneLandscape} {
    display: inline;
  }
`;
