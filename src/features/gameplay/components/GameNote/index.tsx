import StatusBanner from "@shared/components/StatusBanner";
import styled from "styled-components";

/** A note above the game, as wide as the game and clear of its frame. */
const GameNote = styled(StatusBanner)`
  box-sizing: border-box;
  width: min(95vw, 1600px);
  margin: 0 auto ${({ theme }) => theme.spacing.sm};
`;

export default GameNote;
