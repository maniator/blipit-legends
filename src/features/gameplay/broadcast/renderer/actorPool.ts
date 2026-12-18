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
    for (const player of frame.players) {
      const key = JSON.stringify([player.id, player.role]);
      // Occupancy keys remain distinct, but missing authoritative identities
      // share a neutral appearance independent of which bag they occupy.
      const appearanceId = player.anonymousRunner ? "broadcast:anonymous-runner" : player.id;
      const appearance = JSON.stringify([
        appearanceId,
        player.anonymousRunner,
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
          anonymous: player.anonymousRunner,
          name: player.name,
          role: player.role,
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
      entry.actor.setAnimation(
        player.motion,
        player.motion === "idle" ? idleProgress : player.motionProgress,
      );
    }
    for (const [key, entry] of this.actors) {
      if (!active.has(key)) {
        this.remove(entry);
        this.actors.delete(key);
      }
    }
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
