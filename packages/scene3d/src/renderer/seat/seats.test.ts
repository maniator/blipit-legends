import { describe, expect, it } from "vitest";

import { distanceToWall } from "../ballpark/layout";
import { SECTIONS } from "../ballpark/stands";
import { gazeAt, lensFor } from "./gaze";
import {
  DEFAULT_SEAT,
  eyeAt,
  FAVORITE_SEATS,
  outline,
  rowNumber,
  SCREEN,
  seatFor,
  sectionName,
  seesScreen,
  wallHidesScreen,
} from "./seats";

describe("seats", () => {
  it("finds a real seat, off the field, for every section, row and side", () => {
    for (const { id } of SECTIONS)
      for (const row of [0, 0.5, 1])
        for (const place of [0, 1]) {
          const seat = seatFor({ section: id, row, place });
          expect(seat.section).toBe(id);
          expect(distanceToWall(seat.x, seat.z)).toBeLessThan(0);
        }
  });

  it("falls back to a real seat when the park has changed since the choice was saved", () => {
    expect(seatFor({ section: 9999, row: 0, place: 0 }).section).toBe(DEFAULT_SEAT.section);
  });

  it("counts rows from the front, also behind a dugout", () => {
    for (const { id, rows } of SECTIONS) {
      expect(rowNumber({ section: id, row: 0, place: 0.5 })).toBe(1);
      expect(rowNumber({ section: id, row: 1, place: 0.5 })).toBe(rows.length);
    }
  });

  it("gives every section its own name and a shape on the map", () => {
    expect(new Set(SECTIONS.map(sectionName)).size).toBe(SECTIONS.length);
    for (const section of SECTIONS) expect(outline(section).length).toBeGreaterThan(3);
  });

  it("offers favorites that can all see the big screen", () => {
    for (const { seat } of FAVORITE_SEATS) expect(seesScreen(seatFor(seat))).toBe(true);
  });

  it("knows that a seat beside or behind the screen cannot see it", () => {
    const [x, y, z] = SCREEN.centre;
    const behind = { ...seatFor(DEFAULT_SEAT), y };
    const [fx, fz] = SCREEN.facing;
    expect(seesScreen({ ...behind, x: x - fx * 10, z: z - fz * 10 })).toBe(false);
    expect(seesScreen({ ...behind, x: x + fz * 10, z: z - fx * 10 })).toBe(false);
    expect(seesScreen({ ...behind, x: x + fx * 10, z: z + fz * 10 })).toBe(true);
  });

  it("warns where the wall in center field covers part of the screen", () => {
    const seats = SECTIONS.filter(({ tier }) => tier.name === "bleacher").map(({ id }) =>
      seatFor({ section: id, row: 0, place: 0.5 }),
    );
    expect(wallHidesScreen(seatFor(DEFAULT_SEAT))).toBe(false);
    const blocked = seats.filter((seat) => seesScreen(seat) && wallHidesScreen(seat));
    expect(blocked.length).toBeGreaterThan(0);
    // All of them look across center field from the right.
    for (const seat of blocked) expect(seat.x).toBeGreaterThan(0);
  });

  it.each([16 / 9, 412 / 915])("shows home plate and the mound at once at shape %f", (aspect) => {
    for (const { label, seat } of FAVORITE_SEATS) {
      const eye = eyeAt(seatFor(seat));
      const up = (lensFor(eye, aspect, 1) * Math.PI) / 360;
      const across = Math.atan(Math.tan(up) * aspect);
      const plate = gazeAt(eye, [0, 0, 0]);
      const mound = gazeAt(eye, [0, 0, -18.4]);
      const turn = Math.abs(
        Math.atan2(Math.sin(plate.yaw - mound.yaw), Math.cos(plate.yaw - mound.yaw)),
      );
      expect(turn, label).toBeLessThan(across * 2);
    }
  });
});
