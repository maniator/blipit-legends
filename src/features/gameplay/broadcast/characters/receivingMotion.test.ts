import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { PITCH_CONTACT } from "../model/actionClock";
import { assignments } from "../model/coverage";
import { sampleBroadcastPlay } from "../model/movement";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "../model/play";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { BROADCAST_REALISTIC_PACE_MS as pace } from "../pacingConstants";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["R", "L"] as const)(
  "presents the pocket through the last stride, take and cradle (%s)",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      for (const [key, outcome, role] of [
        [68, { kind: "flyout", contact: "pop" }, "air"],
        [208, { kind: "flyout", contact: "fly" }, "air"],
        [140, { kind: "flyout", contact: "fly" }, "air"],
        [51, { kind: "flyout", contact: "deep" }, "jump"],
        [193, { kind: "groundout", contact: "ground", forceBase: 1 }, "stretch"],
        [104, { kind: "double-play", contact: "ground", forceBase: 2 }, "pivot"],
        [71, { kind: "double", contact: "deep" }, "cutoff"],
        [190, { kind: "strikeout", pitchType: "curveball", swung: true }, "catcher"],
      ] as const) {
        const play = event(game, { ...game, pitchKey: key }, outcome);
        play.before.teams =
          key === 193 || key === 51 ? ["LAK", "RIV"] : ["ct_fixture_away_00", "ct_fixture_home_00"];
        const [primary, receiver] = assignments(play);
        const a =
          role === "catcher"
            ? {
                player: play.before.players.find((p) => p.role === "catcher")!,
                catchAt: PITCH_CONTACT,
              }
            : role === "air" || role === "jump"
              ? primary
              : receiver;
        const { player, catchAt } = a;
        player.handedness = handedness;
        const actor = factory.createCharacter({ ...player, color: "#872442" });
        const g = actor.group;
        const glove = g.getObjectByName("fieldingGlove")!;
        const side = handedness === "R" ? "left" : "right";
        const joint = (name: string) =>
          g.getObjectByName(side + name)!.getWorldPosition(new Vector3());
        const take = broadcastElapsedAtProgress(pace, play, catchAt);
        const sample = (dt: number) => {
          const p = dt === 0 ? catchAt : broadcastProgressAtElapsed(pace, play, take + dt);
          const frame = sampleBroadcastPlay(play, p);
          const f = frame.players.find((x) => x.id === player.id)!;
          g.position.fromArray(f.position);
          g.rotation.y = f.heading;
          actor.setAnimation(f.motion, f.motionProgress, f.hands, f.strideWeight, f.defense);
          const socket = glove.localToWorld(new Vector3(0, 0.105, 0.083));
          const normal = new Vector3(0, 0, 1).transformDirection(glove.matrixWorld);
          return { socket, normal, ball: new Vector3(...frame.ball), f };
        };
        const label = role + " #" + key + " " + handedness;
        const arrival = sample(0);
        expect(arrival.f.hands?.holding, label).toBe("glove");
        expect(arrival.socket.distanceTo(arrival.ball), label).toBeLessThan(0.008);
        const forearm = joint("Hand").sub(joint("Forearm"));
        const tips = new Vector3(0, 1, 0).transformDirection(glove.matrixWorld);
        expect(forearm.angleTo(tips), label).toBeLessThan(1.5);
        if (role === "air" || role === "jump") {
          const head = g.getObjectByName("head")!.getWorldPosition(new Vector3());
          expect(arrival.socket.y, label).toBeGreaterThan(head.y - 0.025);
          expect(Math.abs(g.worldToLocal(arrival.socket.clone()).x), label).toBeGreaterThan(0.24);
        }
        const feed = sample(-12).ball.sub(arrival.ball);
        expect(arrival.normal.angleTo(feed), label).toBeLessThan(0.82);
        // A pose can hit its endpoint yet turn the mitt inside out for
        // one frame when the advancing stride hands off to the catch.
        const start = role === "cutoff" ? -1600 : role === "catcher" ? -160 : -860;
        let previous = sample(start);
        for (let dt = start + 20; dt <= 140; dt += 20) {
          const current = sample(dt);
          expect(previous.normal.angleTo(current.normal), label + " at " + dt).toBeLessThan(0.97);
          expect(previous.socket.distanceTo(current.socket), label + " at " + dt).toBeLessThan(
            0.32,
          );
          previous = current;
        }
        expect(sample(0).normal.distanceTo(arrival.normal), label).toBeLessThan(1e-6);
        actor.dispose();
      }
    } finally {
      factory.dispose();
    }
  },
);
