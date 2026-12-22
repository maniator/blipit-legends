# Recorded announcers

The TV announcers in `public/broadcast/booth/` are performances made ahead of time by a voice model. Nothing here runs in the game or in a build; the MP3 files are committed.

| Part                                 | What it is                                                                                                                                                | License                        |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `walt-tv.flac`                       | Walt, calm, invented from a written description with Qwen3-TTS 1.7B VoiceDesign, reading lines written for this project                                   | Apache-2.0 (model)             |
| `jim.flac`                           | Jim, one warm remark and two excited ones, invented from a written description with Maya1 (sound decoded by SNAC), reading lines written for this project | Apache-2.0 (Maya1), MIT (SNAC) |
| `walt-tv-big.flac`                   | Walt when something happens, from his own liveliest calls below                                                                                           | MIT (model)                    |
| VibeVoice-1.5B, Transformers version | Performs our script in those two voices                                                                                                                   | MIT                            |
| Parakeet, through sherpa-onnx        | Speech recognition, used only to find and check lines                                                                                                     | CC BY 4.0                      |

No recording, name or catchphrase of a real announcer was used. Microsoft describes VibeVoice as meant for research and asks that listeners are told a voice is artificial; the project's owner chose to use it, and the credits page says that the announcers' voices are made by AI.

## Making recordings

1. `python perform.py takes.json model_dir` performs each take. Python needs `torch` and `transformers` 5.27 or later.
2. `python cut.py takes.json clips_dir models_dir --report report.json` cuts the takes into lines and checks them. It needs `librosa`, `praat-parselmouth`, `sherpa-onnx`, `soundfile` and `ffmpeg`, and the recognizer's files in `models_dir/pk`.
3. Perform the lines the report marks as bad again, with other seeds, until few are left.
4. `python publish.py report.json clips_dir public/broadcast/booth television,radio` puts the best clip of each line in the game.

`takes.json` holds every script and seed behind the files now in the game.

## What works

- The feeling comes from the voice clip and the words before it, more than from the "!". Use the calm clips for routine plays and talk, the `-big` clips for hits, homers and close plays, and write each take as one scene that builds.
- Write a take as one stretch of real play-by-play, about 12 sentences, with the big call at the end. After a shout he stays high.
- One speaker turn for everything somebody says in a row. A turn per sentence brings in room noise.
- Cut only between sentences. A cut inside one damages the words next to it, so names are recorded as whole sentences.
- Jim's lines are performed about eight in a row, the loudest last, with guidance 1.3. His one clip holds both a warm and an excited voice, so it suits every mood. Maya1 itself acts well, but sounds like a slightly different man in each line, so it only made the clip.
- One clean start per line. "Oh! Oh my goodness" after a gasp sounds like a stutter.
- Sentences are performed with " ... " between them (`perform.py` adds it). Without it he sometimes runs two together, and the cut lands inside the last word ("Price is aboa-"). `cut.py` refuses a clip that is still loud where it ends.
- A name on its own sinks to a growl after a full stop. Perform it with "!" ("Rivera!") and cut it as "Rivera.".
