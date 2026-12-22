import type { Vec3 } from "@feat/broadcast/field/geometry";
import { describe, expect, it } from "vitest";

import type { Gaze } from "./gaze";
import {
  aboveCover,
  awaitPitch,
  catchUp,
  drift,
  ease,
  followBall,
  gazeAt,
  lensFor,
  zoomed,
} from "./gaze";
import { eyeAt, FAVORITE_SEATS, seatFor } from "./seats";

const half = (degrees: number) => (degrees * Math.PI) / 360;

describe("waiting for a pitch on an upright phone", () => {
  /** In the page with and without the browser's bars, and in full screen. */
  it.each([390 / 400, 390 / 490, 390 / 844])(
    "shows the batter big, with the pitcher (shape %f)",
    (aspect) => {
      for (const { label, seat } of FAVORITE_SEATS) {
        const eye = eyeAt(seatFor(seat));
        const { gaze, fov } = awaitPitch(eye, { aspect, zoom: 1 });
        const metres = Math.hypot(...eye);
        const share = Math.atan(1.85 / metres) / (2 * half(fov));
        expect(share, label).toBeGreaterThan(0.03);
        const across = Math.atan(Math.tan(half(fov)) * aspect);
        for (const spot of [
          [0, 1, 0],
          [0, 1, -18.4],
        ] as const) {
          const at = gazeAt(eye, [...spot]);
          const away = Math.atan2(Math.sin(at.yaw - gaze.yaw), Math.cos(at.yaw - gaze.yaw));
          expect(Math.abs(away), label).toBeLessThan(across);
          expect(Math.abs(at.pitch - gaze.pitch), label).toBeLessThan(half(fov) * 0.8);
        }
      }
    },
  );
});

describe("a viewer who zoomed in", () => {
  const SHAPES = [16 / 9, 390 / 400, 390 / 844];
  const cases = SHAPES.flatMap((aspect) => [1, 2, 4].map((zoom) => ({ aspect, zoom })));
  /** How far from the middle a spot is, 1 being the edge of the picture. */
  const place = (
    eye: Vec3,
    spot: Vec3,
    { gaze, fov, aspect, zoom }: { gaze: Gaze; fov: number; aspect: number; zoom: number },
  ) => {
    const up = half(zoomed(fov, zoom));
    const at = gazeAt(eye, spot);
    const turn = Math.atan2(Math.sin(at.yaw - gaze.yaw), Math.cos(at.yaw - gaze.yaw));
    return { x: turn / Math.atan(Math.tan(up) * aspect), y: (at.pitch - gaze.pitch) / up };
  };

  it.each(cases)("keeps the batter in the picture ($aspect, zoom $zoom)", ({ aspect, zoom }) => {
    for (const { label, seat } of FAVORITE_SEATS) {
      const eye = eyeAt(seatFor(seat));
      const { gaze, fov } = awaitPitch(eye, { aspect, zoom });
      const open = place(eye, [0, 1, 0], { gaze, fov, aspect, zoom });
      expect(Math.max(Math.abs(open.x), Math.abs(open.y)), label).toBeLessThan(0.85);
      // With the seat map over the lower 56%, the batter is above it.
      const lifted = aboveCover(gaze, { fov, aspect, zoom });
      const above = place(eye, [0, 1, 0], { gaze: lifted, fov, aspect, zoom });
      if (zoom === 1) expect(above.y, label).toBeGreaterThan(0.12);
      expect(above.y, label).toBeLessThan(1);
    }
  });

  it.each(cases)("keeps a fly ball in the picture ($aspect, zoom $zoom)", ({ aspect, zoom }) => {
    for (const { label, seat } of FAVORITE_SEATS) {
      const eye = eyeAt(seatFor(seat));
      for (const ball of [
        [30, 8, -70],
        [-30, 25, -70],
        [5, 1, -115],
      ] as Vec3[]) {
        const lens = { fov: lensFor(eye, aspect, 1), aspect, zoom };
        const { x, y } = place(eye, ball, { ...lens, ...followBall(eye, ball, lens) });
        expect(Math.abs(x), label).toBeLessThan(1);
        expect(Math.abs(y), label).toBeLessThan(1);
      }
    }
  });
});

describe("following a ball from a seat", () => {
  /** A high fly to left, a ball down the right-field line, and one off the wall. */
  const BALLS = [
    [-30, 25, -70],
    [45, 12, -50],
    [5, 1, -115],
  ] as const;

  it.each([16 / 9, 412 / 915])("keeps the field in the picture at shape %f", (aspect) => {
    for (const { label, seat } of FAVORITE_SEATS) {
      const eye = eyeAt(seatFor(seat));
      const usual = lensFor(eye, aspect, 1);
      for (const ball of BALLS) {
        const { gaze, fov } = followBall(eye, [...ball], { fov: usual, aspect, zoom: 1 });
        const ground = gazeAt(eye, [ball[0], 0, ball[2]]);
        // The ground under the ball is above the bottom fifth of the picture.
        expect(ground.pitch, label).toBeGreaterThan(gaze.pitch - half(fov) * 0.6);
        const across = Math.atan(Math.tan(half(fov)) * aspect);
        const away = gaze.yaw - gazeAt(eye, [...ball]).yaw;
        expect(Math.abs(Math.atan2(Math.sin(away), Math.cos(away))), label).toBeLessThan(across);
      }
    }
  });

  it("never lets a high fly out of the picture on the way", () => {
    for (const aspect of [390 / 400, 16 / 9])
      for (const { label, seat } of FAVORITE_SEATS) {
        const eye = eyeAt(seatFor(seat));
        const start = awaitPitch(eye, { aspect, zoom: 1 });
        const usual = { fov: lensFor(eye, aspect, 1), aspect, zoom: 1 };
        let { gaze, fov } = start;
        for (let t = 0.1, dt = 1 / 30; t < 4; t += dt) {
          const ball: Vec3 = [-12 * t, 1 + 24 * t - 4.9 * t * t, -26 * t];
          const wanted = followBall(eye, ball, usual);
          fov = ease(fov, wanted.fov, dt);
          gaze = catchUp(eye, drift(gaze, wanted.gaze, dt), ball, { fov, aspect, zoom: 1, dt });
          const at = gazeAt(eye, ball);
          const turn = Math.atan2(Math.sin(at.yaw - gaze.yaw), Math.cos(at.yaw - gaze.yaw));
          expect(Math.abs(turn), label).toBeLessThan(Math.atan(Math.tan(half(fov)) * aspect));
          expect(Math.abs(at.pitch - gaze.pitch), label).toBeLessThan(half(fov));
        }
      }
  });

  it("widens for a high fly instead of losing it", () => {
    const eye = eyeAt(seatFor(FAVORITE_SEATS[1]!.seat));
    const lens = { fov: 25, aspect: 16 / 9, zoom: 1 };
    const high = followBall(eye, [10, 22, -60], lens);
    expect(high.fov).toBeGreaterThan(followBall(eye, [10, 1, -60], lens).fov);
    expect(gazeAt(eye, [10, 22, -60]).pitch).toBeLessThan(high.gaze.pitch + half(high.fov));
  });
});
