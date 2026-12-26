import { FreeCamera } from "@blipit/scene3d/renderer/cameras/FreeCamera";
import { EyesView } from "@blipit/scene3d/renderer/eyes/EyesView";
import type { EyesChoice } from "@blipit/scene3d/renderer/eyes/roles";
import { DEFAULT_SEAT } from "@blipit/scene3d/renderer/seat/seats";
import { SeatView } from "@blipit/scene3d/renderer/seat/SeatView";
import { contactOf } from "@blipit/scene3d/timeline/contact";
import { PerspectiveCamera, Vector3 } from "three";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { distance, ending, filmGame } from "../../regressions/games.testHelper";
import type { PlayScript } from "../../timeline/playScript";

/**
 * Players have two eyes, and they are on the play: whoever watches through them can move nothing.
 * A seat in the park is where a viewer looks around. Both take the same canvas in turn, the way
 * `BroadcastScene` hands it over, so that nothing of one is left in the other.
 */
const STEP = 1 / 10;

const pointer = (type: string, x: number, y: number, pointerId = 1) =>
  Object.assign(new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true }), {
    pointerId,
    pointerType: "touch",
    isPrimary: pointerId === 1,
  });

/** Everything a hand can do to the picture. */
const TRIES: Record<string, (canvas: HTMLCanvasElement) => void> = {
  "a drag": (canvas) => {
    canvas.dispatchEvent(pointer("pointerdown", 60, 60));
    for (const by of [20, 60, 120]) canvas.dispatchEvent(pointer("pointermove", 60 + by, 60 + by));
    canvas.dispatchEvent(pointer("pointerup", 180, 180));
  },
  "a pinch": (canvas) => {
    for (const id of [1, 2]) canvas.dispatchEvent(pointer("pointerdown", 100 * id, 100, id));
    for (const by of [30, 80]) canvas.dispatchEvent(pointer("pointermove", 200 + by, 100, 2));
    for (const id of [1, 2]) canvas.dispatchEvent(pointer("pointerup", 200, 100, id));
  },
  "the wheel": (canvas) => {
    canvas.dispatchEvent(new WheelEvent("wheel", { deltaY: -240, cancelable: true }));
  },
  "the keyboard": (canvas) => {
    for (const key of ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowUp", "ArrowDown", "+", "="])
      canvas.dispatchEvent(new KeyboardEvent("keydown", { key }));
    canvas.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft" }));
  },
  "a tilt of the phone": () => {
    for (const type of ["deviceorientation", "devicemotion"])
      window.dispatchEvent(Object.assign(new Event(type), { alpha: 90, beta: 40, gamma: 30 }));
  },
};
const tryEverything = (canvas: HTMLCanvasElement) =>
  Object.values(TRIES).forEach((attempt) => attempt(canvas));

let hit: PlayScript;
let eyes: Record<string, EyesChoice>;
beforeAll(() => {
  const game = filmGame(11);
  hit = game.find(({ event }) => ending("single")(event) && event.before.baseLayout.some(Boolean))!;
  const cf = hit.actors.find(({ role }) => role === "CF")!;
  eyes = {
    batter: { kind: "role", role: "batter" },
    runner: { kind: "role", role: "runner" },
    pitcher: { kind: "role", role: "P" },
    catcher: { kind: "role", role: "C" },
    shortstop: { kind: "role", role: "SS" },
    "plate umpire": { kind: "role", role: "ump_plate" },
    "player by name": { kind: "player", team: cf.team!, id: cf.playerId! },
    "player in the dugout": { kind: "player", team: 1, id: "not-on-the-field" },
  };
}, 300_000);

const setUp = () => {
  const camera = new PerspectiveCamera(30, 0.8, 0.3, 900);
  const canvas = document.createElement("canvas");
  canvas.setPointerCapture = () => {};
  canvas.releasePointerCapture = () => {};
  const seat: SeatView = new SeatView(camera, canvas, (taken) => taken && view.choose(null));
  const view: EyesView = new EyesView(camera, canvas, () => seat.sit(null));
  const picture = () => {
    camera.updateMatrixWorld();
    const to = camera.getWorldDirection(new Vector3());
    return [...camera.position.toArray(), ...to.toArray(), camera.fov];
  };
  /** Around the hit, with `meanwhile` before every picture. */
  const film = (choice: EyesChoice, meanwhile: () => void = () => {}) => {
    const from = contactOf(hit) - 1.5;
    view.choose(choice);
    return Array.from({ length: 80 }, (_, i) => {
      view.setActive(true);
      meanwhile();
      view.update({ script: hit, time: from + i * STEP }, STEP);
      return picture();
    });
  };
  return { camera, canvas, seat, view, picture, film };
};
/** The most that any picture of one film is away from the same one of another. */
const apart = (a: number[][], b: number[][]) =>
  Math.max(...a.map((one, i) => distance(one, b[i]!)));

describe("somebody's eyes", () => {
  const WHO = [
    "batter",
    "runner",
    "pitcher",
    "catcher",
    "shortstop",
    "plate umpire",
    "player by name",
    "player in the dugout",
  ];
  it.each(WHO)("show the same pictures whatever the viewer tries (%s)", (who) => {
    const { film, canvas } = setUp();
    const tried = film(eyes[who]!, () => tryEverything(canvas));
    expect(apart(tried, setUp().film(eyes[who]!))).toBeLessThan(1e-6);
  });

  it("stay locked while the game is paused", () => {
    const { film, canvas, view, picture } = setUp();
    film(eyes.catcher!);
    const time = contactOf(hit) + 3;
    // The head may still finish its turn.
    for (let i = 0; i < 100; i++) view.update({ script: hit, time }, STEP);
    const before = picture();
    for (let i = 0; i < 20; i++) {
      tryEverything(canvas);
      view.update({ script: hit, time }, STEP);
    }
    expect(distance(picture(), before)).toBeLessThan(1e-3);
  });

  it("keep nothing of a seat that looked away through binoculars, or of a free camera", () => {
    const fresh = setUp().film(eyes.shortstop!);

    const fromSeat = setUp();
    fromSeat.seat.sit(DEFAULT_SEAT);
    tryEverything(fromSeat.canvas);
    fromSeat.seat.update(null, STEP);
    expect(apart(fromSeat.film(eyes.shortstop!), fresh)).toBeLessThan(1e-6);
    expect(fromSeat.seat.taken).toBe(false);

    const fromFree = setUp();
    const free = new FreeCamera(fromFree.camera, fromFree.canvas);
    tryEverything(fromFree.canvas);
    free.update([]);
    free.dispose();
    expect(apart(fromFree.film(eyes.shortstop!), fresh)).toBeLessThan(1e-6);
  });

  it("take no keyboard focus, because there is nothing to steer", () => {
    const { canvas, seat, film } = setUp();
    seat.sit(DEFAULT_SEAT);
    expect(canvas.tabIndex).toBe(0);
    film(eyes.batter!);
    expect(canvas.tabIndex).toBe(-1);
  });
});

describe("a seat in the park", () => {
  let scene: ReturnType<typeof setUp>;
  beforeEach(() => {
    scene = setUp();
  });
  const settled = () => {
    for (let i = 0; i < 60; i++) scene.seat.update(null, STEP);
    return scene.picture();
  };

  it.each(["a drag", "a pinch", "the wheel", "the keyboard"])(
    "still moves with %s, also after watching through a player's eyes",
    (how) => {
      scene.film(eyes.catcher!);
      scene.seat.sit(DEFAULT_SEAT);
      expect(scene.view.taken).toBe(false);
      const before = settled();
      TRIES[how]!(scene.canvas);
      expect(distance(settled(), before)).toBeGreaterThan(0.02);
    },
  );

  it("goes back to the play from wherever the viewer looked", () => {
    scene.seat.sit(DEFAULT_SEAT);
    const before = settled();
    TRIES["a drag"]!(scene.canvas);
    expect(scene.seat.attention()).toBe("own");
    settled();
    scene.seat.look("play");
    expect(distance(settled(), before)).toBeLessThan(1e-3);
  });
});
