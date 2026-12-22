import * as React from "react";

import type { HelpLocation, HelpTopicId } from "@feat/help/content/types";
import { Link } from "react-router";

/**
 * Set by the in-game dialog. Leaving `/game` would unmount the game, so there the
 * links change the dialog's own page instead of the address.
 */
export const HelpNavigateContext = React.createContext<((to: HelpLocation) => void) | null>(null);

export const helpPath = ({ topicId, sectionId }: HelpLocation): string =>
  `/help${topicId ? `/${topicId}` : ""}${sectionId ? `#${sectionId}` : ""}`;

type Props = {
  /** Leave out for the help home page. */
  to?: HelpTopicId;
  section?: string;
  className?: string;
  children: React.ReactNode;
  "aria-current"?: "page";
  "data-testid"?: string;
};

/** A link to a help page: a real link on `/help`, a button inside the in-game dialog. */
const HelpAnchor: React.FunctionComponent<Props> = ({ to, section, children, ...rest }) => {
  const navigateInDialog = React.useContext(HelpNavigateContext);
  const location: HelpLocation = { topicId: to, sectionId: section };

  if (navigateInDialog) {
    return (
      <button type="button" onClick={() => navigateInDialog(location)} {...rest}>
        {children}
      </button>
    );
  }
  return (
    <Link to={helpPath(location)} {...rest}>
      {children}
    </Link>
  );
};

export default HelpAnchor;
