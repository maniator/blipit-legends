import type { Vec3 } from "@feat/broadcast/field/geometry";

type Pose = { position: Vec3; forward: Vec3 };

/** Somewhere to play a field sound into, and how long the sound takes to get to the listener. */
export interface Place {
  node: AudioNode;
  seconds: number;
}

/** Where sounds come from: around the camera in 3D, straight ahead in Classic. */
export interface Stage {
  setListener(pose: Pose | null): void;
  /** Whether the listener sits in the park, rather than hearing what field microphones pick up. */
  setSeated(seated: boolean): void;
  place(at: Vec3 | null): Place;
  /** The same for somebody shouting, whom a broadcast never hears as close as its cameras see him. */
  placeVoice(at: Vec3): Place;
  /** −1 left … 1 right for a direction from home plate, as the camera sees it. */
  panToward(x: number): number;
}

/**
 * Field microphones carry the action to the viewer, so level falls gently with distance: a
 * center-field camera 125 m away still hears the bat, only a little smaller.
 */
const MICROPHONES = { model: "inverse", reference: 30, rolloff: 0.35 } as const;
/**
 * Ears in the stands. Level falls faster, though not as fast as in the open, or a phone would lose
 * the mitt from the bleachers. The front row behind home plate gets it louder than TV does.
 */
const EARS = { model: "exponential", reference: 15, rolloff: 0.65, boost: 1.5 } as const;
/**
 * Nobody on the field wears a microphone, so on TV and radio a shout is picked up from behind home
 * plate wherever the camera is: small, dull and a little late off the stands.
 */
const BACKSTOP: Vec3 = [0, 3, 18];
const PICKED_UP = { reference: 15, fall: 0.65, level: 0.42, hz: 6500 } as const;
/** Metres a second, on a warm day. */
const SOUND_SPEED = 345;
/** Air takes the edge off: the highest pitch left at the reference distance, and how fast it falls. */
const AIR = { hz: 16000, fall: 0.6 };
/** A sound comes back once off the stands across the way, and is easier to notice from far off. */
const SLAP = { seconds: 0.17, hz: 1800, level: 0.3, from: 40, full: 120 };
/** Camera movement below this is inaudible and not worth updating. */
const STILL = 0.05;

export const createStage = (ctx: BaseAudioContext, output: AudioNode): Stage => {
  let pose: Pose | null = null;
  let seated = false;

  const moved = (next: Pose): boolean =>
    !pose ||
    next.position.some((v, i) => Math.abs(v - pose!.position[i]) > STILL) ||
    next.forward.some((v, i) => Math.abs(v - pose!.forward[i]) > STILL / 5);

  const apply = ({ position, forward }: Pose): void => {
    const { listener } = ctx;
    if (listener.positionX) {
      listener.positionX.value = position[0];
      listener.positionY.value = position[1];
      listener.positionZ.value = position[2];
      listener.forwardX.value = forward[0];
      listener.forwardY.value = forward[1];
      listener.forwardZ.value = forward[2];
      return;
    }
    // Firefox still exposes only the older methods.
    listener.setPosition(...position);
    listener.setOrientation(...forward, 0, 1, 0);
  };

  const pannerAt = (at: Vec3, { model, reference, rolloff }: typeof MICROPHONES | typeof EARS) => {
    const panner = ctx.createPanner();
    panner.panningModel = "equalpower";
    panner.distanceModel = model;
    panner.refDistance = reference;
    panner.rolloffFactor = rolloff;
    panner.positionX.value = at[0];
    panner.positionY.value = at[1];
    panner.positionZ.value = at[2];
    return panner;
  };

  const muffle = (hz: number): BiquadFilterNode => {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = hz;
    return filter;
  };

  const across = (at: Vec3, { position }: Pose): Place => {
    const metres = metresFrom(position, at);
    const air = muffle(AIR.hz * Math.min(1, EARS.reference / metres) ** AIR.fall);
    const level = ctx.createGain();
    level.gain.value = EARS.boost;
    air.connect(level).connect(pannerAt(at, EARS)).connect(output);
    echo(air, metres, level);
    return { node: air, seconds: metres / SOUND_SPEED };
  };

  /** Comes back off the stands; louder and easier to notice from far away. */
  const echo = (from: AudioNode, metres: number, to: AudioNode): void => {
    const far = Math.min(1, (metres - SLAP.from) / (SLAP.full - SLAP.from));
    if (far <= 0) return;
    const late = ctx.createDelay(0.5);
    late.delayTime.value = SLAP.seconds;
    const back = ctx.createGain();
    back.gain.value = SLAP.level * far;
    from.connect(late).connect(muffle(SLAP.hz)).connect(back).connect(to);
  };

  const metresFrom = (from: Vec3, at: Vec3): number => Math.hypot(...at.map((v, i) => v - from[i]));

  const fromTheBackstop = (at: Vec3): Place => {
    const metres = metresFrom(BACKSTOP, at);
    const near = Math.min(1, PICKED_UP.reference / metres);
    const air = muffle(PICKED_UP.hz * near ** AIR.fall);
    const level = ctx.createGain();
    level.gain.value = PICKED_UP.level * near ** PICKED_UP.fall;
    air.connect(level).connect(output);
    echo(air, metres, level);
    return { node: air, seconds: 0 };
  };

  return {
    setListener: (next) => {
      if (next && moved(next)) apply(next);
      if (!next || moved(next)) pose = next;
    },
    setSeated: (next) => {
      seated = next;
    },
    place: (at) => {
      if (!pose || !at) return { node: output, seconds: 0 };
      if (seated) return across(at, pose);
      const panner = pannerAt(at, MICROPHONES);
      panner.connect(output);
      return { node: panner, seconds: 0 };
    },
    placeVoice: (at) => (seated && pose ? across(at, pose) : fromTheBackstop(at)),
    // Facing −z (from the plate) first base is on the right; from center field it is on the left.
    panToward: (x) => (pose ? Math.max(-1, Math.min(1, -x * pose.forward[2])) : 0),
  };
};
