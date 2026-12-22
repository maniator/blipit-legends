import { Box3, type Mesh, PerspectiveCamera, Vector3 } from "three";
import { afterAll, describe, expect, it } from "vitest";

import { designFor } from "../ballpark/design";
import { MeshBuilder } from "../ballpark/meshBuilder";
import { createScoreboard } from "../ballpark/scoreboard";
import type { TeamLook } from "../types";
import { SeatCamera } from "./SeatCamera";
import { FAVORITE_SEATS, SCREEN, seatFor } from "./seats";

const LOOKS = ["AWY", "HOM"].map((abbreviation, i) => ({
  primary: "#113355",
  secondary: "#ffffff",
  home: i === 1,
  abbreviation,
})) as [TeamLook, TeamLook];

const board = createScoreboard({
  design: designFor("seats", LOOKS[1]),
  teams: LOOKS,
  builders: { painted: new MeshBuilder(), metal: new MeshBuilder() },
  brightness: 1,
  small: true,
});
/** The picture and the line score under it. */
const faces = board.group.children.slice(0, 2).map((face) => (face as Mesh).geometry);
const corners = faces.flatMap((face) => {
  const at = face.getAttribute("position");
  return Array.from({ length: at.count }, (_, i) => new Vector3().fromBufferAttribute(at, i));
});
afterAll(() => board.dispose());

describe("the big screen from a seat", () => {
  it("is where the ballpark built it", () => {
    const box = new Box3().setFromPoints(corners);
    const middle = box.getCenter(new Vector3()).toArray();
    middle.forEach((v, axis) => expect(v).toBeCloseTo(SCREEN.centre[axis]!, 0));
    expect(box.max.y - box.min.y).toBeCloseTo(SCREEN.height, 0);
    expect(Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z)).toBeCloseTo(SCREEN.width, 0);
  });

  it.each([412 / 915, 3 / 4, 16 / 9, 915 / 412])("fits in the picture at shape %f", (aspect) => {
    for (const { label, seat } of FAVORITE_SEATS) {
      const camera = new PerspectiveCamera(30, aspect, 0.3, 900);
      const view = new SeatCamera(camera, document.createElement("canvas"), () => {}, true);
      view.sit(seatFor(seat));
      view.look("screen");
      for (let i = 0; i < 240; i++) view.update(null, 1 / 30);
      camera.updateMatrixWorld();
      for (const corner of corners) {
        const { x, y } = corner.clone().project(camera);
        expect(Math.max(Math.abs(x), Math.abs(y)), label).toBeLessThan(1);
      }
    }
  });
});
