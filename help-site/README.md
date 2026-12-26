# The help site

The app opens this site from Help or More. During a game it opens inside a dialog so the same game is waiting when the player closes it.

How to Play, at `/help/`: plain pages written in Markdown, with a side menu and a search. It is a [Starlight](https://starlight.astro.build) site, separate from the app, and is not a workspace package: its libraries are in the root `package.json`.

The saves and teams pages describe local storage; the app currently has no file or text import/export for player data.

## Writing

```bash
yarn dev:help         # shows edits as you save (search works only in the built site)
yarn build:help       # builds into public/help/ and checks every link
yarn typecheck:help
```

- **Pages** are in `src/content/docs/`, one file for each topic. The side menu is in `astro.config.mjs`.
- **A new topic** goes into the side menu and onto the start page (`index.mdx`), and raises `TOPIC_COUNT` in `e2e/tests/help-page.spec.ts`.
- **Write for players.** Say what they see and press, not how the code works. A change to a feature that a page explains changes the page too.
- **Title and description** at the top of a page are what search results show ([docs/seo.md](../docs/seo.md)). Every page needs its own description, up to about 155 characters.
- **Import numbers that the game decides**, where practical, so the help can't fall behind. `saves.mdx` takes the number of saves from the app's code.
- **Link to a page** of the app instead of describing the way there.
- **Headings are addresses.** The game's questions open the heading that explains them (`src/features/help/helpAddress.ts`). `yarn build:help` fails when one is gone.

## What it must not do

- **Never leave the game from inside it.** The `?` button in a game frames these pages (`InstructionsModal`), because leaving `/game` would unmount the game. `src/scripts/inGame.ts` keeps help links inside the frame, opens a few pages of the app in a new tab, turns every other link into the app into plain text, and passes Escape on.
- **Don't bring colors of its own.** They come from the app's `src/shared/theme.ts`, through `src/components/Head.astro`.

## How it fits with the app

- **Build:** `yarn build` runs `yarn build:help` first, which writes `public/help/` (not in Git). Vite copies it into `dist/`, and the service worker saves the pages and their search for offline use.
- **With `yarn dev`:** run `yarn build:help` first to see the help inside the app.
- **From a question:** when the game is waiting for a decision, the help opens on that question. The game and the countdown wait meanwhile.
- **Music:** every help page is a new page load, so the main theme can't play straight through. Each page notes how far it got (`themePlace.ts` in the app, in `sessionStorage`), and the next one goes on from there (`src/scripts/music.ts`, with a mute button). It is silent in the game's help window, and for someone who opens the help without having heard the theme.
- **Other addresses:** the app only sees `/help/x` without its final slash, which `HelpFallbackPage` passes on, and pages that don't exist.

The rest of the app is described in the [architecture page](../docs/architecture.md).

## Tests

`e2e/tests/help-page.spec.ts` opens every topic in the browser, and tries the game's help window: `yarn build`, then `yarn test:e2e:run e2e/tests/help-page.spec.ts`. CI checks the types with the lint job.
