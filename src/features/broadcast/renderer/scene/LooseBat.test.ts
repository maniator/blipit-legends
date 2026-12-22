import { createIdentity } from "@blipit/scene3d/renderer/characters/identity";
import { handPoint } from "@blipit/scene3d/timeline/sampling";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import { battingSide } from "@feat/broadcast/timeline/cast";
import type { Mesh, MeshStandardMaterial } from "three";
import { Scene } from "three";
import { expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { LooseBat } from "./LooseBat";
import { personId } from "./rosters";

it.each(["L", "R"] as const)(
  "a dropped bat falls from the hand that had the knob, batting %s",
  (side) => {
    const drops = playGame(42)
      .events.filter((e) => e.kind === "pitch" && battingSide(e.before, e.batterId) === side)
      .map((event) => buildPlayScript(event, { stage: null, pacing: "realistic" }))
      .filter((script) => {
        const until = script.actors.find((a) => a.role === "batter")?.equipment.batUntil;
        return until !== undefined && until < script.duration;
      })
      .slice(0, 4);
    expect(drops.length).toBeGreaterThan(1);
    for (const script of drops) {
      const batter = script.actors.find((a) => a.role === "batter")!;
      const dropped = batter.equipment.batUntil!;
      const scene = new Scene();
      const bat = new LooseBat(scene);
      bat.update(script, dropped);
      const { x, y, z } = scene.children[0].position;
      // The knob end is in the left hand of a right-handed hitter, whichever hand they throw with.
      const knob = side === "L" ? "r" : "l";
      const hand = (knob === "r") === (batter.throws === "R") ? "throwing" : "glove";
      const at = handPoint(batter, dropped, hand);
      expect(Math.hypot(x - at[0], y - at[1], z - at[2])).toBeLessThan(0.05);
      bat.dispose();
      expect(scene.children).toHaveLength(0);
    }
  },
);

it("a dropped bat keeps the color it had in the hitter's hands", () => {
  const scene = new Scene();
  const bat = new LooseBat(scene);
  const colors = new Set<number>();
  for (const event of playGame(42).events.filter((e) => e.kind === "pitch")) {
    const script = buildPlayScript(event, { stage: null, pacing: "realistic" });
    const batter = script.actors.find((a) => a.role === "batter")!;
    const dropped = batter.equipment.batUntil;
    if (dropped === undefined || dropped >= script.duration) continue;
    bat.update(script, dropped);
    const id = personId(event.before, batter.team!, batter.playerId!);
    const { material } = scene.children[0] as Mesh<never, MeshStandardMaterial>;
    expect(material.color.getHex()).toBe(createIdentity({ id, kind: "player" }).bat);
    colors.add(material.color.getHex());
  }
  expect(colors.size).toBeGreaterThan(2);
  bat.dispose();
});
