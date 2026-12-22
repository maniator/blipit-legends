# Main theme

Builds `src/features/gameplay/assets/main-theme.mp3`, the music of the home screen and every page outside a game.

The tune is the game's own. `score.py` has it as `MELODY`, note for note the same as `HOME_MELODY_NOTES` in `src/features/gameplay/utils/homeMusicNotes.ts`, and everything around it (fanfare, middle section, harmony, ending) was written for this project. The instruments are real recordings:

- **Orchestra:** [Versilian Studios Chamber Orchestra 2, Community Edition](https://github.com/sgossner/VSCO-2-CE), CC0 1.0, branch `SFZ` at `6dd651d5`.
- **Ballpark organ:** played by [setBfree](https://github.com/pantherb/setBfree), a GPL-2.0-or-later model of an electric organ, at `39a21064`. It has no recordings, and only its sound ships, not its code.

## Rebuild

You need `ffmpeg`, a C compiler, `sfizz_render` built from [sfizz](https://github.com/sfztools/sfizz), and Python with `numpy`, `scipy`, `mido` and `soundfile`. Keep all of it outside the repository.

```bash
git clone -b SFZ https://github.com/sgossner/VSCO-2-CE /tmp/music/orchestra
git -C /tmp/music/orchestra checkout 6dd651d5
git clone https://github.com/pantherb/setBfree /tmp/music/setBfree
git -C /tmp/music/setBfree checkout 39a21064
sh scripts/music/build_organ.sh /tmp/music/setBfree /tmp/music/organ
python scripts/music/render.py /tmp/music/orchestra <sfizz_render> /tmp/music/organ /tmp/music/mix.wav
sh scripts/music/finish.sh /tmp/music/mix.wav src/features/gameplay/assets/main-theme.mp3
```

The same score and samples give the same mix every time.
