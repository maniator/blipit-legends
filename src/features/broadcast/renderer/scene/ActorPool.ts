import { groundHeight } from "@blipit/scene3d/field/ground";
import { REST_SKELETON, solvePose } from "@blipit/scene3d/motion";
import type { OwnBody } from "@blipit/scene3d/renderer/eyes/person";
import type {
  Character,
  CharacterLibrary,
  CharacterSpec,
  TeamLook,
} from "@blipit/scene3d/renderer/types";
import {
  bottomHand,
  sampleActor,
  sampleBall,
  sampleRoot,
  toWorld,
} from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import { isPenCatcher } from "@feat/broadcast/timeline/bullpen";
import { faceFor } from "@feat/broadcast/timeline/moods";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { Object3D, PerspectiveCamera } from "three";
import { Frustum, Matrix4, Sphere, Vector3 } from "three";

import { Laundry } from "./dirt";
import { personId } from "./rosters";
import { Shirts } from "./shirts";

interface Entry {
  character: Character;
  usedAt: number;
}

/** Enough for both sides, runners, umpires and a reliever, with headgear variants kept warm. */
const KEEP = 44;
/** The clock waits this early in a script until its whole cast is built. */
export const SETTING_UP = 0.25;
/** Metres, through the reference lens, within which a face is large enough to read. */
const FACES_WITHIN = 16;
/** Half-angle tangent of the 50° lens that detail distances are measured with. */
const REFERENCE_LENS = Math.tan((25 * Math.PI) / 180);

const keyOf = (track: ActorTrack): string => {
  const { head, glove, earFlap } = track.equipment;
  // The glove is built onto one hand. Without one, either hand is the same person.
  const gloved = glove !== "none" && track.throws;
  const player = track.playerId ?? track.role;
  return [track.team ?? "ump", player, head, glove, earFlap, gloved].join(":");
};

/** Metres a second over the ground, measured across a moment so that it changes smoothly. */
const PACE_SECONDS = 0.2;
export const paceOf = (track: ActorTrack, time: number): number => {
  const [from, to] = [-0.5, 0.5].map((k) => sampleRoot(track, time + k * PACE_SECONDS).at);
  return Math.hypot(to[0] - from[0], to[1] - from[1]) / PACE_SECONDS;
};

/** Turns actor tracks into posed characters, reusing one character per player and outfit. */
export class ActorPool {
  private readonly entries = new Map<string, Entry>();
  private readonly frustum = new Frustum();
  private readonly matrix = new Matrix4();
  private readonly sphere = new Sphere(new Vector3(), 2.2);
  /** Wherever a slide or a dive may have carried somebody from their spot on the path. */
  private readonly reach = new Sphere(new Vector3(), 7);
  private frameNumber = 0;
  /** Where everyone is at one moment, which two cameras may ask for in the same frame. */
  private readonly sampled = new Map<ActorTrack, ReturnType<typeof sampleActor>>();
  private sampledAt = NaN;
  private current: PlayScript | null = null;
  private earlier: PlayScript | null = null;
  /** Kept out of sight until the end: shaders go when the last person wearing them does. */
  private extras: Character[] = [];

  constructor(
    private readonly root: Object3D,
    private readonly library: CharacterLibrary,
    private readonly looks: readonly [TeamLook, TeamLook],
    private readonly laundry = new Laundry(),
    private readonly shirts = new Shirts(),
  ) {}

  private specFor(track: ActorTrack, script: PlayScript): CharacterSpec {
    const { team, playerId, equipment, throws } = track;
    const own = playerId ?? track.role;
    const id = team === null ? `ump:${own}` : personId(script.event.before, team, own);
    const staff = track.role.startsWith("coach_") || isPenCatcher(track.role);
    return {
      id,
      physique: track.physique,
      kind: team === null ? "umpire" : staff ? "coach" : "player",
      look: team === null ? null : this.looks[team],
      ...this.shirts.wornBy(track, script),
      head: equipment.head,
      earFlap: equipment.earFlap,
      glove: equipment.glove,
      throws,
      catcherGear: equipment.glove === "mitt",
    };
  }

  private entryFor(track: ActorTrack, script: PlayScript): Entry {
    const key = keyOf(track);
    let entry = this.entries.get(key);
    if (!entry) {
      // New people count as just used: otherwise the first to go would be whoever was built last.
      const character = this.library.create(this.specFor(track, script));
      entry = { character, usedAt: this.frameNumber };
      entry.character.object.name = `actor:${key}`;
      this.root.add(entry.character.object);
      this.entries.set(key, entry);
    }
    return entry;
  }

  /** Puts one of each kind of person in the scene while their materials are being prepared. */
  async rehearse(prepare: () => Promise<void>): Promise<void> {
    this.extras = (["cap", "helmet", "mask"] as const).map((head) =>
      this.library.create({
        id: `rehearsal:${head}`,
        passing: true,
        kind: head === "mask" ? "umpire" : "player",
        look: head === "mask" ? null : this.looks[head === "cap" ? 0 : 1],
        jerseyName: "",
        jerseyNumber: "0",
        head,
        glove: head === "cap" ? "field" : "none",
        throws: "R",
        catcherGear: false,
      }),
    );
    for (const extra of this.extras) {
      // A bat in hand is drawn differently from anything people wear.
      extra.setBat([0, 1, 0]);
      this.root.add(extra.object);
    }
    try {
      await prepare();
    } finally {
      for (const { object } of this.extras) this.root.remove(object);
    }
  }

  /** Takes out one person who can have their own face now, as long as nobody sees it happen. */
  private refresh(): void {
    for (const [key, { character }] of this.entries) {
      if (character.object.visible || !character.outdated?.()) continue;
      this.root.remove(character.object);
      character.dispose();
      this.entries.delete(key);
      return;
    }
  }

  /** Builds at most one missing character, so a new cast never stalls a frame. */
  prepare(script: PlayScript): boolean {
    this.refresh();
    // Whoever is never seen in this play needs no body, and no face that somebody else could have.
    const missing = script.actors.find(
      (track) => track.visible[1] > 0 && !this.entries.has(keyOf(track)),
    );
    if (missing) this.entryFor(missing, script).character.object.visible = false;
    return missing !== undefined;
  }

  /**
   * `own` is whoever the camera looks out of, whose head or whole body would be in the way.
   * `smaller` is how many times smaller than the viewer's this camera's picture is.
   */
  update(
    script: PlayScript,
    time: number,
    camera: PerspectiveCamera,
    { own = null, smaller = 1 }: { own?: OwnBody | null; smaller?: number } = {},
  ): void {
    this.frameNumber++;
    this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.matrix);
    let opens = false;
    if (script !== this.current) {
      // A replay of an old play has no use for how the newest one went.
      const follows = this.current && this.current.event.seq < script.event.seq;
      this.earlier = follows ? this.current : null;
      opens = this.earlier !== null;
      this.current = script;
      this.laundry.watch(script);
    }
    if (time !== this.sampledAt) this.sampled.clear();
    this.sampledAt = time;
    const surroundings = { ball: sampleBall(script, time), earlier: this.earlier };
    for (const track of script.actors) {
      if (time < track.visible[0] || time > track.visible[1]) continue;
      // As a play opens, people still being built join over the next frames instead of all in one.
      if (time < SETTING_UP && !this.entries.has(keyOf(track))) continue;
      const entry = this.entryFor(track, script);
      entry.usedAt = this.frameNumber;
      entry.character.setHeadless?.(track === own?.track);
      entry.character.setDirt?.(this.laundry.dirtOf(script, track, time));
      const distance = this.place(entry.character, track, { time, opens }, camera, smaller);
      if (distance < FACES_WITHIN && track !== own?.track)
        entry.character.setFace?.(faceFor(script, track, time, surroundings));
      if (own?.unseen && track === own.track) entry.character.object.visible = false;
    }
    for (const { character, usedAt } of this.entries.values())
      if (usedAt !== this.frameNumber) character.object.visible = false;
    if (this.entries.size > this.keep(script)) this.evict(script);
  }

  /** Returns how far away the person appears to be; infinitely far when out of the picture. */
  private place(
    character: Character,
    track: ActorTrack,
    { time, opens }: { time: number; opens: boolean },
    camera: PerspectiveCamera,
    smaller: number,
  ): number {
    const { object } = character;
    // Posing a body is the costly part, so nobody far outside the picture gets that far.
    const [near, far] = sampleRoot(track, time).at;
    this.reach.center.set(near, 1, far);
    object.visible = this.frustum.intersectsSphere(this.reach);
    if (!object.visible) return Infinity;
    const sample = this.sampled.get(track) ?? sampleActor(track, time);
    this.sampled.set(track, sample);
    const { root, scale, pose, hasBat, onBall, grip } = sample;
    const ground = groundHeight(...root.at);
    object.position.set(root.at[0], ground, root.at[1]);
    object.rotation.y = root.yaw;
    object.scale.setScalar(scale);
    // A slide carries the body metres from its root, in the direction the player faces.
    const [x, , z] = toWorld(root, scale, pose.pelvis);
    this.sphere.center.set(x, ground + 1, z);
    object.visible = this.frustum.intersectsSphere(this.sphere);
    if (!object.visible) return Infinity;
    // A long lens brings people close: what matters is how large they are in the picture.
    const zoom = Math.tan((camera.fov * Math.PI) / 360) / REFERENCE_LENS;
    const distance = camera.position.distanceTo(this.sphere.center) * zoom * smaller;
    character.setDistance(distance);
    character.applyPose(solvePose(pose, REST_SKELETON));
    const carry = { time, pace: hasBat ? paceOf(track, time) : 0, opens };
    character.setBat(hasBat ? pose.batDir : null, bottomHand(track), carry);
    character.setBall?.(track.throws === "R" ? "r" : "l", onBall, grip);
    return distance;
  }

  /** Whoever is in the bullpens comes on top of everybody else. */
  private keep(script: PlayScript): number {
    return KEEP + script.actors.filter(({ role }) => role.startsWith("pen_")).length;
  }

  /** Lets the longest unused go, but never anyone in this play: the clock waits for its cast. */
  private evict(script: PlayScript): void {
    const cast = new Set(script.actors.map(keyOf));
    const old = [...this.entries]
      .filter(([key]) => !cast.has(key))
      .sort((a, b) => a[1].usedAt - b[1].usedAt);
    for (const [key, entry] of old.slice(0, this.entries.size - this.keep(script))) {
      this.root.remove(entry.character.object);
      entry.character.dispose();
      this.entries.delete(key);
    }
  }

  dispose(): void {
    for (const extra of this.extras) extra.dispose();
    this.extras = [];
    for (const { character } of this.entries.values()) {
      this.root.remove(character.object);
      character.dispose();
    }
    this.entries.clear();
    this.sampled.clear();
  }
}
