# Music

## Main theme

Builds `src/features/gameplay/assets/main-theme.mp3`, the music of the home screen and every page outside a game.

The tune is the game's own. `score.py` has it as `MELODY`, note for note the same as `HOME_MELODY_NOTES` in `src/features/gameplay/utils/homeMusicNotes.ts`, and everything around it (fanfare, middle section, harmony, ending) was written for this project. The instruments are real recordings:

- **Orchestra:** [Versilian Studios Chamber Orchestra 2, Community Edition](https://github.com/sgossner/VSCO-2-CE), CC0 1.0, branch `SFZ` at `6dd651d5`.
- **Ballpark organ:** played by [setBfree](https://github.com/pantherb/setBfree), a GPL-2.0-or-later model of an electric organ, at `39a21064`. It has no recordings, and only its sound ships, not its code.

### Rebuild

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

## Studio intro

`studioIntro.ts` makes the sound of the Gumlark studio's intro from scratch, with no recordings. It needs only Node and `ffmpeg`; the two commands are at the top of the file.

## Walk-up songs and TV break music

`songs.py` has four original walk-up songs (hard rock, hip-hop, salsa, blues rock) and the music that opens a break on TV, which is the first line of the main theme. `band.py` plays and mixes them. The files go to `public/broadcast/audio/`. The instruments:

- **Horns, strings, timpani:** the orchestra above.
- **Guitars:** [Black And Green Guitars](https://github.com/sfzinstruments/karoryfer.black-and-green-guitars), CC0 1.0, at `b3b3249d`.
- **Drums:** [Virtuosity Drums](https://github.com/sfzinstruments/virtuosity_drums), CC0 1.0, at `9f04cf9a`.
- **Bass, piano, organ, one trombone:** MuseScore General, MIT, from Ubuntu's `musescore-general-soundfont` 0.2.1.

The guitars' repository tells git to change line endings in every file, recordings included, which adds loud static. Turn that off before checking the files out, as below.

```bash
for repo in karoryfer.black-and-green-guitars virtuosity_drums; do
  git clone --no-checkout https://github.com/sfzinstruments/$repo /tmp/music/$repo
  echo '* -text' > /tmp/music/$repo/.git/info/attributes
done
git -C /tmp/music/karoryfer.black-and-green-guitars checkout b3b3249d
git -C /tmp/music/virtuosity_drums checkout 9f04cf9a
sudo apt install fluidsynth musescore-general-soundfont
python scripts/music/songs.py /tmp/music/orchestra /tmp/music/karoryfer.black-and-green-guitars \
  /tmp/music/virtuosity_drums <sfizz_render> \
  /usr/share/sounds/sf3/MuseScore_General_Full.sf3 public/broadcast/audio
```
