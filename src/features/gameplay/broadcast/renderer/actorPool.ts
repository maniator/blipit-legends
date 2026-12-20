import type { loadCharacterFactory } from "@feat/gameplay/broadcast/characters";
import { createRoutineRig } from "@feat/gameplay/broadcast/characters/routines";
import type { RoutineFrame } from "@feat/gameplay/broadcast/model/routines";
import type { Scene } from "three";

import { fnv1a } from "@storage/hash";

type Factory = Awaited<ReturnType<typeof loadCharacterFactory>>;
type Actor = ReturnType<Factory["createCharacter"]>;

interface Entry {
  actor: Actor;
  appearance: string;
  routine: ReturnType<typeof createRoutineRig>;
  tempo: number;
  offset: number;
}

/** Actors are retained across frames but never beyond the current active lineup. */
export class ActorPool {
  private actors = new Map<string, Entry>();

  constructor(
    private scene: Scene,
    private factory: Factory,
  ) {}

  update(frame: RoutineFrame, idleProgress: number) {
    const active = new Set<string>();
    let ball = frame.ball;
    for (const player of frame.players) {
      // The player in the on-deck circle carries their batting equipment
      // into the box without being counted as a second active hitter.
      const role = player.role === "on-deck" || player.slot === "in-hole" ? "batter" : player.role;
      // The official is listed with the defense, but never changes uniforms.
      const team = role === "umpire" ? undefined : player.team;
      const key = JSON.stringify([team, player.id, role]);
      // Occupancy keys remain distinct, but missing authoritative identities
      // share a neutral appearance independent of which bag they occupy.
      const appearanceId = player.anonymousRunner ? "broadcast:anonymous-runner" : player.id;
      const appearance = JSON.stringify([
        appearanceId,
        player.anonymousRunner,
        team,
        player.name,
        player.number,
        player.color,
        player.handedness,
      ]);
      active.add(key);
      let entry = this.actors.get(key);
      if (!entry || entry.appearance !== appearance) {
        if (entry) this.remove(entry);
        const actor = this.factory.createCharacter({
          id: appearanceId,
          home: team === 1,
          anonymous: player.anonymousRunner,
          name: player.name,
          role,
          color: player.color,
          number: player.number,
          handedness: player.handedness,
        });
        this.scene.add(actor.group);
        const variation = parseInt(fnv1a(player.id), 16);
        entry = {
          actor,
          appearance,
          routine: createRoutineRig(actor.group, player.handedness),
          tempo: 0.7 + (variation % 41) / 100,
          offset: ((variation >>> 6) % 257) / 257,
        };
        this.actors.set(key, entry);
      }
      entry.actor.group.position.fromArray(player.position);
      entry.actor.group.rotation.y = player.heading;
      const resting =
        frame.phase === "reset" &&
        !frame.transition &&
        // Resting targets keep the set and receiving pocket in place.
        // They must not freeze a free actor's breathing or head movement.
        !player.hands?.holding &&
        (player.motion === "prepare" || player.motion === "receive" || player.motion === "idle");
      // Slow independent breath and wrist rhythms underneath the role-specific work.
      const phase = idleProgress * entry.tempo + entry.offset;
      const motion = resting ? "idle" : player.motion;
      const progress = resting
        ? (phase + 0.047 * Math.sin(phase * 2.83)) % 1
        : motion === "idle"
          ? idleProgress % 1
          : player.motionProgress;
      if (player.defense) {
        entry.actor.setAnimation(
          motion,
          progress,
          player.hands,
          player.strideWeight,
          player.defense,
        );
      } else if (player.strideWeight !== undefined) {
        entry.actor.setAnimation(motion, progress, player.hands, player.strideWeight);
      } else if (player.hands) entry.actor.setAnimation(motion, progress, player.hands);
      else entry.actor.setAnimation(motion, progress);
      ball =
        entry.routine?.(player.routine, player.role === "on-deck" && player.motion !== "walk") ??
        ball;
      if (player.hands?.holding) ball = entry.actor.ballPosition?.() ?? ball;
    }
    for (const [key, entry] of this.actors) {
      if (!active.has(key)) {
        this.remove(entry);
        this.actors.delete(key);
      }
    }
    return ball;
  }

  private remove(entry: Entry) {
    entry.actor.group.removeFromParent();
    entry.actor.dispose();
  }

  dispose() {
    for (const entry of this.actors.values()) this.remove(entry);
    this.actors.clear();
  }
}
