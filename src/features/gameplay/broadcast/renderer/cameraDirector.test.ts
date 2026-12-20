import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { describe, expect, it } from "vitest";

import {
  type BroadcastPlay,
  createBroadcastSnapshot,
  sampleBroadcastPlay,
  sampleFieldTransition,
} from "../model";
import { GLOVE_CLOSE } from "../model/actionClock";
import { assignments } from "../model/coverage";
import { BAG_SIZE, BASES, distanceXZ } from "../model/field";
import { event, game, sequence } from "../model/transitionFixtures.testHelpers";
import { chooseShot, shotPose } from "./cameraDirector";

describe("broadcast director", () => {
  it.each(["pop", "fly"] as const)(
    "holds the catch of a third-out %s as stranded runners slow down",
    (contact) => {
      const before = {
        ...game,
        outs: 2,
        baseLayout: [1, 0, 0],
        baseRunnerIds: ["a2", null, null],
      } as typeof game;
      const play = event(before, { ...game, atBat: 1 }, { kind: "flyout", contact });
      const shots = new Set<string>();
      for (let i = 68; i < 96; i++) {
        const frame = sampleBroadcastPlay(play, i / 100);
        shots.add(
          chooseShot("automatic", {
            phase: frame.phase,
            frame,
            kind: play.kind,
            contact,
            thirdOut: true,
            reducedMotion: false,
          }),
        );
      }
      expect(shots).toEqual(new Set([contact === "pop" ? "popup" : "outfield"]));
    },
  );
  it.each(["R", "L"] as const)("keeps the catcher visible when a %s hitter settles", (side) => {
    const change = sequence(game, {
      ...game,
      batterIndex: [1, 0],
      handednessByTeam: [{ a1: side }, {}],
    });
    const frame = sampleFieldTransition(change, 0.92);
    const shot = shotPose("presentation", frame.ball, frame.players, undefined, frame.transition);
    const batter = frame.players.find((actor) => actor.id === "a1")!;
    const catcher = frame.players.find((actor) => actor.role === "catcher")!;
    const [x, , z] = shot.position;
    const sightline =
      x + ((batter.position[2] - z) / (catcher.position[2] - z)) * (catcher.position[0] - x);
    expect(Math.abs(sightline - batter.position[0])).toBeGreaterThan(0.85);
  });
  it("covers the side change in every view and releases manual framing for the entrance", () => {
    const change = sequence({ ...game, inning: 7 }, { ...game, inning: 7, atBat: 1 });
    const frame = sampleFieldTransition(change, 0.5);
    const context = { phase: frame.phase, frame, reducedMotion: false };
    expect(chooseShot("automatic", context)).toBe("presentation");
    expect(chooseShot("automatic", { ...context, reducedMotion: true })).toBe("presentation");
    for (const mode of ["free", "wide", "pitcher-close"] as const) {
      expect(chooseShot(mode, context)).toBe("presentation");
      expect(chooseShot(mode, { ...context, frame: sampleFieldTransition(change, 0.84) })).toBe(
        mode,
      );
    }
    const shot = shotPose("presentation", frame.ball, frame.players, undefined, frame.transition);
    expect(shot.position[2]).toBeLessThan(-17.5);
    expect(shot.target[2]).toBeLessThan(-24);
    expect(shot.target[2]).toBeGreaterThan(-34);
    expect(Math.abs(shot.target[0])).toBeLessThan(6);
    expect(shot.target[1]).toBeGreaterThan(4);
  });
  it.each([0, 1] as const)(
    "looks through the open front of dugout %d for a reserve exchange",
    (team) => {
      const before = { ...game, atBat: team };
      const playerOutId = before.lineupOrder[team][2];
      const lineupOrder: typeof game.lineupOrder = [...before.lineupOrder];
      lineupOrder[team] = lineupOrder[team].map((id) => (id === playerOutId ? "bench" : id));
      const play = event(
        before,
        { ...before, lineupOrder },
        { kind: "substitution", team, substitution: "batter", playerInId: "bench", playerOutId },
      );
      for (const progress of [0.2, 0.65]) {
        const frame = sampleBroadcastPlay(play, progress);
        expect(frame.transition?.substitution).toBe("lineup");
        const {
          position: [x, y, z],
          target,
        } = shotPose("presentation", frame.ball, frame.players, undefined, frame.transition);
        expect(Math.sign(x)).toBe(Math.sign(target[0]));
        expect(Math.abs(x) - z).toBeLessThan(0);
        expect(y).toBeLessThan(2.6);
        expect(target[0]).toBeCloseTo(frame.transition!.focus![0]);
      }
    },
  );
  it("covers the edit to the winning six before restoring the manual camera", () => {
    const finish = sequence(
      { ...game, inning: 9, outs: 2, score: [0, 2] },
      { ...game, inning: 9, score: [0, 2], gameOver: true },
    );
    for (const mode of ["home", "free", "overview"] as const) {
      const shot = (p: number) => {
        const frame = sampleFieldTransition(finish, p);
        return chooseShot(mode, { phase: frame.phase, frame, reducedMotion: false });
      };
      expect(shot(0.34)).toBe(mode);
      expect(shot(0.35)).toBe("presentation");
      expect(shot(0.79)).toBe("presentation");
      expect(shot(0.81)).toBe(mode);
    }
  });
  it("honors manual camera choices", () => {
    expect(chooseShot("wide", { phase: "pitch", kind: "single", reducedMotion: false })).toBe(
      "wide",
    );
    expect(chooseShot("free", { phase: "reset", kind: "single", reducedMotion: true })).toBe(
      "free",
    );
  });
  it("cuts to action only for actual simulated contact", () => {
    expect(chooseShot("automatic", { phase: "pitch", kind: "single", reducedMotion: false })).toBe(
      "pitching",
    );
    expect(
      chooseShot("automatic", { phase: "field", kind: "home-run", reducedMotion: false }),
    ).toBe("outfield");
    expect(
      chooseShot("automatic", { phase: "field", kind: "groundout", reducedMotion: false }),
    ).toBe("infield");
    expect(chooseShot("automatic", { phase: "field", kind: "steal", reducedMotion: false })).toBe(
      "runner",
    );
    expect(chooseShot("automatic", { phase: "field", kind: "ball", reducedMotion: false })).toBe(
      "pitching",
    );
    expect(chooseShot("automatic", { phase: "field", kind: "home-run", reducedMotion: true })).toBe(
      "wide",
    );
  });
  it.each([true, false])(
    "follows the jog to first on a walk (intentional %s)",
    (intentionalWalk) => {
      const before = createBroadcastSnapshot(createFreshGameState(["away", "home"]));
      const play: BroadcastPlay = {
        before,
        after: before,
        eventKey: "walk",
        kind: "walk",
        contact: "fly",
        swung: false,
        intentionalWalk,
        halfChanged: false,
        walkOff: false,
      };
      const shot = (p: number) => {
        const frame = sampleBroadcastPlay(play, p);
        return chooseShot("automatic", {
          frame,
          phase: frame.phase,
          kind: play.kind,
          reducedMotion: false,
        });
      };
      expect(shot(0.2)).toBe(intentionalWalk ? "runner" : "pitching");
      expect(shot(0.95)).toBe("runner");
      expect(shot(1)).toBe("pitching");
    },
  );

  it("tracks the ball for infield, outfield and runner shots", () => {
    const first = shotPose("outfield", [5, 9, 70]);
    const second = shotPose("outfield", [12, 3, 82]);
    expect(first.target).not.toEqual(second.target);
    expect(first.position).toEqual(second.position);
    expect(shotPose("runner", [10, 0, 15]).target[1]).toBeGreaterThan(0.5);
  });
  it.each(["ground", "line"] as const)(
    "shows the %s single settle in the glove before following the hitter to first",
    (contact) => {
      const play = event(game, { ...game, pitchKey: 164 }, { kind: "single", contact });
      play.before.teams = ["LAK", "RIV"];
      const [{ catchAt }] = assignments(play);
      const shot = (at: number) => {
        const frame = sampleBroadcastPlay(play, at);
        return chooseShot("automatic", {
          frame,
          kind: play.kind,
          phase: frame.phase,
          reducedMotion: false,
        });
      };
      expect(shot(catchAt)).toBe("infield");
      expect(shot(catchAt + GLOVE_CLOSE * 0.9)).toBe("infield");
      expect(shot(catchAt + GLOVE_CLOSE)).toBe("runner");
      expect(shot(catchAt)).toBe("infield");
    },
  );
  it("sees third inside the net and follows the go-ahead runner from second through home", () => {
    const play = event(
      {
        ...game,
        inning: 9,
        score: [1, 1],
        baseLayout: [1, 1, 0],
        baseRunnerIds: ["trail", "lead", null],
      },
      {
        ...game,
        inning: 9,
        score: [2, 1],
        baseLayout: [1, 0, 1],
        baseRunnerIds: ["a0", null, "trail"],
        batterIndex: [1, 0],
      },
      { kind: "single", contact: "ground" },
    );
    const approach = sampleBroadcastPlay(play, 0.76);
    expect(
      chooseShot("automatic", {
        frame: approach,
        kind: play.kind,
        phase: approach.phase,
        reducedMotion: false,
      }),
    ).toBe("infield");
    for (const p of [0.83, 0.88, 0.97, 0.985]) {
      const frame = sampleBroadcastPlay(play, p);
      const mode = chooseShot("automatic", {
        frame,
        kind: play.kind,
        phase: frame.phase,
        reducedMotion: false,
      });
      expect(mode).toBe("runner");
      const { position, target } = shotPose(mode, frame.ball, frame.players, play.kind);
      const [x, , z] = position;
      const cableX = 25.7 + ((35.6 - 25.7) * (z - 7)) / 16;
      expect(x).toBeLessThan(cableX - 1);
      const lead = frame.players.find((player) => player.id === "lead")!;
      expect(target[0]).toBeCloseTo(lead.position[0]);
      expect(target[2]).toBeCloseTo(lead.position[2]);
    }
    const held = { ...play, after: play.before };
    const frame = sampleBroadcastPlay(held, 0.78);
    expect(frame.players.some((p) => p.runningHome)).toBe(false);
  });
  it("holds the catch then follows the lead runner tagging from third on a sacrifice fly", () => {
    const state = createFreshGameState(["away", "home"]);
    const before = createBroadcastSnapshot({
      ...state,
      baseLayout: [0, 1, 1],
      baseRunnerIds: [null, "trail", "lead"],
    });
    const after = createBroadcastSnapshot({
      ...state,
      score: [1, 0],
      baseLayout: [0, 0, 1],
      baseRunnerIds: [null, null, "trail"],
    });
    const play: BroadcastPlay = {
      kind: "flyout",
      eventKey: "sac",
      before,
      after,
      swung: true,
      contact: "line",
      intentionalWalk: false,
      halfChanged: false,
      walkOff: false,
    };
    const view = (progress: number, reducedMotion = false) => {
      const frame = sampleBroadcastPlay(play, progress);
      const shot = chooseShot("automatic", {
        frame,
        phase: frame.phase,
        kind: play.kind,
        reducedMotion,
      });
      return { frame, shot, target: shotPose(shot, frame.ball, frame.players, play.kind).target };
    };
    expect(view(0.67).shot).toBe("outfield");
    // Show the ball entering the mitt, then the push from third while
    // the lead runner is still over the pad.
    expect(view(0.673).shot).toBe("outfield");
    const push = view(0.674);
    expect(push.shot).toBe("runner");
    expect(distanceXZ(push.target, BASES[3])).toBeLessThan(BAG_SIZE / 2);
    const fielder = push.frame.players.find((p) => p.hands?.holding === "glove")!;
    fielder.hands = { ...fielder.hands, holding: "throwing", squeeze: 0 };
    expect(
      chooseShot("automatic", {
        frame: push.frame,
        phase: push.frame.phase,
        kind: play.kind,
        reducedMotion: false,
      }),
    ).toBe("runner");
    expect(view(0.85, true).shot).toBe("wide");
    for (const p of [0.78, 0.85, 0.96, 0.99]) {
      const { frame, shot, target } = view(p);
      expect(shot).toBe("runner");
      const lead = frame.players.find((player) => player.id === "lead")!;
      expect(target[0]).toBeCloseTo(lead.position[0]);
      expect(target[2]).toBeCloseTo(lead.position[2]);
    }
    play.after = before;
    expect(view(0.674).shot).toBe("outfield");
    expect(view(0.85).shot).toBe("outfield");
  });
  it("holds contact, follows a drive over the wall and finds the hitter rounding the bases", () => {
    const before = createBroadcastSnapshot(createFreshGameState(["Home", "Away"]));
    const play: BroadcastPlay = {
      kind: "home-run",
      eventKey: "hr",
      before,
      after: before,
      swung: true,
      contact: "deep",
      intentionalWalk: false,
      halfChanged: false,
      walkOff: false,
    };
    const shot = (p: number) => {
      const frame = sampleBroadcastPlay(play, p);
      return chooseShot("automatic", {
        frame,
        phase: frame.phase,
        kind: play.kind,
        reducedMotion: false,
      });
    };
    expect(shot(0.36)).toBe("pitching");
    expect(shot(0.5)).toBe("outfield");
    expect(shot(0.85)).toBe("runner");
    const { ball, players } = sampleBroadcastPlay(play, 0.85);
    const batter = players.find((player) => player.role === "batter")!;
    const view = shotPose("runner", ball, players);
    expect(view.target[0]).toBeCloseTo(batter.position[0]);
    expect(view.target[2]).toBeCloseTo(batter.position[2]);
    expect(view.fov).toBeLessThan(26);
  });
});
