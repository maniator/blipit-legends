import type { State } from "@feat/gameplay/context/index";

import { recordings } from "./recorded/index";
import type { GameRecordings } from "./recorded/oneVoice";
import { forOneGame } from "./recorded/oneVoice";
import type { CommentaryStyle, CommentaryWriter, VoiceEngine } from "./types";
import type { VoiceEngineOptions } from "./voice/index";
import { createVoiceEngine as createEngine } from "./voice/index";
import { createDeviceHistory } from "./writer/banter/history";
import { commercialLines, sponsorOf } from "./writer/commercials";
import { createCommentaryWriter as createWriter } from "./writer/index";

export { ANNOUNCERS } from "./announcers";
export type { BoothConductor, BoothConductorOptions } from "./conductor";
export { createBoothConductor } from "./conductor";
export type { VoiceEngineOptions } from "./voice/index";
export type { PackState, VoicePack } from "./voice/pack";
export { createVoicePack } from "./voice/pack";

/** Settles whether this style is spoken from recordings, which need no download first. */
export const boothIsRecorded = async (style: CommentaryStyle): Promise<boolean> => {
  await recordings().ready();
  return recordings().covers(style);
};

/** The broadcast's writer: remembers on this device what the two of them have already said. */
/** The recordings for one game, to share between its writer and its voices. */
export const gameRecordings = (): GameRecordings => forOneGame(recordings());

/**
 * The recordings of the commercial in the break before this half, for the park's loudspeakers.
 * Null if there is none, or if any of it was never recorded.
 */
export const commercialClips = async (state: State): Promise<string[] | null> => {
  const sponsor = sponsorOf(state);
  if (!sponsor) return null;
  const clips = recordings();
  await clips.ready();
  const lines = commercialLines(sponsor).map(({ speaker, text }) => clips.find(speaker, text));
  return lines.every((line) => line !== null) ? lines.flat() : null;
};

export { canReadLineups } from "./writer/index";
export const createCommentaryWriter = (clips: GameRecordings): CommentaryWriter =>
  createWriter(createDeviceHistory(), clips);

export const createVoiceEngine = (options: VoiceEngineOptions): VoiceEngine =>
  createEngine(options);
