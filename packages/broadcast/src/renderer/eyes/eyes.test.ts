import { liveFrom } from "@blipit/scene3d/renderer/eyes/attention";
import { EyesView, lensAt } from "@blipit/scene3d/renderer/eyes/EyesView";
import { headOf } from "@blipit/scene3d/renderer/eyes/head";
import { personAt } from "@blipit/scene3d/renderer/eyes/person";
import type { EyesChoice, EyesRole } from "@blipit/scene3d/renderer/eyes/roles";
import { contactOf } from "@blipit/scene3d/timeline/contact";
import { sampleActor, sampleBall, sampleRoot, toWorld } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import { PerspectiveCamera, Vector3 } from "three";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  degreesBetween,
  distance,
  filmGame,
  jointsOf,
  segmentAt,
} from "../../regressions/games.testHelper";
import type { PlayScript } from "../../timeline/playScript";

const role = (name: EyesRole): EyesChoice => ({ kind: "role", role: name });
const STEP = 1 / 30;
/** Sine of the angle from which a ball is as good as overhead: 65 degrees. */
const OVERHEAD = 0.906;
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
  const watch = (script: PlayScript, each: (time: number) => void = () => {}, from = 0) => {
    for (let time = from; time <= script.duration; time += STEP) {
      view.setActive(true);
      view.update({ script, time }, STEP);
      camera.updateMatrixWorld();
      each(time);
    }
  };

  it("rides along with the head, without a jolt or a whirl", () => {
    const plays = game.filter((s) => s.event.kind !== "session").slice(0, 14);
    const worst = { turn: 0, bob: 0, jump: 0, off: 0, sunk: 0 };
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
          if (view.own && !view.own.unseen)
            note("sunk", headAt(view.own.track, time).y - at.y, what);
          if (view.own) note("off", at.distanceTo(headAt(view.own.track, time)), what);
          if (before) {
            note("jump", at.distanceTo(before.at), what);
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
    // Nobody covers more ground than this in one picture, so nothing may jump either.
    expect(worst.jump, where.jump).toBeLessThan(0.36);
    // Any lower and the view would be inside their own chest.
    expect(worst.sunk, where.sunk).toBeLessThan(0.12);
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
          const metres = camera.position.distanceTo(spot.set(...ball));
          // Nobody bends their head far enough back for a ball right above them.
          if (metres < 3 || (ball[1] - camera.position.y) / metres > OVERHEAD) return;
          spot.project(camera);
          all++;
          if (Math.abs(spot.x) < 1 && Math.abs(spot.y) < 1 && spot.z < 1) seen++;
        });
      expect(all).toBeGreaterThan(100);
      expect(seen / all, name).toBeGreaterThan(0.88);
    }
  }, 60_000);

  it("does not move or turn before the bat meets the ball, whatever happens next", () => {
    const results = ["homerun", "fly_out", "ground_out", "single", "strikeout", "walk"];
    const plays = results.map((result) => game.find(ended(result))).filter((s) => s !== undefined);
    expect(plays.length).toBeGreaterThan(4);
    for (const name of ["batter", "C", "SS", "CF", "ump_plate", "runner"] as const) {
      for (const script of plays) {
        // Afresh, so that nobody is still turning round from the last play.
        view.choose(role(name));
        // The pitch that is hit or missed, not one of the warm-up throws of a new pitcher.
        const crossed = contactOf(script);
        const looks: { to: Vector3; fov: number }[] = [];
        const until = Math.min(crossed, liveFrom(script)) - STEP;
        const look = (time: number) => {
          if (time < until)
            looks.push({ to: camera.getWorldDirection(new Vector3()), fov: camera.fov });
        };
        watch(script, look, Math.max(0, crossed - 0.6));
        for (const { to, fov } of looks) {
          expect(to.angleTo(looks[0]!.to), `${name}, #${script.event.seq}`).toBeLessThan(0.2);
          expect(fov).toBeCloseTo(looks[0]!.fov, 0);
        }
      }
    }
  }, 60_000);

  it("holds still with motion turned off, and only ever cuts", () => {
    view.setStill(true);
    const plays = ["single", "walk", "strikeout"].map((result) => game.find(ended(result))!);
    plays.push(
      ...game.filter((s) => s.event.kind === "steal" || s.event.kind !== "pitch").slice(0, 4),
    );
    for (const name of ["batter", "runner", "P", "C"] as const)
      for (const script of plays) {
        view.choose(role(name));
        const spots = new Set<string>();
        watch(script, () => {
          const to = camera.getWorldDirection(new Vector3());
          spots.add([...camera.position.toArray(), ...to.toArray(), camera.fov].join());
          expect(view.own?.unseen ?? true).toBe(true);
        });
        // On arrival, after walking off, and perhaps for somebody new.
        expect(spots.size, `${name}, ${script.event.kind} #${script.event.seq}`).toBeLessThan(6);
      }
  }, 60_000);

  it("has a place on the field for every position and umpire, all game long", () => {
    const missing: string[] = [];
    // Changes between halves come before the next side has left its dugout.
    const stillInside = ({ actors }: PlayScript, name: string) =>
      actors.some((track) => track.role === name && track.visible[1] < 0);
    for (const name of ["batter", "P", "C", "CF", "ump_plate", "ump_first"] as const)
      for (const script of game)
        for (const k of [0.1, 0.5, 0.9])
          if (!personAt(script, k * script.duration, role(name)) && !stillInside(script, name))
            missing.push(`${name}, ${script.event.kind} #${script.event.seq} at ${k}`);
    expect(missing).toEqual([]);
  });

  it("stays put while the next fielder is still inside", () => {
    const inside = ({ actors }: PlayScript) =>
      actors.find((a) => /^([123]B|SS|[LCR]F|C)$/.test(a.role) && a.visible[1] < 0);
    const at = game.findIndex((s) => s.event.kind === "pinch_hitter" && inside(s));
    expect(at).toBeGreaterThan(0);
    view.choose(role(inside(game[at]!)!.role as EyesRole));
    watch(game[at - 1]!);
    const left = camera.position.clone();
    // Eyes sit in front of the neck, so they move a little as the head turns back to the field.
    watch(game[at]!, () => expect(camera.position.distanceTo(left)).toBeLessThan(0.2));
    expect(view.own).toBeNull();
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

  describe("when the viewer tries to move it", () => {
    const pointer = (type: string, x: number, pointerId = 1) =>
      canvas.dispatchEvent(
        Object.assign(new Event(type), { button: 0, clientX: x, clientY: 100, pointerId }),
      );
    const drag = () => {
      pointer("pointerdown", 100);
      for (const x of [104, 130, 190, 260]) pointer("pointermove", x);
      pointer("pointerup", 260);
    };
    const pinch = () => {
      pointer("pointerdown", 100, 1);
      pointer("pointerdown", 140, 2);
      for (const x of [170, 220]) pointer("pointermove", x, 2);
      for (const id of [1, 2]) pointer("pointerup", 220, id);
    };
    const wheel = () => canvas.dispatchEvent(Object.assign(new Event("wheel"), { deltaY: -240 }));
    const keys = () => {
      for (const key of ["ArrowLeft", "ArrowUp", "+", "-", "Home"])
        canvas.dispatchEvent(Object.assign(new Event("keydown"), { key }));
    };

    it.each([
      ["a drag", drag, 1],
      ["a pinch", pinch, 1],
      ["the wheel", wheel, 1],
      ["the keyboard", keys, 0],
    ])("does not turn or zoom with %s, and tells once", (_, attempt, told) => {
      const script = game.find(ended("fly_out"))!;
      const pictures = (tries: boolean) => {
        const seen: number[][] = [];
        view.choose(role("CF"));
        watch({ ...script, duration: 4 }, (time) => {
          if (tries && Math.abs(time - 1) < STEP / 2) attempt();
          const to = camera.getWorldDirection(new Vector3());
          seen.push([...camera.position.toArray(), ...to.toArray(), camera.fov]);
        });
        return seen;
      };
      const listener = vi.fn();
      const left = pictures(false);
      view.onAttempt(listener);
      const apart = pictures(true).map((one, i) => distance(one, left[i]!));
      expect(Math.max(...apart)).toBeLessThan(1e-6);
      expect(listener).toHaveBeenCalledTimes(told);
    });

    it("says nothing about a tap, or during a replay", () => {
      const listener = vi.fn();
      view.onAttempt(listener);
      view.choose(role("CF"));
      view.setActive(true);
      pointer("pointerdown", 100);
      pointer("pointermove", 104);
      pointer("pointerup", 104);
      view.setActive(false);
      drag();
      wheel();
      expect(listener).not.toHaveBeenCalled();
    });
  });

  /** Degrees between the middle of the picture and a spot on the ground plan. */
  const offBy = (spot: readonly number[]): number => {
    const to = camera.getWorldDirection(new Vector3());
    const { x, z } = camera.position;
    return Math.abs(
      degreesBetween(Math.atan2(to.x, to.z), Math.atan2(spot[0]! - x, spot.at(-1)! - z)),
    );
  };

  it("goes from a home run in the stands to the hitter on the way round", () => {
    const off: number[] = [];
    for (const script of game.filter(ended("homerun")).slice(0, 4)) {
      const hitter = script.actors.find((actor) => actor.role === "batter")!;
      const landed = script.ball.find(({ kind }) => kind === "dead")!.t0;
      for (const name of ["LF", "RF", "C", "ump_first"] as const) {
        view.choose(role(name));
        let inReach = 0;
        const look = (time: number) => {
          const { at, speed } = sampleRoot(hitter, time);
          const { facing } = headOf(view.own!.track, time);
          const { x, z } = camera.position;
          const turned = degreesBetween(Math.atan2(at[0] - x, at[1] - z), facing);
          // Nobody turns the head right round after him, and coming round takes a moment.
          const reaches = time > landed + 1.5 && speed > 3 && Math.abs(turned) < 80;
          inReach = reaches ? inReach + STEP : 0;
          if (inReach > 1.5) off.push(offBy(at));
        };
        watch(script, look, landed - 2);
      }
    }
    expect(off.length).toBeGreaterThan(500);
    expect(off.filter((angle) => angle < 15).length / off.length).toBeGreaterThan(0.95);
  });

  it("shows a batter who is out the way to the dugout, not the ball behind him", () => {
    const outs = game.filter((s) => ended("ground_out")(s) || ended("fly_out")(s)).slice(0, 8);
    let [ahead, all] = [0, 0];
    for (const script of outs) {
      view.choose(role("batter"));
      let walking = 0;
      watch(script, (time) => {
        const track = view.own?.track;
        const now = track && segmentAt(track, time);
        const ball = script.ball.findLast(({ t0 }) => t0 <= time);
        if (now?.motion !== "walk" || ball?.kind !== "held") return void (walking = 0);
        walking += STEP;
        const [dx, dz] = headOf(track!, time).moving;
        // Time to hear that it is over, and to turn round.
        if (walking < 3 || Math.hypot(dx, dz) < 1) return;
        const { x, z } = camera.position;
        all++;
        if (offBy([x + dx, 0, z + dz]) < 40) ahead++;
      });
    }
    expect(all).toBeGreaterThan(50);
    expect(ahead / all).toBeGreaterThan(0.9);
  });

  it("sees a throw round the infield come to its own glove", () => {
    let throws = 0;
    for (const script of game) {
      const contact = contactOf(script);
      script.ball.forEach((part, i) => {
        const [from, to] = [script.ball[i - 1], script.ball[i + 1]];
        if (part.kind !== "flight" || from?.kind !== "held" || to?.kind !== "held") return;
        if (!/^([123]B|SS)$/.test(to.by) || part.t1 > contact || part.t1 - part.t0 < 0.6) return;
        if (throws >= 12) return;
        throws++;
        view.choose(role(to.by as EyesRole));
        let off = 180;
        const from0 = Math.max(0, part.t0 - 0.5);
        watch(
          { ...script, duration: part.t1 - 0.1 },
          (time) => (off = offBy(sampleBall(script, time)!)),
          from0,
        );
        expect(off, `#${script.event.seq} to ${to.by}`).toBeLessThan(25);
      });
    }
    expect(throws).toBeGreaterThan(3);
  });

  it("turns back to the field once a batter has gone into the dugout", () => {
    const script = game.find(
      (s) => ended("strikeout")(s) && !personAt(s, s.duration - STEP, role("batter")),
    )!;
    view.choose(role("batter"));
    watch({ ...script, duration: script.duration + 3 });
    expect(view.own).toBeNull();
    expect(offBy([0, 0, -9])).toBeLessThan(5);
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
