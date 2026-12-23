import { UMPIRE_SPOTS } from "@blipit/scene3d/field/geometry";
import type { OrganPiece, UmpireCall } from "@blipit/scene3d/timeline/types";
import type { PlayerVoice } from "@feat/broadcast/timeline/fieldCalls";
import { voiceOf } from "@feat/broadcast/timeline/fieldCalls";

import { createAnnouncements } from "./announcements";
import type { ClipName, FetchClip } from "./clips";
import { CLIP_NAMES, createClipLibrary } from "./clips";
import { CLAP_LEAD, createCrowdPlayer } from "./crowd/crowdPlayer";
import { createDugout } from "./crowd/dugout";
import { createStadiumLife } from "./crowd/life";
import { createFieldPlayer } from "./effects/fieldPlayer";
import { createMixer } from "./mixer";
import { createOrganIdentity } from "./organ/identity";
import { createOrganist } from "./organ/organist";
import { createOrganPlayer } from "./organ/player";
import { REPERTOIRE } from "./organ/repertoire";
import { takesOf } from "./players";
import { createRest } from "./rest";
import type { Sounding } from "./sounding";
import { createGate, createSounding } from "./sounding";
import { createStage } from "./stage";
import type { AudioChannel, CrowdMusic, StadiumAudio } from "./types";
import { walkUpSong } from "./walkUps";

/** Everything that needs a live audio clock. `StadiumAudio` adds unlocking, pausing and listeners. */
export interface Engine extends Omit<
  StadiumAudio,
  "unlock" | "setPaused" | "boothInput" | "onMusic"
> {
  readonly booth: AudioNode;
  setOpen(open: boolean, seconds: number): void;
  /** Fetches whatever has not arrived yet. */
  load(): Promise<void>;
}

export interface EngineOptions {
  ctx: BaseAudioContext;
  identity: string;
  /** Varies the organ program between games at the same park. */
  game?: string;
  fetcher: FetchClip;
  /** Offline rendering schedules the organ and the stands in one piece. */
  chunkSeconds?: number;
  /** See `StadiumAudio.onMusic`. */
  onMusic?: (music: CrowdMusic | null) => void;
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
/** The broadcast's own music only opens a break that leaves the organist this much of it. */
const MIN_MUSIC_AFTER_BREAK = 7;
/** The organ comes in under the last chord ringing off. */
const BREAK_OVERLAP = 1.9;
const BREAK_LEVEL = 0.75;
const WALK_UP_LEVEL = 0.75;
/** Seconds between asking for a tune and its first note. */
const NOTICE = 0.03;
/** Clap clips begin before their beat, so a tune that may open with a clap needs more. */
const CLAP_NOTICE = CLAP_LEAD + 0.02;
const SKIP_FADE = 0.12;
/** Seconds between two people in a commercial, and for the organ to make way for it. */
const COMMERCIAL_GAP = 0.3;
const COMMERCIAL_FADE = 0.8;
const CUE_SECONDS = 0.05;
/** Seconds within which a repeat is the same moment reported twice, not a second event. */
const SAME_SOUND_GAP = 0.06;
const SAME_REACTION_GAP = 0.6;
const MAX_REACTIONS = 4;
const REACTION_HANDOVER = 0.5;
const VOICE_HANDOVER = 0.06;
const PLAYER_LEVEL = 0.6;
/** Seconds a call for the ball can still be answered. */
const CLAIM_LASTS = 3;

export const createEngine = (options: EngineOptions): Engine => {
  const { ctx, identity, game = "", fetcher, chunkSeconds, onMusic } = options;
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
  const murmurs = createSounding(ctx);
  const life = createStadiumLife({
    ctx,
    clips,
    output: mixer.inputs.crowd,
    seed: `${identity}|${game}`,
    sounding: murmurs,
    chunkSeconds,
  });
  const dugout = createDugout({ ctx, clips, stage, sounding: effects });
  const announcements = createAnnouncements(ctx, clips, mixer.inputs.pa);
  const organist = createOrganist(`${identity}|${game}`, house);
  const organ = createOrganPlayer({
    ctx,
    identity: house,
    destination: mixer.organInput,
    chunkSeconds,
  });
  /** The broadcast's own music, which nobody in the park hears. */
  const broadcast = createSounding(ctx);
  /** Tunes played so far, so the same one is never played twice alike. */
  let numbers = 0;
  let onAir = true;
  let loaded = false;
  let disposed = false;
  const calls = new Map<UmpireCall, number>();
  const shouted = createRest();
  /** When a fielder was last heard calling for a ball. */
  let claimedAt = -Infinity;
  const claimed = (): boolean => ctx.currentTime - claimedAt < CLAIM_LASTS;
  /** One umpire has one voice, so a new call replaces the last. */
  const umpire = createSounding(ctx);
  /** So does every player. */
  const players: Record<PlayerVoice, Sounding> = {
    outfield: createSounding(ctx),
    infield: createSounding(ctx),
    short: createSounding(ctx),
    catcher: createSounding(ctx),
  };
  const repeats = createGate(() => ctx.currentTime);

  /** When the tune the stands were told of ends by itself. */
  let tuneEnds = 0;

  const commercial = createSounding(ctx);
  /** Goes up with every number that ends, so a commercial that arrives late stays out. */
  let program = 0;
  const stopCommercial = (seconds: number): void => {
    program++;
    commercial.flush(seconds);
  };

  const fadeOrgan = (seconds: number): void => {
    stopCommercial(seconds);
    organ.fade(seconds);
    ceremony.flush(seconds);
    broadcast.flush(seconds);
    const cutShort = ctx.currentTime < tuneEnds;
    tuneEnds = 0;
    if (cutShort) onMusic?.(null);
  };

  /** What TV and radio open a break with, when it is long enough for the organist to follow. */
  const breakTheme = (piece: OrganPiece, seconds: number): AudioBuffer | null => {
    if (!onAir || piece !== "half_inning" || volumes.music === 0) return null;
    const theme = clips.get("tv_break");
    return theme && theme.duration + MIN_MUSIC_AFTER_BREAK <= seconds ? theme : null;
  };

  const playSong = (buffer: AudioBuffer, when: number): number => {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    ceremony.start(source, { gain: WALK_UP_LEVEL, destination: mixer.organInput, when });
    tuneEnds = when + buffer.duration;
    const startsIn = when - ctx.currentTime;
    onMusic?.({ startsIn, claps: [], seconds: buffer.duration, sung: false });
    return tuneEnds - ctx.currentTime;
  };

  const engine: Engine = {
    booth: mixer.inputs.booth,
    setOpen: mixer.setMasterOpen,
    load: async () => {
      // The hum first, since silence is what people notice.
      await clips.load(["bed_low", "bed_high"]);
      crowd.refresh();
      await clips.load(CLIP_NAMES);
      loaded = true;
      if (!disposed) life.setRunning(volumes.crowd > 0);
    },
    setVolume: (channel, volume) => {
      const before = volumes[channel];
      volumes[channel] = volume;
      mixer.setVolume(channel, volume);
      if (channel === "crowd") {
        crowd.setAudible(volume > 0);
        if (loaded) life.setRunning(volume > 0);
        if (volume === 0) reactions.flush(SKIP_FADE);
      }
      // The announcers read the commercials themselves.
      if (channel === "booth" && volume > 0) stopCommercial(SKIP_FADE);
      if (channel === "music" && volume === 0 && before > 0) fadeOrgan(SKIP_FADE);
    },
    flush: () => {
      effects.flush(SKIP_FADE);
      life.skip(SKIP_FADE * 3);
      umpire.flush(SKIP_FADE);
      claimedAt = -Infinity;
      Object.values(players).forEach((player) => player.flush(SKIP_FADE));
      crowd.calm();
      reactions.flush(SKIP_FADE * 3);
      fadeOrgan(SKIP_FADE);
    },
    setListener: stage.setListener,
    setOnAir: (next) => {
      onAir = next;
      stage.setSeated(!onAir);
      mixer.setAmongCrowd(!onAir);
      if (onAir) stopCommercial(SKIP_FADE);
      else broadcast.flush(SKIP_FADE);
    },
    setExcitement: (level) => {
      crowd.setExcitement(level);
      life.setExcitement(level);
    },
    playSound: (sound, at, gain) => {
      if (volumes.effects === 0 || !repeats.pass(sound, SAME_SOUND_GAP)) return;
      field.play(sound, at, gain);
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
      umpire.flush(VOICE_HANDOVER);
      const { node, seconds } = stage.place([x, 1.6, z]);
      umpire.start(source, { gain: 0.6, destination: node, when: ctx.currentTime + seconds });
    },
    playPlayer: (call, by, at) => {
      const voice = voiceOf(by);
      if (!voice || volumes.effects === 0) return;
      // Nobody answers a shout that wasn't heard.
      if (call === "yours" && !claimed()) return;
      const recorded = takesOf(call, by).filter((take) => clips.get(take));
      const take = shouted.take(recorded, ctx.currentTime);
      if (call === "mine") claimedAt = take ? ctx.currentTime : -Infinity;
      const buffer = take && clips.get(take);
      if (!buffer) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      players[voice].flush(VOICE_HANDOVER);
      const { node, seconds } = stage.placeVoice(at);
      players[voice].start(source, {
        gain: PLAYER_LEVEL,
        destination: node,
        when: ctx.currentTime + seconds,
      });
    },
    playBench: (line) => {
      if (volumes.effects > 0 && (line !== "hands" || claimed())) dugout(line);
    },
    playCrowd: (reaction, intensity, favors) => {
      if (volumes.crowd === 0 || !repeats.pass(`crowd|${reaction}`, SAME_REACTION_GAP)) return;
      // Late cues arrive together; the newest reaction is the one that still matters.
      if (reactions.count() >= MAX_REACTIONS) reactions.flush(REACTION_HANDOVER);
      crowd.react(reaction, intensity, favors);
    },
    playOrgan: (piece, { maxDuration, walkUp = null }) => {
      const notice = REPERTOIRE[piece].some(({ claps }) => claps) ? CLAP_NOTICE : NOTICE;
      const start = ctx.currentTime + notice;
      fadeOrgan(SKIP_FADE);
      const song =
        walkUp !== null && volumes.music > 0 ? clips.get(walkUpSong(identity, walkUp)) : null;
      if (song && notice + song.duration <= maxDuration) return playSong(song, start);
      const spoken = volumes.pa > 0 ? announcements.lengthOf(piece) : 0;
      const announced = spoken > 0 && spoken + PA_GAP + MIN_MUSIC_AFTER_PA <= maxDuration;
      const theme = breakTheme(piece, maxDuration);
      let opening = { seconds: 0, gap: 0 };
      if (theme) {
        opening = { seconds: theme.duration, gap: -BREAK_OVERLAP };
        const source = ctx.createBufferSource();
        source.buffer = theme;
        // Straight to the viewer, not through the park's loudspeakers.
        const destination = mixer.inputs.music;
        broadcast.start(source, { gain: BREAK_LEVEL, destination, when: start });
      } else if (announced) {
        opening = { seconds: spoken, gap: PA_GAP };
        announcements.announce(piece, start, ceremony);
      }
      const wait = opening.seconds + opening.gap;
      const choice = volumes.music > 0 ? organist.choose(piece, maxDuration - wait - notice) : null;
      if (!choice) return opening.seconds;
      const { tune, performance } = choice;
      const music = start + wait;
      // A singalong belongs to the crowd; the organ only carries it.
      organ.play(performance, music, {
        bright: BRIGHT.has(piece),
        level: tune.sung ? 0.6 : 1,
        seed: `${identity}|${game}|${tune.id}|${numbers++}`,
      });
      if (volumes.crowd > 0) {
        if (tune.sung) crowd.sing(music, performance.body, ceremony);
        crowd.clap(
          performance.claps.map((at) => music + at),
          ceremony,
        );
        if (performance.shout)
          crowd.shout(performance.shout.kind, music + performance.shout.at, ceremony);
      }
      tuneEnds = music + performance.duration;
      onMusic?.({
        startsIn: music - ctx.currentTime,
        claps: performance.claps,
        seconds: performance.duration,
        sung: tune.sung === true,
      });
      return Math.max(0, tuneEnds - ctx.currentTime);
    },
    playCommercial: (wanted, { maxDuration, onLine }) => {
      // Counted from here, however long the recordings take to arrive.
      const mine = program;
      const latest = ctx.currentTime + maxDuration;
      const isWanted = () => !disposed && mine === program && volumes.pa > 0;
      const fetchLine = async (url: string): Promise<AudioBuffer> => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`${url}: ${response.status}`);
        return ctx.decodeAudioData(await response.arrayBuffer());
      };
      const play = async (): Promise<boolean> => {
        const lines = isWanted() ? await wanted : null;
        if (!lines?.length || !isWanted()) return false;
        const buffers = await Promise.all(lines.map(fetchLine));
        let when = ctx.currentTime + COMMERCIAL_FADE;
        const lasts = buffers.reduce((sum, { duration }) => sum + duration + COMMERCIAL_GAP, 0);
        if (!isWanted() || when + lasts > latest) return false;
        fadeOrgan(COMMERCIAL_FADE);
        const spot = program;
        const say = (buffer: AudioBuffer, at: number, then: () => void) => {
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          const onEnd = () => !disposed && spot === program && then();
          commercial.start(source, { gain: 1, destination: mixer.inputs.pa, when: at, onEnd });
        };
        // Silence ends on the audio clock, which a pause stops, just before each line.
        const cue = ctx.createBuffer(1, Math.ceil(CUE_SECONDS * ctx.sampleRate), ctx.sampleRate);
        buffers.forEach((buffer, i) => {
          say(cue, when - CUE_SECONDS, () => onLine?.(i));
          say(buffer, when, () => {
            // The organist takes over again for what is left of the break.
            const left = latest - ctx.currentTime;
            if (i === buffers.length - 1 && left > MIN_MUSIC_AFTER_BREAK)
              engine.playOrgan("half_inning", { maxDuration: left });
          });
          when += buffer.duration + COMMERCIAL_GAP;
        });
        return true;
      };
      // Without all of it there is no joke. The organ plays on.
      void play()
        .catch(() => false)
        .then((isPlaying) => isPlaying || onLine?.(null));
    },
    fadeOrgan,
    dispose: () => {
      fadeOrgan(0);
      disposed = true;
      crowd.dispose();
      life.setRunning(false);
      organ.dispose();
      mixer.dispose();
    },
  };
  return engine;
};
