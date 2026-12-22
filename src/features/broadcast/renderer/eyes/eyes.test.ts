import type { ActorTrack, PlayScript } from "@feat/broadcast/timeline/types";
import { PerspectiveCamera, Vector3 } from "three";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { filmGame, jointsOf } from "../../regressions/games.testHelper";
import { sampleActor, sampleBall, toWorld } from "../../timeline/sampling";
import { liveFrom } from "./attention";
import { EyesView, lensAt } from "./EyesView";
import { headOf } from "./head";
import { personAt } from "./person";
import type { EyesChoice, EyesRole } from "./roles";

const role = (name: EyesRole): EyesChoice => ({ kind: "role", role: name });
const STEP = 1 / 30;
const ended = (result: string) => (s: PlayScript) =>
  s.event.kind === "pitch" && s.event.result === result;

let game: PlayScript[];
beforeAll(() => {
  game = filmGame(11);
}, 300_000);

const headAt = (track: ActorTrack, time: number): Vector3 => {
  const { root, scale, pose } = sampleActor(track, time);
  return new Vector3(...toWorld(root, scale, jointsOf(pose).head));
};

describe("who the viewer sees through", () => {
  it("finds the real head in every kind of movement", () => {
    for (const script of game.slice(0, 40))
      for (const track of script.actors.slice(0, 14)) {
        const time = Math.min(script.duration, script.revealAt + 0.5);
        expect(headAt(track, time).distanceTo(new Vector3(...headOf(track, time).at))).toBeLessThan(
          0.001,
        );
      }
  });

  it("stays with one player at bat, on base and in the field", () => {
    const hit = game.find(ended("single"))!;
    const batter = hit.actors.find((a) => a.role === "batter")!;
    const choice: EyesChoice = { kind: "player", team: batter.team!, id: batter.playerId! };
    const jobs = new Set(
      game.map((s) => personAt(s, Math.max(0, s.revealAt - 0.1), choice)?.role).filter(Boolean),
    );
    expect(jobs).toContain("batter");
    expect([...jobs].some((job) => job!.startsWith("runner"))).toBe(true);
    expect([...jobs].some((job) => /^(P|C|SS|[123]B|[LCR]F)$/.test(job!))).toBe(true);
  });

  it("goes by the lead runner, and by the batter with nobody on", () => {
    const at = (s: PlayScript) => personAt(s, s.revealAt / 2, role("runner"))?.role;
    const pitches = game.filter((s) => s.event.kind === "pitch");
    const empty = pitches.find((s) => !s.event.before.baseLayout.some(Boolean))!;
    const second = pitches.find(
      (s) => s.event.before.baseLayout[1] && !s.event.before.baseLayout[2],
    )!;
    expect(at(empty)).toBe("batter");
    expect(at(second)).toBe("runner_2");
  });
});

describe("the view", () => {
  let camera: PerspectiveCamera;
  let canvas: HTMLCanvasElement;
  let view: EyesView;
  beforeEach(() => {
    camera = new PerspectiveCamera(30, 16 / 9, 0.3, 900);
    canvas = document.createElement("canvas");
    view = new EyesView(camera, canvas);
  });
  afterEach(() => view.dispose());

  /** Shows a play the way the scene does, and calls back after every picture. */
  const watch = (script: PlayScript, each: (time: number) => void = () => {}) => {
    for (let time = 0; time <= script.duration; time += STEP) {
      view.setActive(true);
      view.update({ script, time }, STEP);
      camera.updateMatrixWorld();
      each(time);
    }
  };

  it("rides along with the head, without a jolt or a whirl", () => {
    const plays = game.filter((s) => s.event.kind !== "session").slice(0, 14);
    const worst = { turn: 0, bob: 0, off: 0 };
    const where: Record<string, string> = {};
    const note = (key: keyof typeof worst, value: number, what: string) => {
      if (value > worst[key]) [worst[key], where[key]] = [value, what];
    };
    for (const name of ["batter", "C", "SS", "CF", "ump_plate", "ump_first"] as const) {
      view.choose(role(name));
      for (const script of plays) {
        let before: { at: Vector3; to: Vector3 } | null = null;
        watch(script, (time) => {
          const to = camera.getWorldDirection(new Vector3());
          const at = camera.position.clone();
          const what = `#${script.event.seq} ${name} ${time.toFixed(1)}`;
          if (view.own) note("off", at.distanceTo(headAt(view.own.track, time)), what);
          if (before && at.distanceTo(before.at) < 0.6) {
            note("turn", to.angleTo(before.to) / STEP, what);
            note("bob", Math.abs(at.y - before.at.y) / STEP, what);
          }
          before = { at, to };
        });
      }
    }
    // Radians and metres a second. A real head turns faster; a picture may not.
    expect(worst.turn, where.turn).toBeLessThan(4.6);
    expect(worst.bob, where.bob).toBeLessThan(1.8);
    expect(worst.off, where.off).toBeLessThan(0.9);
  }, 120_000);

  it("keeps a batted ball in a fielder's picture", () => {
    const spot = new Vector3();
    for (const name of ["SS", "CF", "P", "ump_plate"] as const) {
      view.choose(role(name));
      let [seen, all] = [0, 0];
      for (const script of game.filter(ended("fly_out")).slice(0, 6))
        watch(script, (time) => {
          const ball = sampleBall(script, time);
          if (!ball || time < liveFrom(script) + 0.6 || time > script.revealAt) return;
          if (camera.position.distanceTo(spot.set(...ball)) < 3) return;
          spot.project(camera);
          all++;
          if (Math.abs(spot.x) < 1 && Math.abs(spot.y) < 1 && spot.z < 1) seen++;
        });
      expect(all).toBeGreaterThan(100);
      expect(seen / all, name).toBeGreaterThan(0.88);
    }
  }, 60_000);

  it("does not turn before the bat meets the ball, whatever happens next", () => {
    const quiet = (s: PlayScript) =>
      s.event.kind === "pitch" && s.revealAt < Infinity && liveFrom(s) < Infinity;
    const script = game.find(quiet)!;
    const contact = liveFrom(script);
    view.choose(role("SS"));
    const looks: Vector3[] = [];
    watch(script, (time) => {
      if (time > contact - 0.8 && time < contact - STEP)
        looks.push(camera.getWorldDirection(new Vector3()));
    });
    expect(looks.length).toBeGreaterThan(10);
    for (const look of looks) expect(look.angleTo(looks[0]!)).toBeLessThan(0.05);
  });

  it("holds one steady picture through the play with motion turned off", () => {
    view.setStill(true);
    view.choose(role("batter"));
    const script = game.find(ended("single"))!;
    const spots = new Set<string>();
    let sawOneself = false;
    watch(script, (time) => {
      if (time < liveFrom(script)) return;
      const to = camera.getWorldDirection(new Vector3());
      spots.add([...camera.position.toArray(), ...to.toArray(), camera.fov].join());
      sawOneself ||= view.own === null;
      expect(view.own?.unseen ?? true).toBe(true);
    });
    // The batter runs off, and is drawn whole once the view is no longer theirs.
    expect(spots.size).toBe(1);
    expect(sawOneself).toBe(true);
  });

  it("watches from the dugout rail while its player is nowhere on the field", () => {
    view.choose({ kind: "player", team: 1, id: "in-the-bullpen" });
    view.update({ script: game[5]!, time: 1 }, STEP);
    expect(view.own).toBeNull();
    // Home sits on the first-base side.
    expect(camera.position.x).toBeGreaterThan(15);
    expect(camera.position.y).toBeGreaterThan(1.4);
    expect(camera.position.y).toBeLessThan(1.9);
  });

  it("looks where the viewer drags, tells the buttons, and goes back to the play", () => {
    const changed = vi.fn();
    view.subscribe(changed);
    view.choose(role("CF"));
    const script = game.find(ended("fly_out"))!;
    const show = (seconds: number) => {
      for (let t = 0; t < seconds; t += STEP) view.update({ script, time: 1 }, STEP);
      return camera.getWorldDirection(new Vector3());
    };
    vi.spyOn(canvas, "clientHeight", "get").mockReturnValue(400);
    view.setActive(true);
    const before = show(1);
    const pointer = (type: string, x: number) =>
      canvas.dispatchEvent(
        Object.assign(new Event(type), { clientX: x, clientY: 100, pointerId: 1 }),
      );
    pointer("pointerdown", 100);
    pointer("pointermove", 160);
    pointer("pointerup", 160);
    expect(view.attention()).toBe("own");
    expect(changed).toHaveBeenCalledOnce();
    const away = show(1);
    expect(away.angleTo(before)).toBeGreaterThan(0.05);
    expect(show(1).angleTo(away)).toBeLessThan(0.01);
    canvas.dispatchEvent(Object.assign(new Event("keydown"), { key: "Home" }));
    expect(view.attention()).toBe("play");
    expect(show(3).angleTo(before)).toBeLessThan(0.02);
  });

  it("gives the lens and the picture back to the cameras for a replay, and when left", () => {
    view.choose(role("C"));
    view.setActive(true);
    view.update({ script: game[5]!, time: 1 }, STEP);
    expect(camera.near).toBeLessThan(0.2);
    expect(view.own?.track.role).toBe("C");
    view.setActive(false);
    expect(camera.near).toBe(0.3);
    expect(view.own).toBeNull();
    view.setActive(true);
    view.choose(null);
    expect(view.taken).toBe(false);
    expect(camera.near).toBe(0.3);
    expect(canvas.getAttribute("role")).toBeNull();
  });

  it("leans in for people far from the plate, and opens up for the play", () => {
    expect(lensAt(90, 1.8, false)).toBeLessThan(lensAt(2, 1.8, false));
    expect(lensAt(90, 1.8, true)).toBeGreaterThan(lensAt(2, 1.8, false));
    expect(lensAt(2, 0.5, false)).toBeGreaterThan(lensAt(2, 1.8, false));
  });
});
