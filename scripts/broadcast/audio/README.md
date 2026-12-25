# Stadium audio clips

Builds the crowd, umpire, player and public-address clips in `public/broadcast/audio/`. The organ, bat, glove, dirt and wall sounds are not here: the browser synthesizes them from `packages/broadcast/src/audio/`.

Nobody real is imitated. The sound comes from three places:

- **Invented people.** Every umpire, player, vendor, fan and stadium announcer is a voice invented by Qwen3-TTS 1.7B VoiceDesign (Apache 2.0) from the written descriptions in `cast.mjs`.
- **Real crowds and hands.** `recordings.mjs` lists the applause, cheers, ballpark murmur and single claps, all CC0 1.0 from Freesound through the FSD50K set. Hundreds of invented voices and separate claps are mixed around them.
- **The singalong.** The syllables of "Take Me Out to the Ball Game" (words and music 1908, public domain) are spoken by Kokoro-82M (Apache 2.0) with its stock voices and moved onto the melody by `sing.mjs`.

## Rebuild

The tools are kept out of the app's dependencies. Install them in a scratch folder:

```bash
mkdir /tmp/audio-tools && cd /tmp/audio-tools && npm init -y
npm install --ignore-scripts kokoro-js@1.2.1 kokoro-q8-shards@1.0.0
python3 -m venv py && py/bin/pip install qwen-tts==0.1.1
```

Download [Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign) at revision `5ecdb67327fd37bb2e042aab12ff7391903235d3` (4.5 GB, keep the folder layout) into `/tmp/audio-tools/qwen`. Then:

```bash
cd <repository>/scripts/broadcast/audio
node designed.mjs /tmp/audio-cache
/tmp/audio-tools/py/bin/python voices.py /tmp/audio-tools/qwen /tmp/audio-cache
node recordings.mjs /tmp/audio-cache
for i in 0 1 2; do node prewarm.mjs /tmp/audio-tools /tmp/audio-cache $i 3 & done; wait
node build.mjs /tmp/audio-tools /tmp/audio-cache
```

`ffmpeg` with `libmp3lame` must be on the path. Speaking every line takes about 15 minutes on four processor cores; after that a build takes about 40 seconds. Pass a name prefix as a third argument to rebuild only some clips, for example `roar`. Do that for crowd clips: the announcer, umpire, player and vendor clips in the repository are the approved ones, and a full rebuild on another machine would replace them.

The designed voices are sampled, so another machine or batch size gives different readings. To hear alternatives, run `node designed.mjs <cache> 3` before `voices.py`, listen, and set `take` on the line in `cast.mjs`. Spell words normally: stretched spellings ("Steeerike") come out sounding like another language.

| File             | Role                                                            |
| ---------------- | --------------------------------------------------------------- |
| `cast.mjs`       | Every spoken line, and a description of who says it             |
| `designed.mjs`   | Lists the lines still to be spoken, and loads the finished ones |
| `voices.py`      | Speaks them with the voice-design model                         |
| `recordings.mjs` | The real recordings, and their download                         |
| `song.mjs`       | Words, notes and singers of the singalong                       |
| `kokoro.mjs`     | Speaks the sung syllables, with the model's checksum verified   |
| `prewarm.mjs`    | Speaks a share of the syllables, so several can run in parallel |
| `sing.mjs`       | Moves spoken syllables onto the melody                          |
| `dsp.mjs`        | Mixing, stadium reverb, leveling and MP3 encoding               |
| `crowd.mjs`      | How each crowd clip is put together                             |
| `build.mjs`      | Writes the clips                                                |
