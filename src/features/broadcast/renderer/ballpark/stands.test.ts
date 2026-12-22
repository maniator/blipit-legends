import { bullpenSpot, FENCE_HEIGHT, fenceDistance } from "@feat/broadcast/field/geometry";
import { describe, expect, it } from "vitest";

import {
  BACKSTOP_RADIUS,
  distanceToWall,
  fenceAt,
  HOME_PLATE_U,
  WALL_LENGTH,
  wallAt,
  wallHeightAt,
} from "./layout";
import { buildSeats, SEAT_WIDTH, SECTIONS } from "./stands";

describe("ballpark layout", () => {
  it("runs the outfield wall exactly along the regulation fence", () => {
    for (const angle of [-0.78, -0.4, 0, 0.3, 0.7]) {
      const w = wallAt(fenceAt(angle));
      expect(Math.hypot(w.x, w.z)).toBeCloseTo(fenceDistance(angle), 1);
      expect(Math.atan2(w.x, -w.z)).toBeCloseTo(angle, 2);
      expect(wallHeightAt(fenceAt(angle))).toBe(FENCE_HEIGHT);
    }
  });

  it("is a closed, mirrored loop with outward normals", () => {
    for (let u = 0; u < WALL_LENGTH; u += 7) {
      const w = wallAt(u);
      expect(distanceToWall(w.x - w.nx * 0.5, w.z - w.nz * 0.5)).toBeGreaterThan(0);
      expect(distanceToWall(w.x + w.nx * 0.5, w.z + w.nz * 0.5)).toBeLessThan(0);
      expect(wallAt(WALL_LENGTH - u).x).toBeCloseTo(-w.x, 3);
    }
    expect(wallAt(HOME_PLATE_U).z).toBeCloseTo(BACKSTOP_RADIUS, 3);
  });

  it("measures distance from the wall", () => {
    expect(distanceToWall(0, 0)).toBeCloseTo(BACKSTOP_RADIUS, 0);
    expect(distanceToWall(...bullpenSpot(1))).toBeLessThan(0);
  });
});

describe("seating", () => {
  const seats = buildSeats();

  it("holds a major-league sized crowd entirely outside the field", () => {
    expect(seats.length).toBeGreaterThan(14000);
    for (let i = 0; i < seats.length; i += 37) {
      expect(distanceToWall(seats[i]!.x, seats[i]!.z)).toBeLessThan(0);
    }
  });

  it("never overlaps two seats in a row", () => {
    for (let i = 1; i < seats.length; i++) {
      const a = seats[i - 1]!;
      const b = seats[i]!;
      if (a.section !== b.section || a.row !== b.row) continue;
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(SEAT_WIDTH * 0.95);
    }
  });

  it("faces every seat toward the field", () => {
    for (const s of seats.filter((_, i) => i % 53 === 0)) {
      const ahead = distanceToWall(s.x + Math.sin(s.yaw), s.z + Math.cos(s.yaw));
      expect(ahead).toBeGreaterThan(distanceToWall(s.x, s.z));
    }
  });

  it("bounds each section's seats for culling", () => {
    for (const s of seats) {
      const { centre, radius } = SECTIONS[s.section]!;
      const gap = Math.hypot(s.x - centre[0], s.y + 0.8 - centre[1], s.z - centre[2]);
      expect(gap).toBeLessThan(radius);
    }
  });
});
