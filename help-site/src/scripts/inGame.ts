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
  // App pages, such as Manage Teams, open beside the game.
  else window.open(url, "_blank", "noopener");
};

/**
 * App pages that can open beside a game. Starting or loading a second game would change the
 * Manager Mode settings and saves of the one being played, so links to those pages become plain
 * text. An app installed on an iPhone or iPad opens links in Safari, which can't see the app's
 * teams and stats, so only pages without either stay links there.
 */
const isInstalledOnIos = "standalone" in navigator && navigator.standalone === true;
const PAGES_BESIDE_GAME = isInstalledOnIos
  ? ["/contact", "/credits"]
  : ["/contact", "/credits", "/teams", "/teams/new", "/stats"];

const unlinkOtherAppPages = (): void => {
  for (const link of document.querySelectorAll<HTMLAnchorElement>("main a[href^='/']")) {
    const { pathname } = new URL(link.href);
    if (!pathname.startsWith("/help/") && !PAGES_BESIDE_GAME.includes(pathname)) {
      link.replaceWith(...link.childNodes);
    }
  }
};

const handleKeyDown = (event: KeyboardEvent): void => {
  if (event.key !== "Escape" || event.defaultPrevented) return;
  // Escape first closes what is open in the help itself: the search, the phone menu or the
  // phone's list of sections.
  if (document.querySelector("dialog[open], :popover-open, #starlight__mobile-toc[open]")) return;
  window.parent.postMessage(HELP_CLOSE_MESSAGE, window.location.origin);
};

if (window.name === HELP_FRAME_NAME) {
  unlinkOtherAppPages();
  document.addEventListener("click", handleClick);
  document.addEventListener("keydown", handleKeyDown, { capture: true });
}
