import styled, { css } from "styled-components";

import { cq } from "../containerQueries";
import { panelSurface } from "../shared.styles";

/** Beside the scorebug, clear of a panel on the right. */
const aside = css`
  position: absolute;
  top: max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-top));
  left: calc(max(${({ theme }) => theme.spacing.md}, env(safe-area-inset-left)) + 184px);
`;

const hidden = css`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
`;

export const Actions = styled.div<{ $aside: boolean }>`
  ${panelSurface}
  pointer-events: auto;
  display: flex;
  border-radius: ${({ theme }) => theme.radii.lg};

  button {
    gap: ${({ theme }) => theme.spacing.xs};
    padding: 0 ${({ theme }) => theme.spacing.sm};
  }

  /* Too narrow to sit beside the playback controls: goes to the corner opposite the scorebug. */
  ${cq.narrow} {
    position: absolute;
    top: max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-top));
    right: max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-right));
  }
  ${cq.smallSideways} {
    ${({ $aside }) => $aside && aside}
  }
`;

export const Label = styled.span<{ $brief: boolean }>`
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 700;
  white-space: nowrap;

  /* The scorebug needs the room; the name stays for screen readers. */
  ${cq.narrow} {
    ${hidden}
  }
  ${cq.smallSideways} {
    ${({ $brief }) => $brief && hidden}
  }
`;
