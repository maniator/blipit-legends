/** Builds public/broadcast/audio. See README.md. */
import { mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { crowdClips, dugoutClip, FAN_CLIP, inTheStands, singalong, VENDOR_CLIP } from "./crowd.mjs";
import { addSound, addStadium, createStereo, encode, level, prepareVoice } from "./dsp.mjs";
import { createSpeaker, VOICE_RATE } from "./kokoro.mjs";
import { loadChoir } from "./sing.mjs";
import { CROWD_LINES, PA_LINES, UMPIRE_LINES } from "./lines.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const [tools, cache, only = ""] = process.argv.slice(2);
if (!tools || !cache)
  throw new Error("Usage: node build.mjs <tools dir> <cache dir> [name prefix]");
const out = path.resolve(here, "../../../public/broadcast/audio");
mkdirSync(out, { recursive: true });
const wanted = (name) => name.startsWith(only);
if (!only) readdirSync(out).forEach((file) => rmSync(path.join(out, file)));

const speak = await createSpeaker(tools, cache);
const SHOUT = { chatter: 0, dugout: 0.6, vendor: 0.8, fan: 0.8 };
const voices = {};
for (const [kind, lines] of Object.entries(CROWD_LINES)) {
  voices[kind] = [];
  for (const line of lines) {
    voices[kind].push(prepareVoice(await speak(...line), VOICE_RATE, SHOUT[kind] ?? 1));
  }
}

for (const [name, render] of Object.entries(crowdClips(voices))) {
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
  encode(path.join(out, "singalong.mp3"), singalong(await loadChoir(speak)), "80k");
}
if (wanted("dugout")) encode(path.join(out, "dugout.mp3"), dugoutClip(voices), "40k");

/** One voice in the open air, mono so the field can place it. */
const single = async (line, { pitch, shout, wet, loudness }) => {
  const voice = prepareVoice(await speak(...line), VOICE_RATE, shout);
  const seconds = voice.length / VOICE_RATE / pitch + 0.5;
  const scene = createStereo(seconds);
  addSound(scene, voice, { at: 0.01, gain: 1, pitch });
  const [left] = level(addStadium(scene, { seconds: 0.9, dry: 0.9, wet }), loudness, {
    fade: 0.2,
    rumble: 110,
  });
  return [left];
};
for (const [call, lines] of Object.entries(UMPIRE_LINES)) {
  for (const [i, line] of lines.entries()) {
    const name = `ump_${call}_${i + 1}`;
    const shout = call === "ball" ? 0.5 : 1;
    const options = { pitch: call === "ball" ? 0.97 : 1.06, shout, wet: 0.22, loudness: -16 };
    if (wanted(name)) encode(path.join(out, `${name}.mp3`), await single(line, options), "48k");
  }
}
for (const [cue, line] of Object.entries(PA_LINES)) {
  const options = { pitch: 1, shout: 0.2, wet: 0, loudness: -16 };
  if (wanted(`pa_${cue}`))
    encode(path.join(out, `pa_${cue}.mp3`), await single(line, options), "48k");
}
const total = readdirSync(out).reduce((sum, file) => sum + statSync(path.join(out, file)).size, 0);
console.log(`${readdirSync(out).length} clips, ${(total / 1e6).toFixed(2)} MB`);
