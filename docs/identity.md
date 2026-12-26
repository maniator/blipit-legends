# BlipIt logo and name stamp

[Open the visual guide](blipit-brand.html) locally to compare the master artwork, header and title panel at their actual proportions. It uses the files in this checkout and works offline.

## The BlipIt family

Use **BlipIt** in text. Follow it with the sport and title, as in **BlipIt Baseball Legends** and **BlipIt Hockey Dynasty**. The studio is **Gumlark**. A spoken or accessible product name includes all three words.

| Element      | Keep across games                                                                                      | Choose for the sport                                                                   |
| ------------ | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| Symbol       | A compact silhouette over a curled moustache                                                           | Headgear, stitching or tape, and uniform colors                                        |
| Name stamp   | The six BlipIt outlines, cream on dark, with a contrasting dot. Leave the long p intact.               | Sport on the left of the p, title on the right. Set the two words in the sport accent. |
| Header       | Symbol at left, stamp alongside, both linking home                                                     | Original art supplied by the game                                                      |
| Title screen | Large stamp, left aligned. The player occupies the opposite side or the upper part of the frame.       | Local still from the broadcast, sport-specific line and actions                        |
| Interface    | Inter for labels, Barlow Condensed 700 for short section headings, named icons, visible keyboard focus | Palette, symbols, score and play controls                                              |

The BlipIt lettering began as **Caprasimo**, redrawn in places. Reuse the finished outlines. The red dot and long p identify the word even at small sizes. For a new sport, fit the subtitle to either side of the p, preserving its counters and clearances. If a name is long, adjust the subtitle design at source. Keep the original proportions, casing, colors and outline weight when placing a finished stamp.

## Baseball master

[Dark surfaces](../scripts/brand/logo.svg) · [Light surfaces](../scripts/brand/logo-light.svg) · [Cap and stitches](../public/images/logo-mark.svg) · [One-color corner mark](../public/images/logo-mark-white.svg)

- The master view box is 867 × 722. The stamp occupies the bottom 348 units, including the dot and the whole subtitle. [NameStamp](../src/features/gameplay/components/NameStamp/index.tsx) windows that area of the shipped SVG. The same vector file supplies both sizes. Its HTML text remains available in forced colors.
- On dark surfaces use cream #FCEBC8, mustard #F6A62A and tomato #E8512B against deep teal #041311 or field green #061917. Keep club colors separate. The light-background master supplies its own ink.
- For the desktop header use a 44px mark, an 8px gap and a 110px stamp. On small phones use a 36px mark and a 4px gap. Leave at least one dot diameter of clear space around the assembled mark. Keep the stamp at least 110px wide. Where even that will not fit, use the symbol by itself with the full accessible name.
- The large stamp reaches 400px on desktop, 275px over the phone crop and 215px on short landscape phones. Keep text and controls out of the image file. Use the symbol alone on a busy TV picture.
- Run `yarn brand:icons` in the repository Playwright container only when changing the master icons. Existing installs retain cached addresses. This layout leaves favicons and installed-app assets unchanged.

## Shared components

[AppHeader](../src/shared/components/AppHeader/index.tsx) accepts the game’s brand, home link, actions, current section, route key and live settings. [Navigation](../src/features/gameplay/components/AppShell/Navigation.tsx) owns the routes and in-game dialog callbacks. [TitleScreen](../src/shared/components/TitleScreen/index.tsx) accepts artwork, title, presenter, line and controls. Its host selects the league, exhibition and saved-game actions. Keep storage, simulation and browser history with each game when extracting these components.

Use a centered 94% frame capped at 1220px. Aim for 76px on desktop and 63px on phones. Drop navigation labels below 1024px. Below 560px keep two essential actions and More, all at least 44px. Show settings in the page flow. In short landscape TV the picture comes first and the header follows as the viewer scrolls. Fullscreen and the floating picture keep their own controls.

### Handoff for a future sports package

Start with the [header](../src/shared/components/AppHeader), [title and shortcuts](../src/shared/components/TitleScreen), [segmented choices](../src/shared/components/Choices) and [empty panels](../src/shared/components/EmptyState). Compare them with the matching Ice screens before agreeing on a package API. Supply the sport's assets, theme, accessible names and action callbacks from the host. Keep these components local until that review.

The league setup and schedule are useful examples of where the games can share a layout. The host decides which steps apply, validates rosters and divisions, computes the current day, and handles a game in progress. Baseball cards, pitch decisions and the TV controls stay with Legends. See [accessibility review](e2e-testing.md#accessibility-review), [header screenshots](../e2e/tests/visual/global-header.visual.spec.ts) and [resume scenarios](../e2e/tests/home-in-progress.spec.ts) for behavior to preserve.

## Gameplay photography

The two [desktop](../public/images/at-bat.webp) and [phone](../public/images/at-bat-phone.webp) files are canvas captures from a local exhibition on the Legends renderer at `00d250f25`. The players, crowd, uniforms, lighting and ballpark are the game's. Both frames show a follow-through at Cannery Field. No generated players or external photos are used.

1. Start an exhibition with the seeded demo teams, Lakewood Legends and Riverside Rockets. Enter `pennant` as the game seed, use sunset, 3D Broadcast and high quality. Skip the introductions.
2. In a local capture build, retain the first contact pitch script with a `bat_swing` segment (a pop-up). Pause its camera and clock. Pose the scene at 4.39 seconds on that script. Later engine revisions can change the sequence.
3. Set the render pixel ratio to one. For each size set the camera aspect, near plane 0.06, eye, target and field of view below. Apply the horizontal offset with `setViewOffset(width, height, x, 0, width, height)`. Update the projection and world matrices, pose the players, update the park and draw the scene. Capture the canvas only, before the HTML scorebug and transport.
4. Encode as WebP at quality 86. The page applies a 1.08 contrast and 1.15 saturation filter and a green gradient. The local images are covered by the service worker’s image cache. With no picture the dark panel still carries all text and buttons.

| Capture | Canvas     | Eye              | Target            | Vertical field of view | x             |
| ------- | ---------- | ---------------- | ----------------- | ---------------------- | ------------- |
| Desktop | 2200 × 910 | −2.8, 0.45, −2.9 | −0.95, 1.32, −0.2 | 20°                    | −0.24 × width |
| Phone   | 1200 × 960 | −2.8, 0.45, −2.9 | −0.95, 1.08, −0.2 | 27°                    | −0.05 × width |

For review, check the logo, player's face and bat at 320, 390, 768, 1024 and 1440px, plus short landscape and 200% zoom. Check a first visit, an active league, several leagues and several paused games. The home page can render on a device with WebGL disabled.
