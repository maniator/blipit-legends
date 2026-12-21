import type { CrowdReaction } from "@feat/broadcast/timeline/types";
import { type Camera, Color, type Group, type Texture, Vector3 } from "three";

import type { QualityLevel, TeamLook } from "../../types";
import { buildSeats, SECTIONS } from "../stands";
import { pick, seedOf } from "../variety";
import { createView, sharpness, type VisibleSection } from "../visibility";
import { type Batch, createBatches, FLOATS } from "./batches";
import { behave, LONGEST_REACTION, type Reaction } from "./behavior";
import { PROP_PART } from "./clips";
import { createLetters } from "./letters";
import type { CrowdLibrary } from "./library";
import { Pattern, type Person, seatCrowd } from "./people";
import { createPeopleTexture } from "./peopleTexture";
import { createWalkers, stepOf } from "./walkers";

export interface Crowd {
  group: Group;
  update(time: number, camera: Camera): void;
  react(kind: CrowdReaction, intensity: number, favors: 0 | 1 | null): void;
  /** Where to look. Null returns eyes to the batter and pitcher. */
  setFocus(point: readonly [number, number, number] | null): void;
  setReducedMotion(reduced: boolean): void;
  /** People on screen at each level of detail, nearest first. */
  readonly shown: readonly number[];
  dispose(): void;
}

interface CrowdOptions {
  library: CrowdLibrary;
  detail: Texture;
  quality: QualityLevel;
  teams: readonly [TeamLook, TeamLook];
  identity: string;
}

/** How many of the closest people get the most detailed body. */
const CLOSE_UPS: Record<QualityLevel, number> = { low: 12, medium: 48, high: 120, ultra: 300 };
/** Screen pixels per metre at which each level takes over from the one below it. */
const STEPS: Record<QualityLevel, readonly [number, number, number]> = {
  low: [170, 72, 28],
  medium: [135, 56, 21],
  high: [105, 42, 15],
  ultra: [85, 28, 10],
};
const LEVELS = 4;
const INFIELD = new Vector3(0, 1.2, -9);
const MAX_REACTIONS = 6;
const HEAD_HEIGHT = 1.15;

const clamp = (v: number, limit: number): number => Math.min(limit, Math.max(-limit, v));

export const createCrowd = ({ library, detail, quality, teams, identity }: CrowdOptions): Crowd => {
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
  const letters = createLetters(teams);
  const base = { library, people: texture, detail, letters, rich };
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

  const view = createView();
  const eye = new Vector3();
  const ahead = new Vector3();
  const focus = INFIELD.clone();
  const shown = [0, 0, 0, 0];
  let reactions: Reaction[] = [];
  let now = 0;
  let still = false;
  let drawnAt = -1;
  let drawnFrom = "";

  const place = (batch: Batch, i: number, person: Person, time: number): void => {
    const own = seeds[i]!;
    const m = behave(person, own, time, reactions, still);
    const o = batch.count++ * FLOATS;
    const { data } = batch;
    data[o] = i;
    data[o + 1] = library.pose(m.from);
    data[o + 2] = library.pose(m.to);
    data[o + 3] = m.mix;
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
    data[o + 4] = yaw;
    data[o + 5] = pitch;
    data[o + 6] = person.finger && m.prop === "none" ? PROP_PART.finger : PROP_PART[m.prop];
    data[o + 7] = m.lift;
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
        if (d < reach && inFront(x, y, z)) distances.push(d);
      }
    }
    if (distances.length <= CLOSE_UPS[quality]) return reach;
    return distances.sort((a, b) => a - b)[CLOSE_UPS[quality]]!;
  };

  const inFront = (x: number, y: number, z: number): boolean =>
    (x - eye.x) * ahead.x + (y - eye.y) * ahead.y + (z - eye.z) * ahead.z > 0;

  const fill = (visible: readonly VisibleSection[], time: number, zoom: number): void => {
    const [near, middle, far] = STEPS[quality];
    const limit = closeUpRange(visible, zoom / near);
    shown.fill(0);
    for (const levels of seated) for (const batch of levels) if (batch) batch.count = 0;
    for (const { id, pixels } of visible) {
      const { start, count } = ranges[id]!;
      const coarse = pixels > middle ? 1 : pixels > far ? 2 : 3;
      for (let i = start; i < start + count; i++) {
        const person = people[i]!;
        const { x, y, z } = person.seat;
        let level = coarse;
        if (coarse < 3) {
          const own = zoom / Math.max(0.5, Math.hypot(x - eye.x, y + 0.8 - eye.y, z - eye.z));
          level = zoom / own < limit ? 0 : own > middle ? 1 : own > far ? 2 : 3;
        }
        const levels = seated[person.body]!;
        if (level === 0 && levels[0]!.count >= levels[0]!.capacity) level = 1;
        shown[level]!++;
        place(levels[level]!, i, person, time);
      }
    }
    for (const levels of seated) for (const batch of levels) batch?.flush();
  };

  const walk = (visible: readonly VisibleSection[], time: number): void => {
    const seen = new Set(visible.filter((v) => v.pixels > STEPS[quality][2]).map((v) => v.id));
    for (const batch of walking.values()) batch.count = 0;
    walkers.forEach((w, k) => {
      if (!seen.has(w.section)) return;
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
          -1,
          0,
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

  return {
    group: batches.group,
    shown,
    update: (time, camera) => {
      now = time;
      if (reactions.length) {
        // Seeking backward forgets reactions that have not happened yet.
        reactions = reactions.filter((r) => r.at <= time + 1e-3 && time - r.at < LONGEST_REACTION);
      }
      const visible = view.sections(camera);
      eye.setFromMatrixPosition(camera.matrixWorld);
      camera.getWorldDirection(ahead);
      const key = visible.map((v) => v.id).join();
      const closest = visible[0]?.pixels ?? 0;
      // Distant crowds move at a lower rate; nobody can tell, and phones stay cool.
      const pause = closest > STEPS[quality][0] ? 0 : closest > STEPS[quality][1] ? 1 / 31 : 1 / 16;
      if (key === drawnFrom && Math.abs(time - drawnAt) < pause) return;
      if (key === drawnFrom && time === drawnAt) return;
      drawnFrom = key;
      drawnAt = time;
      fill(visible, time, sharpness(camera));
      walk(visible, time);
    },
    react: (kind, intensity, favors) => {
      const strength = Math.min(1, Math.max(0, intensity));
      if (strength === 0) return;
      reactions.push({ kind, at: now, intensity: strength, favors });
      if (reactions.length > MAX_REACTIONS) reactions.shift();
    },
    setFocus: (point) => {
      if (point) focus.set(...point);
      else focus.copy(INFIELD);
    },
    setReducedMotion: (reduced) => {
      still = reduced;
    },
    dispose: () => {
      batches.dispose();
      texture.dispose();
      letters.dispose();
      library.dispose();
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
    sleeve: 0.4,
    trousers: 0.95,
    colors: {
      ...model.colors,
      shirt: new Color("#f2c230"),
      trim: new Color("#f6efdc"),
      trousers: new Color("#24262b"),
      cap: new Color(teams[1].primary),
    },
  };
};
