import { Line3, type Object3D, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { BOX_EDGE, PLATE_HEIGHT } from "../../model/field";
import type { Routine } from "../../model/routines";
import { BAT_LENGTH } from "../bat";
import { loadCharacterFactory } from "../index";
import { loadExport, mockPlayerTextures } from "../rigFixture.testHelpers";
import { createRoutineRig } from "./index";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

const joint = (actor: Object3D, name: string) => actor.getObjectByName(name)!;
const point = (actor: Object3D, name: string) => joint(actor, name).getWorldPosition(new Vector3());

it.each(["R", "L"] as const)(
  "plants a %s batter and keeps every hand attached through tap, step and gear work",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const sign = handedness === "R" ? 1 : -1;
    const lead = sign > 0 ? "left" : "right",
      rear = sign > 0 ? "right" : "left";
    try {
      for (const id of ["a0", "player-42"]) {
        const actor = factory.createCharacter({
          role: "batter",
          handedness,
          id,
          number: 7,
          name: "A",
          color: "#123456",
        });
        const group = actor.group;
        group.position.set(sign * 0.87, 0, -0.03);
        group.rotation.y = (-sign * Math.PI) / 2;
        const rig = createRoutineRig(group, handedness)!;
        function pose(kind: Routine["kind"], time: number) {
          actor.setAnimation("prepare", 0);
          rig({ kind, time });
          group.updateMatrixWorld(true);
        }
        const bat = joint(group, "baseballBat");
        const tip = () => bat.localToWorld(new Vector3(0, BAT_LENGTH, 0));
        const marker = (side: string) => point(group, side + "Finger3_1");
        const grip = (side: string) => {
          const v = bat.worldToLocal(marker(side));
          return Math.hypot(v.x, v.z);
        };
        actor.setAnimation("prepare", 0);
        const rest = tip();
        const toes = [lead, rear].map((side) => point(group, side + "Foot"));
        for (const kind of [
          "plate",
          "gloves",
          "helmet",
          "guard",
          "sleeve",
          "step-out",
          "stretch",
          "inspect",
        ] as const) {
          let prior = rest,
            low = Infinity;
          for (let i = 0; i <= 60; i++) {
            pose(kind, i / 60);
            const end = tip();
            const skull = joint(group, "head").localToWorld(new Vector3(0, 0.04, 0.03));
            const axis = new Line3(bat.getWorldPosition(new Vector3()), end);
            expect(
              axis.closestPointToPoint(skull, true, new Vector3()).distanceTo(skull),
              kind,
            ).toBeGreaterThan(0.16);
            expect(grip(rear), kind + " rear hand at " + i).toBeLessThan(0.095);
            if (!["gloves", "helmet", "guard", "sleeve"].includes(kind))
              expect(grip(lead), kind + " lead hand at " + i).toBeLessThan(0.095);
            expect(end.distanceTo(prior), kind + " at " + i).toBeLessThan(0.24);
            if (end.y < low) {
              low = end.y;
              if (kind === "plate" && low < PLATE_HEIGHT + 0.04)
                expect(Math.abs(end.x)).toBeLessThan(0.215);
            }
            prior = end;
          }
          if (kind === "plate") {
            expect(low).toBeGreaterThan(PLATE_HEIGHT + 0.008);
            expect(low).toBeLessThan(PLATE_HEIGHT + 0.024);
          }
          if (kind === "helmet" || kind === "guard") {
            pose(kind, 0.5);
            const target = joint(group, "head").localToWorld(
              kind === "helmet"
                ? new Vector3(sign * 0.05, 0.073, 0.177)
                : new Vector3(sign * 0.105, 0.008, 0.026),
            );
            expect(marker(lead).distanceTo(target), kind).toBeLessThan(0.089);
          }
          if (kind === "step-out") {
            pose(kind, 0.5);
            for (const side of [lead, rear])
              expect(sign * point(group, side + "Foot").x).toBeGreaterThan(BOX_EDGE);
            pose(kind, 0.16);
            expect(point(group, lead + "Foot").distanceTo(toes[0])).toBeLessThan(0.012);
          }
          expect(prior.distanceTo(rest), kind).toBeLessThan(0.004);
        }
      }
    } finally {
      factory.dispose();
    }
  },
);
