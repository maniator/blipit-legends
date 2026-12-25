# Windows and buttons

How every question, window and pair of buttons in the game works, so that a player learns it once. Use `ConfirmWindow` (`src/shared/components/ConfirmWindow`) for a question before something is deleted or thrown away: it follows all of this. A window with other buttons gets the same from `useQuestionWindow` beside it, as `ShortRosters` does.

## Order and words

- The way out comes first, on the left. The button that goes ahead comes last, on the right. Anything else goes between them. The order in the code is the order on the screen.
- The way out says **Cancel**, **Later** or **No thanks**. When "Cancel" could be read two ways, it says what stays: **Keep editing**.
- The button that goes ahead says what it does: **Delete**, **Save Team**, **Import anyway**. Never **OK** or **Yes**.

## Leaving

- When the window supplies them, the ✕, Escape and the way out do the same thing, and change nothing. `ConfirmWindow` deliberately has only **Way out** and **Go ahead** buttons.
- A tap beside a window may close it, unless work would be lost.

## When to use which

- Something the player asked for opens a window. Something they didn't ask for is a bar at the bottom of the screen that doesn't stop them.
- One at a time.

## Touch and pointer

- Every button is at least 44 by 44 pixels, with at least 8 pixels between two of them.
- Hover styles only where a pointer can hover (`mq.canHover`).
- The button that goes ahead must not answer the same tap, or double tap, that opened the window.

## Keyboard and screen readers

- A window takes the focus when it opens and gives it back when it closes. If going ahead deletes something, focus starts on the way out.
- Its title is read out when it opens. A ✕ is named "Close".

## Size

- It works at 320 pixels wide and with text at twice the size.
- Long text scrolls inside the window, and the buttons stay in view.
