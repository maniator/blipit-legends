/**
 * What a help page does differently inside the game's help window (`InstructionsModal`).
 * Leaving the game's page would end the game, so nothing here may navigate the outer window.
 */
import { HELP_CLOSE_MESSAGE, HELP_FRAME_NAME } from "@feat/help/helpAddress";

const isHelpPage = (url: URL): boolean =>
  url.origin === window.location.origin && url.pathname.startsWith("/help/");

const handleClick = (event: MouseEvent): void => {
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const link = event.target instanceof Element ? event.target.closest("a") : null;
  if (!link?.href) return;

  event.preventDefault();
  const url = new URL(link.href);
  // `replace` keeps help pages out of the game's history, so Back still means the game.
  if (isHelpPage(url)) window.location.replace(url);
  else window.open(url, "_blank", "noopener");
};

const handleKeyDown = (event: KeyboardEvent): void => {
  if (event.key !== "Escape" || event.defaultPrevented) return;
  // Escape first closes what is open in the help itself: the search, the phone menu or the
  // phone's list of sections.
  if (document.querySelector("dialog[open], :popover-open, #starlight__mobile-toc[open]")) return;
  window.parent.postMessage(HELP_CLOSE_MESSAGE, window.location.origin);
};

if (window.name === HELP_FRAME_NAME) {
  document.addEventListener("click", handleClick);
  document.addEventListener("keydown", handleKeyDown, { capture: true });
}
