import type { loadCharacterFactory } from "@feat/gameplay/broadcast/characters";
import type { BroadcastFrame } from "@feat/gameplay/broadcast/model";
import type { Scene } from "three";

type Factory = Awaited<ReturnType<typeof loadCharacterFactory>>;
type Actor = ReturnType<Factory["createCharacter"]>;

interface Entry {
  actor: Actor;
  appearance: string;
}

/** Actors are retained across frames but never beyond the current active lineup. */
export class ActorPool {
  private actors = new Map<string, Entry>();

  constructor(
    private scene: Scene,
    private factory: Factory,
  ) {}

  update(frame: BroadcastFrame, idleProgress: number) {
    const active = new Set<string>();
    let ball = frame.ball;
    for (const player of frame.players) {
      // The player in the on-deck circle carries their batting equipment
      // into the box without being counted as a second active hitter.
      const role = player.role === "on-deck" ? "batter" : player.role;
      const key = JSON.stringify([player.team, player.id, role]);
      // Occupancy keys remain distinct, but missing authoritative identities
      // share a neutral appearance independent of which bag they occupy.
      const appearanceId = player.anonymousRunner ? "broadcast:anonymous-runner" : player.id;
      const appearance = JSON.stringify([
        appearanceId,
        player.anonymousRunner,
        player.team,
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
          home: player.team === 1,
          anonymous: player.anonymousRunner,
          name: player.name,
          role,
          color: player.color,
          number: player.number,
          handedness: player.handedness,
        });
        this.scene.add(actor.group);
        entry = { actor, appearance };
        this.actors.set(key, entry);
      }
      entry.actor.group.position.fromArray(player.position);
      entry.actor.group.rotation.y = player.heading;
      if (
        frame.phase === "reset" &&
        !frame.transition &&
        !player.hands &&
        (player.motion === "prepare" || player.motion === "receive" || player.motion === "idle")
      ) {
        // Keep the battery moving during a long call, using the same
        // frozen clock as the audience on pause or reduced motion.
        const offset =
          player.role === "pitcher"
            ? 0
            : player.role === "batter"
              ? 0.19
              : player.role === "catcher"
                ? 0.47
                : (player.number % 11) / 11;
        const phase = (idleProgress + offset) % 1;
        if (player.defense) entry.actor.setAnimation("idle", phase, undefined, 1, player.defense);
        else entry.actor.setAnimation("idle", phase);
        continue;
      }
      const progress = player.motion === "idle" ? idleProgress : player.motionProgress;
      if (player.defense) {
        entry.actor.setAnimation(
          player.motion,
          progress,
          player.hands,
          player.strideWeight,
          player.defense,
        );
      } else if (player.strideWeight !== undefined) {
        entry.actor.setAnimation(player.motion, progress, player.hands, player.strideWeight);
      } else if (player.hands) entry.actor.setAnimation(player.motion, progress, player.hands);
      else entry.actor.setAnimation(player.motion, progress);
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
