# Stadium audio clips

Builds the crowd, umpire and public-address clips in `public/broadcast/audio/`. The organ, bat, glove, dirt and wall sounds are not here: the browser synthesizes them from `src/features/broadcast/audio/`.

No recordings are used. Individual voices are spoken by Kokoro-82M (Apache 2.0) with its stock voices, then hundreds of them are varied in size, distance and timing, mixed with synthesized applause, softened at the top so overlapping sibilants and claps do not become hiss, and placed in a synthesized stadium.

## Rebuild

The tools are kept out of the app's dependencies. Install them in a scratch folder:

```bash
mkdir /tmp/audio-tools && cd /tmp/audio-tools && npm init -y
npm install --ignore-scripts kokoro-js@1.2.1 kokoro-q8-shards@1.0.0
cd <repository>/scripts/broadcast/audio
for i in 0 1 2; do node prewarm.mjs /tmp/audio-tools /tmp/audio-cache $i 3 & done; wait
node build.mjs /tmp/audio-tools /tmp/audio-cache
```

`ffmpeg` with `libmp3lame` must be on the path. Speaking every line takes a few minutes once; after that a build takes about 20 seconds. Pass a name prefix as a third argument to rebuild only some clips, for example `roar`.

| File          | Role                                                        |
| ------------- | ----------------------------------------------------------- |
| `lines.mjs`   | Every line anyone says, and which voice says it             |
| `kokoro.mjs`  | Offline speech, with the model's checksum verified          |
| `dsp.mjs`     | Mixing, stadium reverb, leveling and MP3 encoding           |
| `crowd.mjs`   | How each crowd clip is put together                         |
| `prewarm.mjs` | Speaks a share of the lines, so several can run in parallel |
| `build.mjs`   | Writes the clips                                            |
