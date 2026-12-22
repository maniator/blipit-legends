import { describe, expect, it } from "vitest";

import { awaitPitch, followBall, gazeAt, lensFor } from "./gaze";
import { eyeAt, FAVORITE_SEATS, seatFor } from "./seats";

const half = (degrees: number) => (degrees * Math.PI) / 360;

describe("waiting for a pitch on an upright phone", () => {
  /** The stage in the page of a 390 by 844 phone, and the same phone in full screen. */
  it.each([390 / 490, 390 / 844])("shows the batter big, with the pitcher (shape %f)", (aspect) => {
    for (const { label, seat } of FAVORITE_SEATS) {
      const eye = eyeAt(seatFor(seat));
      const { gaze, fov } = awaitPitch(eye, aspect);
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
        const { gaze, fov } = followBall(eye, [...ball], { fov: usual, aspect });
        const ground = gazeAt(eye, [ball[0], 0, ball[2]]);
        // The ground under the ball is above the bottom fifth of the picture.
        expect(ground.pitch, label).toBeGreaterThan(gaze.pitch - half(fov) * 0.6);
        const across = Math.atan(Math.tan(half(fov)) * aspect);
        const away = gaze.yaw - gazeAt(eye, [...ball]).yaw;
        expect(Math.abs(Math.atan2(Math.sin(away), Math.cos(away))), label).toBeLessThan(across);
      }
    }
  });

  it("widens for a high fly instead of losing it", () => {
    const eye = eyeAt(seatFor(FAVORITE_SEATS[1]!.seat));
    const lens = { fov: 25, aspect: 16 / 9 };
    const high = followBall(eye, [10, 22, -60], lens);
    expect(high.fov).toBeGreaterThan(followBall(eye, [10, 1, -60], lens).fov);
    expect(gazeAt(eye, [10, 22, -60]).pitch).toBeLessThan(high.gaze.pitch + half(high.fov));
  });
});
