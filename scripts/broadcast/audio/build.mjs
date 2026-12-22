/** Builds public/broadcast/audio. See README.md. */
import { mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { CROWD_LINES, PA_SESSION, PLAYER_SESSIONS, UMPIRE_SESSIONS } from "./cast.mjs";
import { crowdClips, dugoutClip, FAN_CLIP, inTheStands, singalong, VENDOR_CLIP } from "./crowd.mjs";
import { loadLine } from "./designed.mjs";
import {
  addSound,
  addStadium,
  createStereo,
  cutInto,
  encode,
  level,
  prepareVoice,
  shouts,
} from "./dsp.mjs";
import { createSpeaker, VOICE_RATE } from "./kokoro.mjs";
import { loadRecordings } from "./recordings.mjs";
import { loadChoir } from "./sing.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const [tools, cache, only = ""] = process.argv.slice(2);
if (!tools || !cache)
  throw new Error("Usage: node build.mjs <tools dir> <cache dir> [name prefix]");
const out = path.resolve(here, "../../../public/broadcast/audio");
mkdirSync(out, { recursive: true });
const wanted = (name) => name.startsWith(only);
const real = loadRecordings(cache);
if (!only) readdirSync(out).forEach((file) => rmSync(path.join(out, file)));

/** Shouts to scatter, and the longest one that still reads as that sound, in seconds. */
const LONGEST = { cheer: 3, groan: 3.4, gasp: 1, boo: 3.7, hey: 0.9, charge: 1.1 };
const SHOUT = { chatter: 0, dugout: 0.15, vendor: 0.15, fan: 0.15 };
const voices = {};
for (const [kind, lines] of Object.entries(CROWD_LINES)) {
  voices[kind] = [];
  for (const line of lines) {
    const wave = loadLine(cache, line);
    const longest = LONGEST[kind];
    const parts = longest
      ? shouts(wave, VOICE_RATE).filter((part) => part.length < (longest + 0.11) * VOICE_RATE)
      : [wave];
    for (const part of parts) {
      voices[kind].push(prepareVoice(part, VOICE_RATE, SHOUT[kind] ?? 0.3));
    }
  }
}

for (const [name, render] of Object.entries(crowdClips({ voices, real }))) {
  if (wanted(name)) encode(path.join(out, `${name}.mp3`), render(), "80k");
}
const solo = { vendor: VENDOR_CLIP, fan: FAN_CLIP };
for (const [kind, options] of Object.entries(solo)) {
  for (const [i, voice] of voices[kind].entries()) {
    const name = `${kind}_${i + 1}`;
    if (wanted(name)) encode(path.join(out, `${name}.mp3`), inTheStands(voice, options), "48k");
  }
}
if (wanted("singalong")) {
  encode(
    path.join(out, "singalong.mp3"),
    singalong(await loadChoir(await createSpeaker(tools, cache))),
    "80k",
  );
}
if (wanted("dugout")) encode(path.join(out, "dugout.mp3"), dugoutClip(voices), "40k");

/** One voice in the open air, mono so the field can place it. */
const single = (wave, { pitch, shout, wet, loudness }) => {
  const voice = prepareVoice(wave, VOICE_RATE, shout);
  const seconds = voice.length / VOICE_RATE / pitch + 0.5;
  const scene = createStereo(seconds);
  addSound(scene, voice, { at: 0.01, gain: 1, pitch });
  const [left] = level(addStadium(scene, { seconds: 0.9, dry: 0.9, wet }), loudness, {
    fade: 0.2,
    rumble: 110,
  });
  return [left];
};
/** Louder than this is speech. A breath between two shouts reaches about 0.03. */
const SILENT = 0.04;
/** Cuts at given places, which only suit one reading: another one would be cut in mid-word. */
const cutAt = (wave, cuts, until = wave.length / VOICE_RATE) => {
  const ends = [...cuts, until];
  for (const cut of ends) {
    const around = wave.slice((cut - 0.03) * VOICE_RATE, (cut + 0.03) * VOICE_RATE);
    if (around.some((v) => Math.abs(v) > SILENT)) throw new Error(`Somebody speaks at ${cut} s`);
  }
  return ends.map((to, i) => wave.slice((ends[i - 1] ?? 0) * VOICE_RATE, to * VOICE_RATE));
};
const sessionClips = (prefix, { clips, line, cuts, until, unused = [] }, options) => {
  const wave = loadLine(cache, line);
  const pieces = cuts ? cutAt(wave, cuts, until) : cutInto(wave, VOICE_RATE, clips.length);
  clips.forEach((clip, i) => {
    const name = `${prefix}_${clip}`;
    if (wanted(name) && !unused.includes(clip))
      encode(path.join(out, `${name}.mp3`), single(pieces[i], options), "48k");
  });
};
const UMPIRE_AIR = { pitch: 0.95, shout: 0.15, wet: 0.22, loudness: -16 };
for (const session of UMPIRE_SESSIONS) sessionClips("ump", session, UMPIRE_AIR);
const PLAYER_AIR = { pitch: 1, shout: 0.15, wet: 0.12, loudness: -16 };
for (const [who, session] of Object.entries(PLAYER_SESSIONS))
  sessionClips(`call_${who}`, session, PLAYER_AIR);
// The app adds the loudspeakers, so this one is dry.
sessionClips("pa", PA_SESSION, { pitch: 1, shout: 0, wet: 0, loudness: -16 });
const total = readdirSync(out).reduce((sum, file) => sum + statSync(path.join(out, file)).size, 0);
console.log(`${readdirSync(out).length} clips, ${(total / 1e6).toFixed(2)} MB`);
