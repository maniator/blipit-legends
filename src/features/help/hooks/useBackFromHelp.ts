import { HELP_HOME } from "@feat/help/helpAddress";
import { useLocation, useNavigate } from "react-router";

/**
 * The Back button of an app page that the help links to. The help is outside the app, so only the
 * browser knows that the player came from there. Anyone else goes to `otherwise`.
 */
export const useBackFromHelp = (otherwise: string): (() => void) => {
  const navigate = useNavigate();
  const { key } = useLocation();

  return () => {
    const isFirstPage = key === "default";
    const cameFromHelp =
      isFirstPage && document.referrer.startsWith(`${window.location.origin}${HELP_HOME}`);
    if (cameFromHelp && window.history.length > 1) {
      window.history.back();
      return;
    }
    // Opened from the help in a game, in its own tab. Closing it shows the game again.
    if (cameFromHelp) window.close();
    navigate(otherwise);
  };
};
