/** Zoom for one notch of a mouse wheel, and for one press of + or -. */
const WHEEL = 0.0012;
const STEP = 1.25;
const TURN = 0.06;
/** Pixels a finger may wander and still be a tap, which must not stop the view from following. */
const TAP = 8;

const clamp = (v: number, low: number, high: number): number => Math.min(high, Math.max(low, v));

interface Handlers {
  /** Radians to the left and up. */
  onTurn: (yaw: number, pitch: number) => void;
  onZoom: (factor: number) => void;
  /** Back to the play. */
  onHome: () => void;
  /** The picture's lens angle in degrees, and how far it is zoomed in. */
  lens: () => { fov: number; zoom: number };
}

/** Fingers, mouse and keys on the picture, for a viewer who looks round for themselves. */
export class LookControls {
  private readonly pointers = new Map<number, { x: number; y: number; dragging: boolean }>();
  private readonly before: { tabIndex: number; touch: string; hidden: string | null };
  /** False while the television cameras have the picture, as in a replay. */
  private active = true;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    label: string,
    private readonly handlers: Handlers,
  ) {
    this.before = {
      tabIndex: canvas.tabIndex,
      touch: canvas.style.touchAction,
      hidden: canvas.getAttribute("aria-hidden"),
    };
    canvas.tabIndex = 0;
    canvas.style.touchAction = "none";
    canvas.removeAttribute("aria-hidden");
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", label);
    canvas.addEventListener("pointerdown", this.handleDown);
    canvas.addEventListener("pointermove", this.handleMove);
    canvas.addEventListener("pointerup", this.handleUp);
    canvas.addEventListener("pointercancel", this.handleUp);
    canvas.addEventListener("lostpointercapture", this.handleUp);
    canvas.addEventListener("wheel", this.handleWheel, { passive: false });
    canvas.addEventListener("keydown", this.handleKey);
  }

  setActive(active: boolean): void {
    if (!active) this.pointers.clear();
    this.active = active;
  }

  /** Distance between two fingers, or null with any other number of them. */
  private get spread(): number | null {
    if (this.pointers.size !== 2) return null;
    const [a, b] = [...this.pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  private handleDown = ({ pointerId, button, clientX: x, clientY: y }: PointerEvent): void => {
    if (!this.active || button > 0) return;
    this.canvas.setPointerCapture?.(pointerId);
    this.pointers.set(pointerId, { x, y, dragging: false });
  };

  private handleMove = ({ pointerId, clientX: x, clientY: y }: PointerEvent): void => {
    const was = this.pointers.get(pointerId);
    if (!was) return;
    if (!was.dragging && this.pointers.size === 1 && Math.hypot(x - was.x, y - was.y) < TAP) return;
    const spread = this.spread;
    this.pointers.set(pointerId, { x, y, dragging: true });
    if (spread !== null) {
      this.handlers.onZoom(this.spread! / Math.max(1, spread));
      return;
    }
    if (this.pointers.size > 1) return;
    // The scene stays under the finger: a picture's height is as many radians as the lens sees.
    const { fov } = this.handlers.lens();
    const perPixel = (fov * Math.PI) / 180 / Math.max(1, this.canvas.clientHeight);
    if (x !== was.x || y !== was.y)
      this.handlers.onTurn((x - was.x) * perPixel, (y - was.y) * perPixel);
  };

  private handleUp = ({ pointerId }: PointerEvent): void => {
    this.pointers.delete(pointerId);
  };

  private handleWheel = (event: WheelEvent): void => {
    if (!this.active) return;
    event.preventDefault();
    this.handlers.onZoom(Math.exp(-clamp(event.deltaY, -240, 240) * WHEEL));
  };

  private handleKey = (event: KeyboardEvent): void => {
    if (!this.active || event.ctrlKey || event.metaKey || event.altKey) return;
    const { onTurn, onZoom, onHome, lens } = this.handlers;
    const step = TURN / lens().zoom;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => onTurn(step, 0),
      ArrowRight: () => onTurn(-step, 0),
      ArrowUp: () => onTurn(0, step),
      ArrowDown: () => onTurn(0, -step),
      "+": () => onZoom(STEP),
      "=": () => onZoom(STEP),
      "-": () => onZoom(1 / STEP),
      Home: onHome,
    };
    const act = actions[event.key];
    if (!act) return;
    event.preventDefault();
    act();
  };

  dispose(): void {
    const { canvas, before } = this;
    canvas.tabIndex = before.tabIndex;
    canvas.style.touchAction = before.touch;
    canvas.removeAttribute("role");
    canvas.removeAttribute("aria-label");
    if (before.hidden !== null) canvas.setAttribute("aria-hidden", before.hidden);
    canvas.removeEventListener("pointerdown", this.handleDown);
    canvas.removeEventListener("pointermove", this.handleMove);
    canvas.removeEventListener("pointerup", this.handleUp);
    canvas.removeEventListener("pointercancel", this.handleUp);
    canvas.removeEventListener("lostpointercapture", this.handleUp);
    canvas.removeEventListener("wheel", this.handleWheel);
    canvas.removeEventListener("keydown", this.handleKey);
  }
}
