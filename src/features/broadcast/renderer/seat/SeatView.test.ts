import { SECTIONS } from "@blipit/scene3d/renderer/ballpark/stands";
import {
  DEFAULT_SEAT,
  eyeAt,
  FAVORITE_SEATS,
  SCREEN,
  seatFor,
} from "@blipit/scene3d/renderer/seat/seats";
import { ballToFollow, pitcherToFollow, SeatView } from "@blipit/scene3d/renderer/seat/SeatView";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import { PerspectiveCamera, Vector3 } from "three";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { playUntil } from "@test/helpers/broadcast";

import { filmGame } from "../../regressions/games.testHelper";

const pointer = (type: string, x: number, y: number, pointerId = 1) =>
  Object.assign(new Event(type), { clientX: x, clientY: y, pointerId });

describe("watching from a seat", () => {
  let game: ReturnType<typeof filmGame>;
  let camera: PerspectiveCamera;
  let canvas: HTMLCanvasElement;
  let view: SeatView;
  const settle = (frame: Parameters<SeatView["update"]>[0] = null) => {
    for (let i = 0; i < 60; i++) view.update(frame, 0.1);
    camera.updateMatrixWorld();
  };
  /** Radians between the middle of the picture and a spot. */
  const off = (spot: readonly [number, number, number]) =>
    camera
      .getWorldDirection(new Vector3())
      .angleTo(new Vector3(...spot).sub(camera.position).normalize());

  beforeAll(() => {
    game = filmGame(11);
  }, 300_000);

  beforeEach(() => {
    camera = new PerspectiveCamera(30, 16 / 9, 0.3, 900);
    canvas = document.createElement("canvas");
    view = new SeatView(camera, canvas);
    view.sit(DEFAULT_SEAT);
    settle();
  });

  it("stays in the seat and watches the diamond", () => {
    eyeAt(seatFor(DEFAULT_SEAT)).forEach((v, i) =>
      expect(camera.position.getComponent(i)).toBeCloseTo(v),
    );
    expect(off([0, 1, -9])).toBeLessThan(0.02);
  });

  it("turns to the big screen and back", () => {
    view.look("screen");
    settle();
    expect(off(SCREEN.centre as [number, number, number])).toBeLessThan(0.02);
    view.look("play");
    settle();
    expect(off([0, 1, -9])).toBeLessThan(0.02);
  });

  it("looks where the viewer drags, stays there, and tells the buttons", () => {
    const changed = vi.fn();
    view.subscribe(changed);
    const before = camera.getWorldDirection(new Vector3());
    canvas.dispatchEvent(pointer("pointerdown", 100, 100));
    canvas.dispatchEvent(pointer("pointermove", 160, 100));
    canvas.dispatchEvent(pointer("pointerup", 160, 100));
    settle();
    expect(view.attention()).toBe("own");
    expect(changed).toHaveBeenCalledTimes(1);
    expect(camera.getWorldDirection(new Vector3()).angleTo(before)).toBeGreaterThan(0.01);
  });

  it("keeps following after a tap, and ignores the right mouse button", () => {
    canvas.dispatchEvent(pointer("pointerdown", 100, 100));
    canvas.dispatchEvent(pointer("pointermove", 104, 103));
    canvas.dispatchEvent(pointer("pointerup", 104, 103));
    expect(view.attention()).toBe("play");
    canvas.dispatchEvent(Object.assign(pointer("pointerdown", 100, 100), { button: 2 }));
    canvas.dispatchEvent(pointer("pointermove", 200, 100));
    expect(view.attention()).toBe("play");
  });

  it("lets go of a drag that the browser took away", () => {
    canvas.dispatchEvent(pointer("pointerdown", 100, 100));
    canvas.dispatchEvent(pointer("lostpointercapture", 100, 100));
    canvas.dispatchEvent(pointer("pointermove", 200, 100));
    expect(view.attention()).toBe("play");
  });

  it("does not turn the head while a replay has the picture", () => {
    view.setActive(false);
    canvas.dispatchEvent(pointer("pointerdown", 100, 100));
    canvas.dispatchEvent(pointer("pointermove", 200, 100));
    canvas.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft" }));
    expect(view.attention()).toBe("play");
    view.setActive(true);
    canvas.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft" }));
    expect(view.attention()).toBe("own");
    canvas.dispatchEvent(new KeyboardEvent("keydown", { key: "Home" }));
    expect(view.attention()).toBe("play");
  });

  it("cannot be sat in once the ballpark is gone", () => {
    view.dispose();
    view.sit(DEFAULT_SEAT);
    expect(view.taken).toBe(false);
    expect(canvas.style.touchAction).toBe("");
  });

  it("zooms with two fingers without turning the head", () => {
    const { fov } = camera;
    canvas.dispatchEvent(pointer("pointerdown", 100, 100, 1));
    canvas.dispatchEvent(pointer("pointerdown", 200, 100, 2));
    canvas.dispatchEvent(pointer("pointermove", 300, 100, 2));
    settle();
    expect(camera.fov).toBeLessThan(fov * 0.6);
    expect(view.attention()).toBe("play");
  });

  const press = (key: string, times = 1) => {
    for (let i = 0; i < times; i++) canvas.dispatchEvent(new KeyboardEvent("keydown", { key }));
  };

  it("leans in a little by eye, and raises binoculars for anything closer", () => {
    const changed = vi.fn();
    view.subscribe(changed);
    const { fov } = camera;
    press("+");
    settle();
    expect(view.binoculars()).toBe(false);
    expect(camera.fov).toBeGreaterThan(fov / 1.45);
    press("+");
    settle();
    expect(view.binoculars()).toBe(true);
    expect(camera.fov).toBeLessThan(fov / 2.5);
    expect(changed).toHaveBeenCalledTimes(1);
    press("+", 30);
    settle();
    expect(camera.fov).toBeGreaterThan(fov / 9);
    press("-", 30);
    settle();
    expect(view.binoculars()).toBe(false);
    expect(camera.fov).toBeCloseTo(fov);
  });

  it("points binoculars at the batter, in any shape of picture", () => {
    for (const aspect of [0.55, 1, 16 / 9, 2.2]) {
      camera.aspect = aspect;
      for (const { seat } of FAVORITE_SEATS) {
        view.sit(seat);
        press("+", 12);
        settle();
        expect(off([0, 1, 0])).toBeLessThan(0.01);
      }
    }
  });

  it("keeps binoculars as strong when the viewer turns with them", () => {
    for (const { seat } of FAVORITE_SEATS) {
      view.sit(seat);
      press("+", 5);
      settle();
      const { fov } = camera;
      press("ArrowLeft");
      settle();
      expect(camera.fov).toBeCloseTo(fov);
    }
  });

  it("keeps the batter inside the circle while a panel covers the lower half", () => {
    Object.defineProperty(canvas, "clientWidth", { value: 390 });
    view.setCovered(true);
    for (const aspect of [0.46, 0.56, 0.84]) {
      camera.aspect = aspect;
      for (const { seat } of FAVORITE_SEATS) {
        view.sit(seat);
        press("+", 5);
        settle();
        const { x, y } = new Vector3(0, 1, 0).project(camera);
        expect(y).toBeGreaterThan(0.1);
        expect(Math.hypot(x * aspect, y) / Math.min(1, aspect)).toBeLessThan(0.85);
      }
    }
  });

  it("puts binoculars down for a replay, and leaves them behind with the seat", () => {
    press("+", 3);
    view.setActive(false);
    expect(view.binoculars()).toBe(false);
    view.setActive(true);
    expect(view.binoculars()).toBe(true);
    view.sit(FAVORITE_SEATS[3]!.seat);
    expect(view.binoculars()).toBe(false);
  });

  it("sways in the hand, from the same seat, and holds still for those who prefer it", () => {
    press("+", 4);
    settle();
    const looks = () =>
      Array.from({ length: 20 }, () => {
        view.update(null, 0.3);
        camera.updateMatrixWorld();
        return camera.getWorldDirection(new Vector3());
      });
    const wander = (all: Vector3[]) => Math.max(...all.map((v) => v.angleTo(all[0]!)));
    const swaying = wander(looks());
    expect(swaying).toBeGreaterThan(0.0005);
    expect(swaying).toBeLessThan(0.005);
    eyeAt(seatFor(DEFAULT_SEAT)).forEach((v, i) =>
      expect(camera.position.getComponent(i)).toBeCloseTo(v),
    );
    view.setStill(true);
    settle();
    expect(wander(looks())).toBeLessThan(1e-6);
  });

  it("does not turn by itself for viewers who prefer less motion", () => {
    const script = game.find((s) => s.hit && s.revealAt > 8)!;
    const contact = script.cues.find((c) => c.kind === "sound" && c.sound.startsWith("bat_"))!;
    const frame = { script, time: contact.t + 1.2 };
    settle(frame);
    expect(off([0, 1, -9])).toBeGreaterThan(0.05);
    view.setStill(true);
    settle(frame);
    expect(off([0, 1, -9])).toBeLessThan(0.02);
  });

  it("only follows a ball that has been hit", () => {
    for (const script of game.slice(0, 80)) {
      const contact = script.cues.find((c) => c.kind === "sound" && c.sound.startsWith("bat_"));
      const until = contact?.t ?? script.duration;
      for (let t = 0; t <= until; t += 0.5) expect(ballToFollow(script, t)).toBeNull();
    }
  });

  it.each([16 / 9, 0.45])("looks down at a new pitcher in the bullpen, aspect %f", (aspect) => {
    const events = playUntil(11, { wanted: ({ kind }) => kind === "pitching_change", count: 1 });
    const event = events.flat().find(({ kind }) => kind === "pitching_change")!;
    const script = buildPlayScript(event, { stage: null, pacing: "realistic", fromStands: true });
    const from = pitcherToFollow(script, 0)!;
    const behindPen = SECTIONS.filter(({ tier }) => tier.name === "bleacher").reduce((a, b) =>
      Math.hypot(a.centre[0] - from[0], a.centre[2] - from[2]) <
      Math.hypot(b.centre[0] - from[0], b.centre[2] - from[2])
        ? a
        : b,
    );
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    view.sit({ section: behindPen.id, row: 0, place: 0.5 });
    settle({ script, time: 0 });
    const seen = new Vector3(...from).project(camera);
    expect(Math.abs(seen.x)).toBeLessThan(0.95);
    expect(Math.abs(seen.y)).toBeLessThan(0.95);
    expect(seen.z).toBeLessThan(1);
    // Back to the game once the change is over.
    settle();
    expect(off(from)).toBeGreaterThan(0.3);
  });

  it("does not chase a bat that is only dropped after a walk", () => {
    const walk = game.find(
      (s) =>
        s.cues.some((c) => c.kind === "sound" && c.sound === "bat_drop") &&
        !s.cues.some(
          (c) => c.kind === "sound" && c.sound.startsWith("bat_") && c.sound !== "bat_drop",
        ),
    )!;
    expect(walk).toBeDefined();
    for (let t = 0; t <= walk.duration; t += 0.25) expect(ballToFollow(walk, t)).toBeNull();
  });

  it("gives the canvas back when the viewer leaves", () => {
    // Nobody comes nearer than this, so nobody in the picture is ever cut open.
    expect(camera.near).toBeCloseTo(0.25);
    view.sit(null);
    expect(camera.near).toBeCloseTo(0.3);
    expect(view.taken).toBe(false);
    expect(canvas.style.touchAction).toBe("");
    const before = camera.position.clone();
    view.update(null, 0.1);
    expect(camera.position.equals(before)).toBe(true);
  });
});
