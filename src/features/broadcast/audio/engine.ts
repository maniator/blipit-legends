import { dugoutSpot, UMPIRE_SPOTS } from "@feat/broadcast/field/geometry";
import type { OrganPiece, UmpireCall } from "@feat/broadcast/timeline/types";

import { createAnnouncements } from "./announcements";
import type { ClipName, FetchClip } from "./clips";
import { CLIP_NAMES, createClipLibrary } from "./clips";
import { createCrowdPlayer } from "./crowd/crowdPlayer";
import { createDugout } from "./crowd/dugout";
import { createFieldPlayer } from "./effects/fieldPlayer";
import { createMixer } from "./mixer";
import { createOrganIdentity } from "./organ/identity";
import { createOrganist } from "./organ/organist";
import { createOrganPlayer } from "./organ/player";
import { createSounding } from "./sounding";
import { createStage } from "./stage";
import type { AudioChannel, StadiumAudio } from "./types";

/** Everything that needs a live audio clock. `StadiumAudio` adds unlocking and pausing. */
export interface Engine extends Omit<StadiumAudio, "unlock" | "setPaused" | "boothInput"> {
  readonly booth: AudioNode;
  setOpen(open: boolean, seconds: number): void;
  /** Fetches whatever has not arrived yet. */
  load(): Promise<void>;
}

export interface EngineOptions {
  ctx: BaseAudioContext;
  identity: string;
  fetcher: FetchClip;
  /** Offline rendering schedules the organ in one piece. */
  organChunkSeconds?: number;
}

const UMPIRE_TAKES: Record<UmpireCall, readonly ClipName[]> = {
  ball: ["ump_ball_1", "ump_ball_2", "ump_ball_3"],
  strike: ["ump_strike_1", "ump_strike_2", "ump_strike_3"],
  strikeout: ["ump_strikeout_1", "ump_strikeout_2"],
  foul: ["ump_foul_1", "ump_foul_2"],
  out: ["ump_out_1", "ump_out_2", "ump_out_3"],
  safe: ["ump_safe_1", "ump_safe_2", "ump_safe_3"],
  play_ball: ["ump_play_ball_1"],
};
const BRIGHT = new Set<OrganPiece>(["charge", "run", "homerun", "victory", "stretch"]);
/** Announcements are dropped rather than leaving the organ no room to play. */
const MIN_MUSIC_AFTER_PA = 5;
const PA_GAP = 0.35;
const SKIP_FADE = 0.12;

export const createEngine = (options: EngineOptions): Engine => {
  const { ctx, identity, fetcher, organChunkSeconds } = options;
  const house = createOrganIdentity(identity);
  const mixer = createMixer(ctx, house.hall);
  const clips = createClipLibrary(ctx, fetcher);
  const stage = createStage(ctx, mixer.inputs.effects);
  const volumes: Record<AudioChannel, number> = { booth: 1, crowd: 1, effects: 1, music: 1, pa: 1 };

  const effects = createSounding(ctx);
  const reactions = createSounding(ctx);
  /** Announcements and crowd participation that belong to the organ's current number. */
  const ceremony = createSounding(ctx);

  const field = createFieldPlayer(ctx, stage, effects);
  const crowd = createCrowdPlayer({
    ctx,
    clips,
    output: mixer.inputs.crowd,
    stage,
    sounding: reactions,
  });
  const dugout = createDugout(ctx, clips, mixer.inputs.effects, dugoutSpot(1));
  const announcements = createAnnouncements(ctx, clips, mixer.inputs.pa);
  const organist = createOrganist(identity, house);
  const organ = createOrganPlayer({
    ctx,
    identity: house,
    destination: mixer.organInput,
    chunkSeconds: organChunkSeconds,
  });
  const calls = new Map<UmpireCall, number>();

  const fadeOrgan = (seconds: number): void => {
    organ.fade(seconds);
    ceremony.flush(seconds);
  };

  return {
    booth: mixer.inputs.booth,
    setOpen: mixer.setMasterOpen,
    load: async () => {
      // The hum first, since silence is what people notice.
      await clips.load(["bed_low", "bed_high"]);
      crowd.refresh();
      await clips.load(CLIP_NAMES);
      dugout.refresh();
    },
    setVolume: (channel, volume) => {
      volumes[channel] = volume;
      mixer.setVolume(channel, volume);
      if (channel === "crowd") {
        crowd.setAudible(volume > 0);
        if (volume === 0) reactions.flush(SKIP_FADE);
      }
      if (channel === "effects") dugout.setAudible(volume > 0);
      if (channel === "music" && volume === 0) fadeOrgan(SKIP_FADE);
    },
    flush: () => {
      effects.flush(SKIP_FADE);
      reactions.flush(SKIP_FADE * 3);
      fadeOrgan(SKIP_FADE);
    },
    setListener: (pose) => {
      stage.setListener(pose);
      dugout.setPresent(pose !== null);
    },
    setExcitement: crowd.setExcitement,
    playSound: (sound, at, gain) => {
      if (volumes.effects > 0) field.play(sound, at, gain);
    },
    playUmpire: (call) => {
      const count = calls.get(call) ?? 0;
      calls.set(call, count + 1);
      const takes = UMPIRE_TAKES[call];
      const buffer = clips.get(takes[count % takes.length]);
      if (!buffer || volumes.effects === 0) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const [x, z] = UMPIRE_SPOTS.plate;
      effects.start(source, { gain: 0.6, destination: stage.place([x, 1.6, z]) });
    },
    playCrowd: (reaction, intensity, favors) => {
      if (volumes.crowd > 0) crowd.react(reaction, intensity, favors);
    },
    playOrgan: (piece, { maxDuration }) => {
      const start = ctx.currentTime + 0.03;
      fadeOrgan(SKIP_FADE);
      const spoken = volumes.pa > 0 ? announcements.lengthOf(piece) : 0;
      const announced = spoken > 0 && spoken + PA_GAP + MIN_MUSIC_AFTER_PA <= maxDuration;
      const wait = announced ? spoken + PA_GAP : 0;
      if (announced) announcements.announce(piece, start, ceremony);
      const choice = volumes.music > 0 ? organist.choose(piece, maxDuration - wait) : null;
      if (!choice) return announced ? spoken : 0;
      const { performance } = choice;
      const music = start + wait;
      organ.play(performance, music, BRIGHT.has(piece));
      if (volumes.crowd > 0) {
        performance.claps.forEach((at) => crowd.clap(music + at, ceremony));
        if (performance.shout)
          crowd.shout(performance.shout.kind, music + performance.shout.at, ceremony);
      }
      return wait + performance.duration;
    },
    fadeOrgan,
    dispose: () => {
      fadeOrgan(0);
      crowd.dispose();
      dugout.setAudible(false);
      organ.dispose();
      mixer.dispose();
    },
  };
};
