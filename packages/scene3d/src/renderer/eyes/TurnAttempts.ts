/** Pixels a finger may wander and still be a tap. */
const TAP = 8;

/**
 * The picture while its view belongs to somebody else. It turns and zooms nothing, and only tells
 * when the viewer tries to, by dragging, pinching or scrolling, so that somebody can explain.
 */
export class TurnAttempts {
  /** Where each finger or button went down. Forgotten once it counts, so a drag counts once. */
  private readonly pressed = new Map<number, { x: number; y: number }>();
  private readonly before: { touch: string; hidden: string | null };
  /** False while the television cameras have the picture, as in a replay. */
  private active = true;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    label: string,
    private readonly onAttempt: () => void,
  ) {
    this.before = { touch: canvas.style.touchAction, hidden: canvas.getAttribute("aria-hidden") };
    // Otherwise the browser takes a finger away before it can count as a drag.
    canvas.style.touchAction = "none";
    canvas.removeAttribute("aria-hidden");
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", label);
    canvas.addEventListener("pointerdown", this.handleDown);
    canvas.addEventListener("pointermove", this.handleMove);
    canvas.addEventListener("pointerup", this.handleUp);
    canvas.addEventListener("pointercancel", this.handleUp);
    canvas.addEventListener("pointerleave", this.handleUp);
    canvas.addEventListener("wheel", this.handleWheel, { passive: true });
  }

  setActive(active: boolean): void {
    if (!active) this.pressed.clear();
    this.active = active;
  }

  private handleDown = ({ pointerId, button, clientX: x, clientY: y }: PointerEvent): void => {
    if (this.active && button <= 0) this.pressed.set(pointerId, { x, y });
  };

  private handleMove = ({ pointerId, clientX, clientY }: PointerEvent): void => {
    const from = this.pressed.get(pointerId);
    if (!from || Math.hypot(clientX - from.x, clientY - from.y) < TAP) return;
    this.pressed.clear();
    this.onAttempt();
  };

  private handleUp = ({ pointerId }: PointerEvent): void => {
    this.pressed.delete(pointerId);
  };

  private handleWheel = (): void => {
    if (this.active) this.onAttempt();
  };

  dispose(): void {
    const { canvas, before } = this;
    canvas.style.touchAction = before.touch;
    canvas.removeAttribute("role");
    canvas.removeAttribute("aria-label");
    if (before.hidden !== null) canvas.setAttribute("aria-hidden", before.hidden);
    canvas.removeEventListener("pointerdown", this.handleDown);
    canvas.removeEventListener("pointermove", this.handleMove);
    canvas.removeEventListener("pointerup", this.handleUp);
    canvas.removeEventListener("pointercancel", this.handleUp);
    canvas.removeEventListener("pointerleave", this.handleUp);
    canvas.removeEventListener("wheel", this.handleWheel);
  }
}
