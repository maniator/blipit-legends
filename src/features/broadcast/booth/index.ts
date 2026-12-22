import type { CommentaryWriter } from "./types";
import { createDeviceHistory } from "./writer/banter/history";
import { createCommentaryWriter as createWriter } from "./writer/index";

export { ANNOUNCERS } from "./announcers";
export type { BoothConductor, BoothConductorOptions } from "./conductor";
export { createBoothConductor } from "./conductor";
export type { VoiceEngineOptions } from "./voice/index";
export { createVoiceEngine } from "./voice/index";
export type { PackState, VoicePack } from "./voice/pack";
export { createVoicePack } from "./voice/pack";

/** The broadcast's writer: remembers on this device what the two of them have already said. */
export const createCommentaryWriter = (): CommentaryWriter => createWriter(createDeviceHistory());
