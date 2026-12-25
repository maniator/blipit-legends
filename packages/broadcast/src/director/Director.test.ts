import { distance } from "@blipit/scene3d/field/geometry";
import { sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { Cue, Pacing } from "@blipit/scene3d/timeline/types";
import type { PlayEvent, State } from "@feat/gameplay/context/index";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { buildPlayScript } from "../timeline/buildScript";
import type { PlayScript } from "../timeline/playScript";
import type { Clip } from "./Director";
import { Director } from "./Director";

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

let events: PlayEvent[];
beforeAll(() => {
  events = playGame(42).events;
});

/** Feeds the next event only when the last has settled, as the scheduler does. */
const watch = (pacing: Pacing, frame: () => number, control?: (d: Director, n: number) => void) => {
  const cues: { cue: Cue; seq: number }[] = [];
  const revealed: number[] = [0];
  const director = new Director(pacing, {
    onCue: (cue, script) => cues.push({ cue, seq: script.event.seq }),
  });
  director.subscribe(() => {
    const { revealedSeq } = director.snapshot();
    if (revealed[revealed.length - 1] !== revealedSeq) revealed.push(revealedSeq);
  });
  let next = 0;
  let steps = 0;
  while ((next < events.length || !director.snapshot().settled) && steps < 400_000) {
    if (director.snapshot().settled) director.enqueue([events[next++]]);
    control?.(director, steps);
    director.advance(frame());
    steps++;
  }
  return { cues, revealed: revealed.slice(1), director };
};

describe("Director", () => {
  it.each<Pacing>(["realistic", "brisk", "fast", "instant"])(
    "shows a complete %s game: every outcome once, in order",
    (pacing) => {
      const { revealed, director } = watch(pacing, () => 0.25);
      expect(revealed).toEqual(events.map((e) => e.seq));
      expect(director.snapshot().revealed).toBe(events[events.length - 1]);
    },
  );

  it("emits the same cues whatever the frame rate", () => {
    const list = (dt: number) =>
      watch("brisk", () => dt).cues.map(({ cue, seq }) => `${seq}:${cue.kind}:${cue.t.toFixed(3)}`);
    const smooth = list(0.05);
    // Hidden tabs tick about once a second.
    const hidden = list(1);
    expect(new Set(hidden)).toEqual(new Set(smooth));
    expect(hidden).toHaveLength(smooth.length);
  });

  it("survives skipping, pausing, replaying and changing speed at any moment", () => {
    const pace: Pacing[] = ["realistic", "fast", "brisk"];
    const { revealed } = watch(
      "realistic",
      () => 0.3,
      (d, n) => {
        if (n % 37 === 0) d.skip();
        if (n % 53 === 0) d.setPaused(true);
        if (n % 53 === 9) d.setPaused(false);
        if (n % 71 === 0) d.startReplay();
        if (n % 71 === 5) d.seekReplay(0.8);
        if (n % 97 === 0) d.setPacing(pace[(n / 97) % 3]);
      },
    );
    expect(revealed).toEqual(events.map((e) => e.seq));
  });

  it("keeps an outcome private until its reveal cue", () => {
    const director = new Director("realistic");
    director.enqueue([events[0]]);
    const { script } = director.frame()!;
    director.advance(script.revealAt - 0.05 > 5 ? 5 : script.revealAt - 0.05);
    while (director.frame()!.time < script.revealAt - 0.3) director.advance(0.1);
    expect(director.snapshot()).toMatchObject({ revealed: null, settled: false });
    director.advance(0.5);
    expect(director.snapshot().revealed).toBe(events[0]);
  });

  it("tells of a pitch once it is at the plate, and until the next play begins", () => {
    const director = new Director("realistic");
    const hit = events.find((e) => e.kind === "pitch" && e.outcome === "in_play")!;
    const next = events.find((e) => e.seq > hit.seq)!;
    director.enqueue([hit, next]);
    const { script } = director.frame()!;
    while (director.frame()!.time < script.thrownAt! - 0.05) {
      expect(director.snapshot().thrown).toBeNull();
      director.advance(0.05);
    }
    director.advance(0.1);
    // The ball is still in the air: what becomes of it is nobody's business yet.
    expect(director.snapshot()).toMatchObject({ thrown: hit, revealed: null });
    while (director.frame()!.script === script) {
      expect(director.snapshot().thrown).toBe(hit);
      director.advance(0.25);
    }
    expect(director.snapshot()).toMatchObject({ thrown: null, revealed: hit });
  });

  it("shows the pitch of a replay, though the next play has begun behind it", () => {
    const director = new Director("realistic");
    const [first, second] = events.filter((e) => e.kind === "pitch");
    director.enqueue([first]);
    director.skip();
    director.startReplay();
    director.enqueue([second]);
    director.advance(0.1);
    expect(director.snapshot().thrown).toBe(first);
    director.endReplay();
    expect(director.snapshot().thrown).toBeNull();
  });

  it("tells of a pitch in the highlights once it is at the plate again", () => {
    const director = new Director("realistic");
    const hit = events.find((e) => e.kind === "pitch" && e.outcome === "in_play")!;
    const script = buildPlayScript(hit, { stage: null, pacing: "realistic" });
    const [from, to] = [script.thrownAt! - 1, script.duration];
    director.playClips([{ script, from, to, rate: 1, look: "live" }], "highlights");
    for (let i = 0; i < 9; i++) director.advance(0.1);
    expect(director.snapshot().thrown).toBeNull();
    director.advance(0.2);
    expect(director.snapshot().thrown).toBe(hit);
  });

  it("leaves the last pitch up at Fast until the same batter gets the next one", () => {
    const director = new Director("fast");
    const pitches = events.filter((e) => e.kind === "pitch");
    const first = pitches.findIndex(
      (e, i) => e.result === null && pitches[i + 1].seq === e.seq + 1,
    );
    director.enqueue([pitches[first], pitches[first + 1]]);
    while (director.frame()!.script.event !== pitches[first + 1]) director.advance(0.25);
    expect(director.snapshot().thrown).toBe(pitches[first]);
    while (director.frame()!.time < director.frame()!.script.thrownAt!) director.advance(0.05);
    expect(director.snapshot().thrown).toBe(pitches[first + 1]);
  });

  it("counts a pitch that is not acted out as thrown", () => {
    const director = new Director("instant");
    director.enqueue(events.slice(0, 3));
    expect(director.snapshot().thrown).toBe(events[2]);
  });

  it("holds time while paused and does not advance the live play during a replay", () => {
    const director = new Director("realistic");
    director.enqueue([events[0]]);
    director.skip();
    director.enqueue([events[1]]);
    director.advance(1);
    const live = director.frame()!.time;
    director.startReplay();
    expect(director.frame()).toMatchObject({ replaying: true });
    expect(director.frame()!.script.event).toBe(events[0]);
    director.advance(0.2);
    director.endReplay();
    expect(director.frame()!.time).toBe(live);
    director.setPaused(true);
    director.advance(3);
    expect(director.frame()!.time).toBe(live);
  });

  it("plays a replay asked for while paused, and pauses the replay itself on request", () => {
    const director = new Director("realistic");
    director.enqueue([events[0]]);
    director.skip();
    director.setPaused(true);
    director.startReplay();
    const from = director.replay()!.time;
    director.advance(0.2);
    const moved = director.replay()!.time;
    expect(moved).toBeGreaterThan(from);
    director.setPaused(false);
    director.setPaused(true);
    director.advance(0.2);
    expect(director.replay()!.time).toBe(moved);
  });

  it("replays silently and never reveals again", () => {
    const onCue = vi.fn();
    const director = new Director("realistic", { onCue });
    director.enqueue([events[0]]);
    director.skip();
    onCue.mockClear();
    director.startReplay();
    for (let i = 0; i < 400 && director.snapshot().replaying; i++) director.advance(0.1);
    expect(director.snapshot().replaying).toBe(false);
    expect(onCue).not.toHaveBeenCalled();
  });

  it("bounds the queue by settling the oldest plays", () => {
    const director = new Director("realistic");
    director.enqueue(events.slice(0, 40));
    expect(director.snapshot().revealedSeq).toBeGreaterThanOrEqual(events[30].seq);
  });

  it("drops everything when another game is loaded", () => {
    const onFlush = vi.fn();
    const director = new Director("realistic", { onFlush });
    director.enqueue(events.slice(0, 3));
    const { before, after, inning, battingTeam } = events[9];
    director.enqueue([{ kind: "session", seq: 99, before, after, inning, battingTeam }]);
    expect(onFlush).toHaveBeenCalled();
    // The new game's players wait in their places instead of leaving an empty field.
    expect(director.frame()!.script.event.kind).toBe("session");
    expect(director.frame()!.script.actors.length).toBeGreaterThan(9);
    expect(director.snapshot()).toMatchObject({ settled: true, revealed: null, revealedSeq: 99 });
  });

  describe("the introductions before the first pitch", () => {
    const opening = (patch: Partial<State> = {}): PlayEvent => {
      const { before, inning, battingTeam } = events[0];
      const state = { ...before, ...patch };
      return { kind: "session", seq: 0, before: state, after: state, inning, battingTeam };
    };
    const introduced = (pacing: Pacing = "realistic", patch: Partial<State> = {}) => {
      const listener = { onScript: vi.fn(), onCue: vi.fn(), onFlush: vi.fn(), onRevised: vi.fn() };
      const director = new Director(pacing, listener);
      director.standBy(opening(patch));
      director.introduce(opening(patch));
      const beats = () =>
        listener.onCue.mock.calls.flatMap(([cue]) => (cue.kind === "booth" ? [cue.beat] : []));
      return { director, listener, beats };
    };
    const run = (director: Director, seconds: number) => {
      for (let t = 0; t < seconds; t += 0.25) director.advance(0.25);
    };

    it("holds the game until they are over, then goes straight to the first hitter", () => {
      const { director, beats } = introduced();
      expect(director.snapshot()).toMatchObject({ settled: false, unfolding: false });
      const boards = new Set<string>();
      director.subscribe(() => boards.add(JSON.stringify(director.snapshot().pregame?.board)));
      run(director, 99);
      expect(director.snapshot()).toMatchObject({ settled: true, pregame: null, revealedSeq: 0 });
      expect(beats()).toEqual(["welcome", "starters", "lineup_away", "lineup_home"]);
      expect(boards).toContain('{"kind":"title"}');
      for (const team of [0, 1])
        for (const page of [0, 1, 2])
          expect(boards).toContain(JSON.stringify({ kind: "lineup", team, page }));
      director.enqueue([events[0]]);
      run(director, 3);
      expect(beats().at(-1)).toBe("matchup");
      expect(director.snapshot().revealed).toBeNull();
    });

    it("shows both teams loosening up, then the home side on the field, and goes on from there", () => {
      const { director, listener } = introduced();
      const roles = () => director.frame()!.script.actors.map(({ role }) => role);
      run(director, 22);
      expect(director.frame()!.time).toBeCloseTo(22);
      expect(roles()).toContain("exit_0");
      expect(roles()).not.toContain("P");
      run(director, 2);
      // The second part has a clock of its own, and nobody writes the announcers' words again.
      expect(director.frame()).toMatchObject({ time: 1, elapsed: 1 });
      expect(roles()).toContain("P");
      expect(listener.onScript).toHaveBeenCalledOnce();
      run(director, 99);
      const pitcher = () =>
        sampleRoot(
          director.frame()!.script.actors.find(({ role }) => role === "P")!,
          director.frame()!.time,
        ).at;
      const was = pitcher();
      director.enqueue([events[0]]);
      expect(distance(pitcher(), was)).toBeLessThan(0.3);
    });

    it("go on with a player who comes in while the teams loosen up", () => {
      const { director, listener } = introduced();
      run(director, 10);
      director.enqueue([substitution("pinch_hitter")]);
      expect(director.snapshot()).toMatchObject({ revealedSeq: 1, settled: false });
      expect(director.frame()!.time).toBeCloseTo(10);
      run(director, 99);
      expect(listener.onScript).toHaveBeenCalledOnce();
    });

    it("skips all of it at once, and nothing of the first pitch", () => {
      const { director, listener } = introduced();
      run(director, 10);
      expect(director.snapshot().canSkip).toBe(true);
      director.skip();
      expect(listener.onFlush).toHaveBeenCalledOnce();
      expect(director.snapshot()).toMatchObject({ settled: true, pregame: null, canSkip: false });
      director.enqueue([events[0]]);
      expect(director.frame()).toMatchObject({ time: 0, script: { event: events[0] } });
      expect(director.snapshot().revealed).toBeNull();
    });

    it.each<[string, Partial<State>]>([
      ["a pitch has been thrown", { strikes: 1 }],
      ["the game is further along", { inning: 3 }],
      ["the manager has something to decide", { pendingDecision: { kind: "bunt" } }],
    ])("stay out of it when %s", (_, patch) => {
      const { director } = introduced("realistic", patch);
      expect(director.snapshot()).toMatchObject({ settled: true, pregame: null });
    });

    it("are left out at Instant, and given up when the viewer is in a hurry", () => {
      expect(introduced("instant").director.snapshot().settled).toBe(true);
      const { director } = introduced();
      director.setPacing("fast");
      expect(director.snapshot()).toMatchObject({ settled: true, pregame: null });
    });

    it("come again for a new game", () => {
      const { director } = introduced();
      run(director, 99);
      director.enqueue([{ ...opening(), seq: 50 }]);
      expect(director.snapshot().pregame).not.toBeNull();
    });

    const substitution = (kind: string, seq = 1): PlayEvent =>
      ({
        ...events[0],
        seq,
        kind,
        team: 0,
        inId: "in",
        outId: "out",
        after: { ...events[0].before, substitutedOut: [["out"], []] },
      }) as unknown as PlayEvent;

    it("come for the game that was loaded, not for the one before it", () => {
      const late = { ...events[0].before, inning: 4 };
      const { director } = introduced();
      director.enqueue([{ ...opening(), seq: 50, after: late }]);
      expect(director.snapshot().pregame).toBeNull();
      director.enqueue([{ ...opening({ inning: 4 }), seq: 51, after: events[0].before }]);
      expect(director.snapshot().pregame).not.toBeNull();
    });

    it("take one press of Skip for one, and a later one for the pitch", () => {
      const { director } = introduced();
      run(director, 10);
      director.skip();
      director.enqueue([events[0]]);
      run(director, 0.25);
      director.skip();
      expect(director.snapshot().revealed).toBeNull();
      run(director, 1);
      director.skip();
      expect(director.snapshot().revealed).toBe(events[0]);
    });

    it("go on with a player who came in before his turn, and act nothing out later", () => {
      const { director, listener } = introduced();
      run(director, 25);
      const move = substitution("pinch_hitter");
      director.enqueue([move]);
      expect(director.snapshot()).toMatchObject({ revealedSeq: 1, settled: false });
      expect(director.snapshot().pregame).not.toBeNull();
      const [script, time] = listener.onRevised.mock.calls[0];
      expect(script.event.before).toBe(move.after);
      expect(time).toBeCloseTo(25);
      run(director, 99);
      expect(director.snapshot().settled).toBe(true);
      expect(listener.onScript).toHaveBeenCalledOnce();
    });

    it("still show and announce a change made after the player was introduced", () => {
      const { director, listener } = introduced();
      run(director, 45);
      const move = substitution("pinch_hitter");
      director.enqueue([move]);
      expect(director.snapshot()).toMatchObject({ revealedSeq: 1 });
      run(director, 50);
      expect(listener.onScript.mock.calls.at(-1)![0].event).toBe(move);
    });

    it("start with the changes made while the announcers were getting ready", () => {
      const director = new Director("realistic");
      director.standBy(opening());
      director.enqueue([substitution("pinch_hitter")]);
      director.introduce(opening());
      expect(director.snapshot()).toMatchObject({ revealedSeq: 1 });
      expect(director.snapshot().pregame).not.toBeNull();
    });

    it("get shorter at once at a quicker pace or from a seat", () => {
      const { director, listener } = introduced();
      run(director, 5);
      director.setPacing("brisk");
      expect(listener.onRevised).toHaveBeenCalledOnce();
      expect(listener.onRevised.mock.calls[0][0].duration).toBeCloseTo(37, 0);
      run(director, 30);
      director.setPacing("realistic");
      director.setFromStands(true);
      expect(director.snapshot()).toMatchObject({ settled: true, pregame: null });
    });

    it("are left out where the stage has its reasons", () => {
      const director = new Director("realistic", { mayIntroduce: () => false });
      director.introduce(opening());
      expect(director.snapshot().pregame).toBeNull();
    });
  });

  describe("a manager's changes while paused", () => {
    const change = (seq: number): PlayEvent => ({
      ...events[1],
      seq,
      kind: "pinch_hitter",
      team: 0,
      inId: `in${seq}`,
      outId: `out${seq}`,
    });
    const pitch = (seq: number): PlayEvent => ({
      ...events.find((event) => event.kind === "pitch")!,
      seq,
    });

    it("count at once, one after another, and are shown on resuming", () => {
      const shown: number[] = [];
      const director = new Director("realistic", {
        onCue: (cue, script) => cue.kind === "reveal" && shown.push(script.event.seq),
      });
      director.setPaused(true);
      for (const seq of [1, 2]) {
        director.enqueue([change(seq)]);
        expect(director.snapshot()).toMatchObject({ settled: true, revealedSeq: seq });
      }
      const seen: number[] = [];
      director.subscribe(() => seen.push(director.snapshot().revealedSeq));
      director.setPaused(false);
      expect(director.snapshot().settled).toBe(false);
      for (let i = 0; i < 400 && !director.snapshot().settled; i++) director.advance(0.25);
      expect(shown).toEqual([1, 2]);
      expect(new Set(seen)).toEqual(new Set([2]));
      expect(director.snapshot().settled).toBe(true);
    });

    it("wait behind a pitch whose result nobody has seen", () => {
      const director = new Director("realistic");
      director.enqueue([pitch(1)]);
      director.advance(0.1);
      director.setPaused(true);
      director.enqueue([change(2)]);
      expect(director.snapshot()).toMatchObject({ settled: false, revealedSeq: 0 });
    });
  });
});

describe("Director clips", () => {
  const seen = (count: number, listener = {}) => {
    const director = new Director("realistic", listener);
    const scripts = events.slice(0, count).map((event) => {
      director.enqueue([event]);
      const { script } = director.frame()!;
      director.skip();
      return script;
    });
    return { director, scripts };
  };
  const clip = (script: PlayScript, extra: Partial<Clip> = {}): Clip => ({
    script,
    from: 0,
    to: script.duration,
    rate: 1,
    look: "live",
    ...extra,
  });
  const run = (director: Director, visit: () => void = () => {}) => {
    for (let i = 0; i < 20_000 && director.snapshot().clip; i++) {
      visit();
      director.advance(0.1);
    }
  };

  it("plays each clip once, in order, and then returns to live", () => {
    const { director, scripts } = seen(3);
    const before = director.snapshot();
    director.playClips(
      scripts.map((script) => clip(script)),
      "highlights",
    );
    const order: string[] = [];
    run(director, () => {
      const { index, count, script } = director.snapshot().clip!;
      const name = `${index}/${count} #${script.event.seq}`;
      if (order[order.length - 1] !== name) order.push(name);
      expect(director.frame()).toMatchObject({ script, replaying: false });
      expect(director.snapshot().revealedSeq).toBe(before.revealedSeq);
    });
    expect(order).toEqual(scripts.map(({ event }, i) => `${i}/3 #${event.seq}`));
    expect(director.snapshot()).toMatchObject({ replaying: false, clip: null, settled: true });
  });

  it("brings back every field and crowd sound of a highlight once, and nobody else's", () => {
    const onCue = vi.fn();
    const { director, scripts } = seen(3, { onCue });
    onCue.mockClear();
    director.playClips(
      scripts.map((script) => clip(script)),
      "highlights",
    );
    run(director);
    const wanted = scripts.flatMap(({ cues }) =>
      cues.filter(({ kind, t }) => /sound|umpire|crowd/.test(kind) && t > 0),
    );
    expect(onCue.mock.calls.map(([cue]) => cue)).toEqual(wanted);
  });

  it("covers every cut and says when the outcome is known", () => {
    const { director, scripts } = seen(2);
    director.playClips(
      scripts.map((script) => clip(script)),
      "highlights",
    );
    expect(director.snapshot().clip).toMatchObject({ cover: "closed", revealed: false });
    const covers: string[] = [];
    run(director, () => {
      const { cover, revealed, script } = director.snapshot().clip!;
      if (covers[covers.length - 1] !== cover) covers.push(cover);
      expect(revealed).toBe(director.frame()!.time >= script.revealAt);
    });
    expect(covers).toEqual(["closed", "open", "closing", "closed", "open", "closing"]);
  });

  it("steps between clips and leaves after the last", () => {
    const { director, scripts } = seen(2);
    director.playClips(
      scripts.map((script) => clip(script)),
      "highlights",
    );
    director.skipClip(-1);
    expect(director.snapshot().clip?.index).toBe(0);
    director.skipClip(1);
    expect(director.snapshot().clip?.index).toBe(1);
    director.skipClip(1);
    expect(director.snapshot().clip).toBeNull();
  });

  it("lets the announcers talk over a replay the broadcast starts, and hands on its camera", () => {
    const onFlush = vi.fn();
    const onCue = vi.fn();
    const { director, scripts } = seen(1, { onFlush, onCue });
    onFlush.mockClear();
    onCue.mockClear();
    const shot = { kind: "batter_close", subject: "batter" } as const;
    director.playClips(
      [clip(scripts[0], { shot, to: 1 }), clip(scripts[0], { look: "replay", to: 1 })],
      "auto",
    );
    expect(director.frame()?.shot).toEqual(shot);
    run(director);
    expect(onCue).not.toHaveBeenCalled();
    director.playClips([clip(scripts[0]), clip(scripts[0])], "auto");
    director.skip();
    expect(director.snapshot().clip).toBeNull();
    expect(onFlush).not.toHaveBeenCalled();
  });

  it("drops the clips when another game begins", () => {
    const { director, scripts } = seen(1);
    director.playClips([clip(scripts[0])], "highlights");
    const { before, after, inning, battingTeam } = events[0];
    director.enqueue([{ kind: "session", seq: 99, before, after, inning, battingTeam }]);
    expect(director.snapshot().clip).toBeNull();
  });
});

it("offers no replay of an older play once later ones went by at Instant", () => {
  const plays = events.filter(({ kind }) => kind === "pitch");
  const director = new Director("fast", {});
  director.enqueue([plays[0]]);
  while (!director.snapshot().settled) director.advance(0.1);
  expect(director.snapshot().canReplay).toBe(true);
  director.setPacing("instant");
  expect(director.snapshot().canReplay).toBe(true);
  director.enqueue([plays[1]]);
  expect(director.snapshot()).toMatchObject({ canReplay: false, revealedSeq: plays[1].seq });
  director.startReplay();
  expect(director.snapshot().replaying).toBe(false);
  // Back at a speed that shows plays, the next one can be seen again.
  director.setPacing("fast");
  director.enqueue([plays[2]]);
  while (!director.snapshot().settled) director.advance(0.1);
  expect(director.snapshot().canReplay).toBe(true);
});
