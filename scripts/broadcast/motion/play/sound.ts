/** Plays the stadium sound of a planned play at normal speed and records it. */
import { createStadiumAudio } from "@blipit/broadcast/audio";
import type { PlayScript } from "@blipit/broadcast/timeline/playScript";

/** Seconds for the clips to load and the crowd to settle before the recording starts. */
const WARM_UP = 6;

export const recordSound = async (
  script: PlayScript,
  from: number,
  to: number,
): Promise<string> => {
  let speaker: MediaStreamAudioDestinationNode | null = null;
  const Usual = window.AudioContext;
  // Whatever would go to the speakers goes to the recorder.
  window.AudioContext = class extends Usual {
    override get destination(): AudioDestinationNode {
      speaker ??= new MediaStreamAudioDestinationNode(this);
      return speaker as unknown as AudioDestinationNode;
    }
  };
  const [away, home] = script.event.before.teams;
  const audio = createStadiumAudio({ identity: home, game: `${away} at ${home}` });
  await audio.unlock();
  audio.setExcitement(0.6);
  await new Promise((done) => setTimeout(done, WARM_UP * 1000));
  const recorder = new MediaRecorder(speaker!.stream, { audioBitsPerSecond: 160_000 });
  const parts: Blob[] = [];
  recorder.ondataavailable = ({ data }) => parts.push(data);
  const stopped = new Promise((done) => (recorder.onstop = done));
  recorder.start();
  for (const cue of script.cues) {
    if (cue.t < from || cue.t > to) continue;
    setTimeout(
      () => {
        if (cue.kind === "sound") audio.playSound(cue.sound, null, cue.gain);
        else if (cue.kind === "umpire") audio.playUmpire(cue.call);
        else if (cue.kind === "crowd") audio.playCrowd(cue.reaction, cue.intensity, cue.favors);
        else if (cue.kind === "organ") audio.playOrgan(cue.piece, { maxDuration: cue.maxDuration });
      },
      (cue.t - from) * 1000,
    );
  }
  await new Promise((done) => setTimeout(done, (to - from) * 1000 + 200));
  recorder.stop();
  await stopped;
  const bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
};
