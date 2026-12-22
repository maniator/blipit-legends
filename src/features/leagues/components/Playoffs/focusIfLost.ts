/** Focuses an element, unless the player is on something else on the page. */
export const focusIfLost = (element: HTMLElement | null): void => {
  const { activeElement, body } = document;
  if (!activeElement || activeElement === body) element?.focus({ preventScroll: true });
};
