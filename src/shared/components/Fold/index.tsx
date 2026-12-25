import * as React from "react";

import { FoldDetails } from "./styles";

type Props = {
  label: string;
  children: React.ReactNode;
  /** With `onOpenChange`, for a caller that remembers whether it was open. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  "data-testid"?: string;
};

/** Something few people need, closed behind one line of text. */
const Fold: React.FunctionComponent<Props> = ({ label, children, onOpenChange, ...rest }) => (
  <FoldDetails
    {...rest}
    // A fold inside this one tells of its own change here too.
    onToggle={(e) => e.target === e.currentTarget && onOpenChange?.(e.currentTarget.open)}
  >
    <summary>{label}</summary>
    {children}
  </FoldDetails>
);

export default Fold;
