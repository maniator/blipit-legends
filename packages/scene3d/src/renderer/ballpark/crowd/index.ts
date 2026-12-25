import { type Camera, Color, Group, Matrix4, Vector2, Vector3 } from "three";

import type { Vec3 } from "../../../field/geometry";
import type { CrowdReaction } from "../../../timeline/types";
import type { CrowdMusic, DrawFieldLogo } from "../../types";
import type { QualityLevel, TeamLook } from "../../types";
import { buildSeats, type Seat, SECTIONS } from "../stands";
import { pick, seedOf } from "../variety";
import { createView, sharpness, type VisibleSection } from "../visibility";
import { type Batch, createBatches, FLOATS } from "./batches";
import { behave, LONGEST_REACTION, type Music, type Reaction } from "./behavior";
import { blocks, brushesPast, leftAlone, mayScramble } from "./clearance";
import { PROP_PART, TRAY_PART } from "./clips";
import { createLetters } from "./letters";
import type { CrowdLibrary } from "./library";
import { createNeighbours, recast } from "./neighbours";
import { Pattern, type Person, seatCrowd } from "./people";
import { createPeopleTexture } from "./peopleTexture";
import { type Chaser, NOTICE, planScramble } from "./scramble";
import { SHIFT_STEPS } from "./shader";
import { createWalkers, stepOf } from "./walkers";

export interface Crowd {
  group: Group;
  update(time: number, camera: Camera): void;
  /**
   * Simpler bodies, and fewer of them when there are many, for a second camera with a small picture.
   * The viewer's own crowd is untouched, and back once the function it returns is called.
   */
  film(time: number, camera: Camera): () => void;
  react(kind: CrowdReaction, intensity: number, favors: 0 | 1 | null): void;
  /**
   * Music they can hear, `startsIn` seconds from now, or null when it stops. Tell them before a
   * `stretch`, so that they sing with the organ and not with the announcement before it.
   */
  keepTime(music: CrowdMusic | null): void;
  /** Where to look. Null returns eyes to the batter and pitcher. */
  setFocus(point: readonly [number, number, number] | null): void;
  /** A ball about to come down, for whoever sits there to go for. Null when there is none. */
  expect(ball: { at: Vec3; seconds: number } | null): void;
  /** Leaves out whoever sits at this spot and just in front of it. Null brings them back. */
  keepClear(seat: readonly [number, number, number] | null): void;
  setReducedMotion(reduced: boolean): void;
  /** People on screen at each level of detail, nearest first. */
  readonly shown: readonly number[];
  dispose(): void;
}

interface CrowdOptions {
  drawLogo?: DrawFieldLogo;
  library: CrowdLibrary;
  quality: QualityLevel;
  teams: readonly [TeamLook, TeamLook];
  identity: string;
  /** Fetches more people, for the seats round a viewer in the stands. */
  neighbours?: () => Promise<CrowdLibrary>;
  /** Share of the park's light that reaches the stands; floodlights point at the field. */
  light?: number;
}

/** How many of the closest people get the most detailed body. */
const CLOSE_UPS: Record<QualityLevel, number> = { low: 20, medium: 70, high: 120, ultra: 300 };
/** Screen pixels per metre at which each level takes over from the one below it. */
const STEPS: Record<QualityLevel, readonly [number, number, number]> = {
  low: [150, 56, 20],
  medium: [120, 34, 14],
  high: [105, 42, 15],
  ultra: [85, 28, 10],
};
const LEVELS = 4;
const INFIELD = new Vector3(0, 1.2, -9);
const MAX_REACTIONS = 6;
/** Updates per second for each person, by level of detail; people far away change less often. */
const RATES = [60, 30, 12, 8] as const;
/** After a jump in time longer than this, everyone is worked out afresh. */
const STALE = 0.3;
const MOVED = 0.2;
/** People are kept this far past the edge of the picture, as a share of it, so a pan finds them. */
const MARGIN = 1.35;
/** Room for a whole person, arms up, around their seat. */
const BODY = 1.5;
/** Share of the picture's height the camera may turn before the crowd is chosen again. */
const TURNED = 0.12;
const HEAD_HEIGHT = 1.15;
/**
 * Share past a limit someone keeps their level of detail. The last of the close-ups sits exactly on
 * it, and rounding alone would swap their body back and forth as the lens drifts.
 */
const KEEP = 0.08;
/** Triangles for the people in a second camera's picture, and seconds between their movements. */
const FILMED: Record<QualityLevel, number> = {
  low: 0,
  medium: 130_000,
  high: 400_000,
  ultra: 600_000,
};
const FILMED_PACE = 0.4;
/** That picture is about a quarter as tall as the screen that `STEPS` speak of. */
const FILMED_SMALLER = 3.5;
/** People come and go from it an eighth of the crowd at a time, and always the same ones. */
const SHARES = 8;
/** Seconds after which nobody is still up for a ball that came their way. */
const FORGOTTEN = 14;

/** Seconds a landing may be off before it is worth working out again. */
const NEARLY = 0.25;
/** A landing off by more than this is another showing of the same ball. */
const ADJUSTED = 2;

/** Six bits each, in the fraction of a number; the shader takes them apart again. */
const packMouth = (open = 0, round = 0.5): number =>
  (Math.round(Math.min(1, open) * 63) + (Math.round(round * 62) + 0.5) / 64) / 64;

const clamp = (v: number, limit: number): number => Math.min(limit, Math.max(-limit, v));

export const createCrowd = ({
  library,
  quality,
  teams,
  identity,
  neighbours,
  drawLogo,
  light = 1,
}: CrowdOptions): Crowd => {
  const seed = seedOf(`crowd:${identity}`);
  const people = seatCrowd(buildSeats(), seed, quality, teams);
  const seeds = people.map((_, i) => Math.floor(pick(seed, i, 91) * 4294967296));
  const ranges = SECTIONS.map(() => ({ start: 0, count: 0 }));
  const bodies = library.bodies.map(() => 0);
  people.forEach((p, i) => {
    const range = ranges[p.seat.section]!;
    if (range.count++ === 0) range.start = i;
    bodies[p.body]!++;
  });

  const walkers = createWalkers(seed, quality === "low" ? 0.45 : 1);
  const cast = [
    ...people,
    ...walkers.map((w, i) => dressWalker(w.vendor, w.body, people, i, teams)),
  ];
  const texture = createPeopleTexture(cast, seed);
  const batches = createBatches();
  const rich = quality !== "low";
  const letters = createLetters(teams, drawLogo);
  const base = { library, people: texture, letters, rich, light };
  const seated: (Batch | null)[][] = bodies.map((count, body) =>
    Array.from({ length: LEVELS }, (_, level) => {
      if (!count) return null;
      const capacity = level === 0 ? Math.min(count, CLOSE_UPS[quality]) : count;
      return batches.add({ ...base, body, level, capacity, rich: rich && level < 3 });
    }),
  );
  const walking = new Map<number, Batch>();
  for (const { body } of walkers) {
    if (walking.has(body)) continue;
    walking.set(
      body,
      batches.add({ ...base, body, level: 1, capacity: walkers.length, walking: true }),
    );
  }

  // Made when somebody first films, which only happens from a seat.
  let extras: ReturnType<typeof createBatches> | null = null;
  let filmed: (Batch | null)[][] = [];
  const triangles = library.bodies.map((b) => b.levels.map((g) => g.index!.count / 3));
  const group = new Group();
  group.add(batches.group);

  const view = createView();
  const eye = new Vector3();
  const ahead = new Vector3();
  const focus = INFIELD.clone();
  /** Where eyes are going; they take a moment to get there. */
  const goal = INFIELD.clone();
  let chase: { spot: Vec3; lands: number; starts: number; plan: Map<number, Chaser> } | null = null;
  const shown = [0, 0, 0, 0];
  let reactions: Reaction[] = [];
  let music: Music | null = null;
  let now = 0;
  let still = false;
  /** Where a viewer sits, if anywhere, who made room for them, and who walks past too close. */
  let viewer: Vec3 | null = null;
  let away = new Set<number>();
  let alone = new Set<number>();
  /** Too near the viewer to run after a ball, or to swing a big foam finger. */
  let quiet = new Set<number>();
  let elsewhere = new Set<number>();
  let guests: ReturnType<typeof createNeighbours> | null = null;
  let fetched: Promise<CrowdLibrary> | null = null;
  let disposed = false;
  let drawnAt = -1;
  let drawnFrom = "";
  let drawnFov = 0;
  const drawnEye = new Vector3();
  const drawnAhead = new Vector3();
  const clip = new Matrix4();
  /** How much a metre at one metre away fills of half the picture, across and up. */
  const scale = new Vector2();
  /** Set when something other than the clock or the camera changes what people do. */
  let changed = true;
  // What everyone was last seen doing, so that only a few have to be worked out each frame.
  const doing = new Float32Array(people.length * FLOATS);
  const doneAt = new Float64Array(people.length).fill(-Infinity);
  /** The level of detail each person was last drawn at. */
  const levelOf = new Uint8Array(people.length).fill(LEVELS);

  const place = (batch: Batch, i: number, person: Person, time: number, level: number): void => {
    const from = i * FLOATS;
    const age = time - doneAt[i]!;
    // A different share of the crowd comes due each time, which spreads the work over frames.
    const due = age < 0 || age > STALE || age >= (0.6 + 0.4 * person.energy) / RATES[level]!;
    if (changed || ((due || chase?.plan.has(i)) && age !== 0)) {
      think(i, person, time);
      doneAt[i] = time;
    }
    if (guests?.cast.has(i)) {
      guests.add(i, doing, from);
      return;
    }
    const o = batch.count++ * FLOATS;
    for (let k = 0; k < FLOATS; k++) batch.data[o + k] = doing[from + k]!;
  };

  const think = (i: number, person: Person, time: number): void => {
    const own = seeds[i]!;
    const chaser = still ? undefined : chase?.plan.get(i);
    const news = chaser ? [...reactions, chaser.reaction] : reactions;
    const m = behave(alone.has(i) ? { ...person, friend: 0 } : person, own, time, news, still);
    const o = i * FLOATS;
    doing[o] = i;
    doing[o + 1] = library.pose(m.from);
    doing[o + 2] = library.pose(m.to);
    doing[o + 3] = m.mix;
    let yaw = 0;
    let pitch = 0;
    if (m.watching) {
      const { x, y, z, yaw: facing } = person.seat;
      const dx = focus.x - x;
      const dz = focus.z - z;
      const turn = Math.atan2(dx, dz) - facing;
      const drift = still ? 0 : Math.sin(time * (0.25 + pick(own, 20) * 0.3) + own) * 0.13;
      yaw = clamp(Math.atan2(Math.sin(turn), Math.cos(turn)) + drift, 0.95);
      pitch = clamp(Math.atan2(y + HEAD_HEIGHT - focus.y, Math.hypot(dx, dz)), 0.5) * 0.8;
    }
    doing[o + 4] = yaw;
    doing[o + 5] = pitch;
    // The whole part is what they hold; the fraction packs how open and how round the mouth is.
    const held =
      person.finger && !quiet.has(i) && m.prop === "none" ? PROP_PART.finger : PROP_PART[m.prop];
    doing[o + 6] = held + (still ? 0 : packMouth(m.voice, m.round));
    doing[o + 7] = m.lift + (chaser ? Math.round(chaser.shift(time) * SHIFT_STEPS) : 0);
  };

  /** Distance within which people are the closest few, however the camera is placed. */
  const closeUpRange = (visible: readonly VisibleSection[], reach: number): number => {
    const distances: number[] = [];
    for (const { id, distance } of visible) {
      if (distance > reach) break;
      const { start, count } = ranges[id]!;
      for (let i = start; i < start + count; i++) {
        const { x, y, z } = people[i]!.seat;
        const d = Math.hypot(x - eye.x, y + 0.8 - eye.y, z - eye.z);
        if (d < reach && inPicture(x, y, z)) distances.push(d);
      }
    }
    if (distances.length <= CLOSE_UPS[quality]) return reach;
    return distances.sort((a, b) => a - b)[CLOSE_UPS[quality]]!;
  };

  /** Whole sections reach far past the picture, even behind a camera that sits in the stands. */
  const inPicture = (x: number, y: number, z: number): boolean => {
    const e = clip.elements;
    const h = y + 0.8;
    const w = e[3]! * x + e[7]! * h + e[11]! * z + e[15]!;
    if (w < -BODY) return false;
    const reach = Math.max(0, w) * MARGIN;
    return (
      Math.abs(e[0]! * x + e[4]! * h + e[8]! * z + e[12]!) < reach + BODY * scale.x &&
      Math.abs(e[1]! * x + e[5]! * h + e[9]! * z + e[13]!) < reach + BODY * scale.y
    );
  };

  const fill = (visible: readonly VisibleSection[], time: number, zoom: number): void => {
    const [near, middle, far] = STEPS[quality];
    const limit = closeUpRange(visible, zoom / near);
    shown.fill(0);
    for (const levels of seated) for (const batch of levels) if (batch) batch.count = 0;
    guests?.begin();
    for (const { id, pixels } of visible) {
      const { start, count } = ranges[id]!;
      const distant = pixels < far * (1 - KEEP);
      for (let i = start; i < start + count; i++) {
        const person = people[i]!;
        const { x, y, z } = person.seat;
        if (!inPicture(x, y, z) || away.has(i)) {
          levelOf[i] = LEVELS;
          continue;
        }
        let level = 3;
        if (!distant) {
          const metres = Math.max(0.5, Math.hypot(x - eye.x, y + 0.8 - eye.y, z - eye.z));
          const last = levelOf[i]!;
          const within = (k: number, edge: number): boolean =>
            metres < edge * (last <= k ? 1 + KEEP : 1);
          level = within(0, limit) ? 0 : within(1, zoom / middle) ? 1 : within(2, zoom / far) ? 2 : 3; // prettier-ignore
        }
        if (guests?.cast.has(i)) level = 0;
        const levels = seated[person.body]!;
        if (level === 0 && !guests?.cast.has(i) && levels[0]!.count >= levels[0]!.capacity)
          level = 1;
        levelOf[i] = level;
        shown[level]!++;
        place(levels[level]!, i, person, time, level);
      }
    }
    for (const levels of seated) for (const batch of levels) batch?.flush();
    guests?.flush();
  };

  const walk = (visible: readonly VisibleSection[], time: number): void => {
    const seen = new Set(visible.filter((v) => v.pixels > STEPS[quality][2]).map((v) => v.id));
    for (const batch of walking.values()) batch.count = 0;
    walkers.forEach((w, k) => {
      if (!seen.has(w.section) || elsewhere.has(k)) return;
      const batch = walking.get(w.body)!;
      const s = stepOf(w, still ? 0 : time);
      batch.data.set(
        [
          people.length + k,
          library.pose(s.from),
          library.pose(s.to),
          s.mix,
          0,
          0,
          w.vendor ? TRAY_PART : -1,
          s.slope,
          s.x,
          s.y,
          s.z,
          s.yaw,
        ],
        batch.count++ * 12,
      );
    });
    for (const batch of walking.values()) batch.flush();
  };

  const film = (time: number, camera: Camera): (() => void) => {
    if (!extras) {
      const made = createBatches();
      extras = made;
      group.add(made.group);
      filmed = bodies.map((count, body) =>
        Array.from({ length: LEVELS }, (_, level) =>
          count && level > 0
            ? made.add({ ...base, body, level, capacity: count, rich: rich && level < 3 })
            : null,
        ),
      );
    }
    const visible = view.sections(camera);
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    scale.set(camera.projectionMatrix.elements[0]!, camera.projectionMatrix.elements[5]!);
    const [, middle, far] = STEPS[quality];
    const seen: { i: number; level: number }[] = [];
    // What everyone would cost with at best a middling body, and with at best a simple one.
    const cost = [0, 0, 0];
    for (const { id, pixels } of visible) {
      const size = pixels / FILMED_SMALLER;
      const level = size > middle ? 1 : size > far / 2 ? 2 : 3;
      const { start, count } = ranges[id]!;
      for (let i = start; i < start + count; i++) {
        const { seat, body } = people[i]!;
        if (!inPicture(seat.x, seat.y, seat.z)) continue;
        seen.push({ i, level });
        for (const best of [1, 2]) cost[best]! += triangles[body]![Math.max(best, level)]!;
      }
    }
    const best = cost[1]! > FILMED[quality] ? 2 : 1;
    const share = Math.max(1, Math.floor((FILMED[quality] / cost[best]!) * SHARES)) / SHARES;
    for (const levels of filmed) for (const batch of levels) if (batch) batch.count = 0;
    for (const { i, level } of seen) {
      if (seeds[i]! >= share * 4294967296) continue;
      const person = people[i]!;
      if (Math.abs(time - doneAt[i]!) > FILMED_PACE) {
        think(i, person, time);
        doneAt[i] = time;
      }
      const batch = filmed[person.body]![Math.max(best, level)]!;
      const o = batch.count++ * FLOATS;
      for (let n = 0; n < FLOATS; n++) batch.data[o + n] = doing[i * FLOATS + n]!;
    }
    for (const levels of filmed) for (const batch of levels) batch?.flush();
    const { group: theirs } = extras;
    batches.group.visible = false;
    guests?.show(false);
    theirs.visible = true;
    return () => {
      batches.group.visible = true;
      guests?.show(true);
      theirs.visible = false;
    };
  };

  /** Without the file the usual crowd stays, which is what they would have seen anyway. */
  const invite = async (seat: Vec3 | readonly [number, number, number]): Promise<void> => {
    fetched ??= neighbours?.() ?? null;
    const more = await fetched?.catch(() => {
      fetched = null;
      return null;
    });
    if (!more || disposed || guests || !viewer?.every((v, k) => v === seat[k])) return;
    const cast = recast(people, { spot: viewer, away, quality });
    guests = createNeighbours(group, {
      guests: more,
      library,
      people,
      cast,
      letters,
      seed,
      rich,
      light,
    });
    changed = true;
  };

  const note = (reaction: Reaction): void => {
    reactions.push(reaction);
    if (reactions.length > MAX_REACTIONS) reactions.shift();
  };

  return {
    group,
    shown,
    film,
    update: (time, camera) => {
      const passed = time - now;
      now = time;
      if (passed > 0 && passed < STALE) focus.lerp(goal, 1 - Math.exp(-passed * 7));
      else focus.copy(goal);
      if (chase && Math.abs(time - chase.lands) > FORGOTTEN) chase = null;
      if (reactions.length) {
        // Seeking backward forgets reactions that have not happened yet.
        reactions = reactions.filter((r) => r.at <= time + 1e-3 && time - r.at < LONGEST_REACTION);
      }
      const visible = view.sections(camera);
      eye.setFromMatrixPosition(camera.matrixWorld);
      camera.getWorldDirection(ahead);
      clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      scale.set(camera.projectionMatrix.elements[0]!, camera.projectionMatrix.elements[5]!);
      const key = visible.map((v) => v.id).sort((a, b) => a - b).join(); // prettier-ignore
      const closest = visible[0]?.pixels ?? 0;
      const zoom = sharpness(camera);
      const turned = ahead.distanceTo(drawnAhead) * scale.y > TURNED * 2;
      if (key === drawnFrom && !turned) {
        if (time === drawnAt) {
          // Paused: redraw only for a new camera position, or a change of settings.
          if (!changed && zoom === drawnFov && eye.distanceTo(drawnEye) < MOVED) return;
        } else {
          // Distant crowds move at a lower rate; nobody can tell, and phones stay cool.
          const [near, middle] = STEPS[quality];
          const pause = closest > near ? 0 : closest > middle ? 1 / 31 : 1 / 21;
          if (Math.abs(time - drawnAt) < pause) return;
        }
      }
      drawnFrom = key;
      drawnAt = time;
      drawnFov = zoom;
      drawnEye.copy(eye);
      drawnAhead.copy(ahead);
      fill(visible, time, zoom);
      walk(visible, time);
      changed = false;
    },
    react: (kind, intensity, favors) => {
      const strength = Math.min(1, Math.max(0, intensity));
      if (strength === 0) return;
      const song =
        kind === "stretch" &&
        music?.sung &&
        music.until === undefined &&
        now < music.at + music.seconds
          ? music
          : undefined;
      note({ kind, at: now, intensity: strength, favors, music: song });
    },
    keepTime: (next) => {
      if (music && music.until === undefined) music.until = now;
      if (!next) return;
      const { startsIn, ...tune } = next;
      music = { ...tune, at: now + startsIn };
      // The organist plays for the home side.
      if (!tune.sung && tune.claps.length)
        note({ kind: "rally", at: now, intensity: 1, favors: 1, music });
    },
    setFocus: (point) => {
      if (point) goal.set(...point);
      else goal.copy(INFIELD);
    },
    expect: (ball) => {
      if (!ball) {
        // Skipped, or the replay stopped short: the ball never came.
        if (chase && now < chase.lands - NEARLY) chase = null;
        return;
      }
      const { at: spot, seconds } = ball;
      const lands = now + seconds;
      const known = chase !== null && spot.every((v, k) => v === chase!.spot[k]);
      const drift = known ? lands - chase!.lands : Infinity;
      if (Math.abs(drift) < NEARLY) return;
      // Changing speed moves the landing; those already up stay up. A second look starts over.
      const already = Math.abs(drift) < ADJUSTED && chase!.starts <= now;
      const starts = already ? chase!.starts : Math.max(now, lands - NOTICE);
      const seat = viewer;
      const mayJoin = seat ? (who: Seat): boolean => mayScramble(who, seat) : undefined;
      chase = {
        spot,
        lands,
        starts,
        plan: planScramble(people, { spot, lands, starts, seed, mayJoin }),
      };
    },
    keepClear: (seat) => {
      viewer = seat && [...seat];
      away = new Set(seat ? people.flatMap((p, i) => (blocks(p.seat, seat) ? [i] : [])) : []);
      alone = leftAlone(people, away);
      quiet = new Set(seat ? people.flatMap((p, i) => (mayScramble(p.seat, seat) ? [] : [i])) : []);
      elsewhere = new Set(seat ? walkers.flatMap((w, k) => (brushesPast(w, seat) ? [k] : [])) : []); // prettier-ignore
      chase = null;
      changed = true;
      guests?.dispose();
      guests = null;
      if (seat) void invite(seat);
    },
    setReducedMotion: (reduced) => {
      still = reduced;
      changed = true;
    },
    dispose: () => {
      disposed = true;
      guests?.dispose();
      void fetched?.then(
        (more) => more.dispose(),
        () => {},
      );
      batches.dispose();
      extras?.dispose();
      texture.dispose();
      letters.dispose();
    },
  };
};

const dressWalker = (
  vendor: boolean,
  body: number,
  people: readonly Person[],
  k: number,
  teams: readonly [TeamLook, TeamLook],
): Person => {
  const model = people.find((p, i) => i > k * 97 && p.body === body) ?? people[0]!;
  if (!vendor) return model;
  return {
    ...model,
    body,
    loyal: false,
    pattern: Pattern.stripes,
    cap: true,
    shades: false,
    colors: {
      ...model.colors,
      shirt: new Color("#f2c230"),
      trim: new Color("#f6efdc"),
      cap: new Color(teams[1].primary),
    },
  };
};
