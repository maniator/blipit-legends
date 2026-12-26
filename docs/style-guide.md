# BlipIt Legends UI Style Guide

This document is the visual source of truth for BlipIt Legends.

- Theme source: `src/shared/theme.ts`
- Type binding: `src/styled.d.ts`
- Breakpoint helpers: `src/shared/utils/mediaQueries.ts`
- Last audited: 2026-05-11 (Sprint 1, Story 1.2)

## Sprint 1 audited contrast tokens (F6 Tier 1)

The Legend retinted these at the same brightness, then lightened `textHint`, `textNavFaint` and `textDisabled` so that they reach 4.5:1 where they are used.

These are the high-impact contrast tokens tracked in Sprint 1.
This list is updated incrementally as additional contrast tiers are audited in later sprints.

- `theme.colors.textHint` (`#7d9e97`) — audited in Sprint 1
- `theme.colors.textNavFaint` (`#6d8e87`) — audited in Sprint 1
- `theme.colors.textScoreDim` (`#aba391`) — audited in Sprint 1
- `theme.colors.textScore` (`#e8d5a3`) — scoreboard numerics tracked in Sprint 1
- `theme.colors.textScoreHeader` (`#5bc6b7`) — scoreboard heading contrast tracked in Sprint 1

Previous pre-audit values for these three tokens were darker and failed the Sprint 1 WCAG
targets; they were replaced for compliance.

## Core rules

1. Use theme tokens only (`${({ theme }) => theme.*}`).
2. Do not hardcode colors or font sizes in feature styles.
3. Use `mq` helpers only; do not write raw `@media` queries.
4. Use `dvh` for viewport-constrained modal height.
5. For non-HTML styled props, use transient `$prop` names.

## The Legend: logo, icons and colors

The look comes from the logo: a cap over a handlebar mustache with baseball stitches.

- **Logo:** `public/images/logo.svg`, for dark backgrounds. `scripts/brand/logo-light.svg` is for light ones. Don't recolor or stretch it, and don't show it under 110px wide.
- **Mark alone:** `logo-mark.svg` has a dark edge, so it reads on any picture. `logo-mark-white.svg` is one color, for a corner of the screen.
- **App icons and link picture:** drawn from the SVG files in `scripts/brand/` by `yarn brand:icons`. Rename a file when its picture changes. Installed apps keep the old icon until its address changes.
- **Colors:** mustard (`accentPrimary`) for what matters most, tomato (`btnActionBg`) for the few buttons that need to shout, deep teal for every surface, cream for body text and light teal for links. Team colors are the teams' own.

### Name stamp and header

Use [the BlipIt identity guide](identity.md) for the symbol, horizontal header and large title. Both stamps show the original serif outlines from the logo. The interface uses Inter, with Barlow Condensed 700 for short page and shortcut headings.

The app shell supplies one header across routes. Settings contains the two live audio channels. The panel expands in the layout. Use `theme.sizes.page` for the remaining height and `theme.sizes.bottomRoom` for the safe area and update notice. Short landscape TV keeps the picture first. The separate help site has its own return control.

### Icons

Use `Icon` from `@shared/components/Icon`. Never use an emoji as an icon: each phone draws its own.

- Left to itself, an icon takes the size and color of the text beside it. `size` sets it in pixels.
- Icons are hidden from screen readers. Put words beside one, or an `aria-label` on its button.
- Some have a second part in the accent color. On a button filled with the accent color, set `--icon-accent: currentColor`.
- New ones go in `shapes.ts`: a 24 by 24 grid, solid shapes, rounded ends, readable at 16px.
- In the help, use `help-site/src/components/Icon.astro`, which draws the same shapes.

## Breakpoints

From `@shared/utils/mediaQueries`:

- `mq.phone` — below 560px, with two essential actions and More
- `mq.narrowHero` — stacked artwork and actions through 680px, except short landscape from 560px up
- `mq.forcedColors` — restore the readable HTML name when the system replaces the colors
- `mq.mobile` — `max-width: 768px`
- `mq.tablet` — `769px` to `1023px`
- `mq.desktop` — `min-width: 1024px`
- `mq.notMobile` — `min-width: 769px`
- `mq.twoColumns` — 560px to 1023px, for a picture beside the choices
- `mq.shortNotMobile` — short, non-mobile viewport compaction

## Color tokens

Use tokens by semantic role, not by hex.

### Surfaces

| Token                    | Value     | Typical use                |
| ------------------------ | --------- | -------------------------- |
| `theme.colors.bgVoid`    | `#000000` | App shell/background       |
| `theme.colors.bgSurface` | `#08221f` | Cards, panels, dialogs     |
| `theme.colors.bgInput`   | `#0c3430` | Text input fields          |
| `theme.colors.bgInputSm` | `#0b2a26` | Compact controls           |
| `theme.colors.bgGame`    | `#061917` | Line score and game panels |
| `theme.colors.bgDeep`    | `#030e0c` | Deep background sections   |

### Logo

Only for the logo and what carries it, such as the band around a 3D replay.

| Token                       | Value     |
| --------------------------- | --------- |
| `theme.colors.brandCream`   | `#fcebc8` |
| `theme.colors.brandMustard` | `#f6a62a` |
| `theme.colors.brandTomato`  | `#e8512b` |
| `theme.colors.brandTeal`    | `#12605e` |

### Player card

Only on the back of a player's card (`CareerCard`), dark on cream. Each text color has a contrast of at least 4.5:1 on both stocks.

| Token                       | Value     | Typical use                                        |
| --------------------------- | --------- | -------------------------------------------------- |
| `theme.colors.cardStock`    | `#faedd2` | The card                                           |
| `theme.colors.cardStockAlt` | `#f2e3c5` | Every other line, and the "Did you know?" box      |
| `theme.colors.cardInk`      | `#0a2624` | Names and numbers                                  |
| `theme.colors.cardLabel`    | `#12605e` | Headings, notes, and the bands with league names   |
| `theme.colors.cardAccent`   | `#994200` | The shirt number, the career line, the picked line |
| `theme.colors.cardRule`     | `#cdb98f` | Thin rules between lines, never the only sign      |

### Borders

| Token                       | Value     |
| --------------------------- | --------- |
| `theme.colors.borderPanel`  | `#14413d` |
| `theme.colors.borderCard`   | `#134641` |
| `theme.colors.borderForm`   | `#256c64` |
| `theme.colors.borderSubtle` | `#12312d` |
| `theme.colors.borderDark`   | `#0d3732` |
| `theme.colors.borderAccent` | `#994200` |
| `theme.colors.borderDanger` | `#883333` |

### Text

| Token                            | Value     | Typical use                  |
| -------------------------------- | --------- | ---------------------------- |
| `theme.colors.textPrimary`       | `#ffffff` | Headings and primary text    |
| `theme.colors.textBody`          | `#eeddb9` | Body copy                    |
| `theme.colors.textDialog`        | `#faedd2` | Dialog content               |
| `theme.colors.textMuted`         | `#cac6ba` | Secondary copy               |
| `theme.colors.textDimmer`        | `#a09883` | Quiet metadata               |
| `theme.colors.textHint`          | `#7d9e97` | Labels/hints                 |
| `theme.colors.textLink`          | `#8fd8ce` | Link and CTA secondary text  |
| `theme.colors.textSecondaryLink` | `#61c8ba` | Secondary interactive labels |
| `theme.colors.textScore`         | `#e8d5a3` | Score numerics               |
| `theme.colors.textScoreHeader`   | `#5bc6b7` | Scoreboard headers           |
| `theme.colors.textScoreDim`      | `#aba391` | Dim scoreboard text          |
| `theme.colors.textNavFaint`      | `#6d8e87` | Faint nav copy               |

### Accent and status

| Token                         | Value     |
| ----------------------------- | --------- |
| `theme.colors.accentPrimary`  | `#f6a62a` |
| `theme.colors.accentBright`   | `#ffcb66` |
| `theme.colors.btnPrimaryText` | `#0a2624` |
| `theme.colors.statusSuccess`  | `#4ade80` |
| `theme.colors.statusWarn`     | `#f6a62a` |
| `theme.colors.textDanger`     | `#ff7070` |
| `theme.colors.bgDanger`       | `#b30000` |

### Field

| Token                       | Value     | Usage                |
| --------------------------- | --------- | -------------------- |
| `theme.colors.baseOccupied` | `#ff21b1` | A base with a runner |
| `theme.colors.baseAway`     | `#ffffff` | An empty base        |

## Typography tokens

### Fonts

| Token                 | Purpose                        |
| --------------------- | ------------------------------ |
| `theme.fonts.heading` | Section headings and shortcuts |
| `theme.fonts.sans`    | Primary UI typeface            |
| `theme.fonts.mono`    | Numeric/stat alignment         |
| `theme.fonts.score`   | Line-score display             |

### Font sizes

Use token names instead of raw sizes.

- UI micro/label: `xs`, `sm`, `label`, `base`, `md`, `lg`, `display`, `xl`
- UI headings: `dialogTitle`, `f20`
- Body scale: `tiny`, `sub`, `subLg`, `body`, `bodyLg`, `bodyXl`
- Heading scale: `h3`, `xxl`, `h2`, `heading`, `h1`, `displaySm`, `displayMd`, `title`, `logo`

### Letter spacing

| Token                        |
| ---------------------------- |
| `theme.letterSpacing.tight`  |
| `theme.letterSpacing.normal` |
| `theme.letterSpacing.wide`   |
| `theme.letterSpacing.wider`  |
| `theme.letterSpacing.widest` |

## Sizing, spacing, and radii tokens

### Interaction sizes

| Token                 | Value  |
| --------------------- | ------ |
| `theme.sizes.inputSm` | `30px` |
| `theme.sizes.inputMd` | `32px` |
| `theme.sizes.inputLg` | `36px` |
| `theme.sizes.btnLg`   | `44px` |
| `theme.sizes.btnXl`   | `48px` |
| `theme.sizes.btnXxl`  | `52px` |
| `theme.sizes.icon`    | `25px` |

### Border radii

Use `theme.radii.*` (`xxs`, `s3`, `sm`, `md`, `lg`, `xl`, `card`, `dialog`, `pill`, `full`).

### Spacing

Use `theme.spacing.*` values (`xxs` through `s48`) instead of raw px values.

## Component patterns

### Words

- No long dashes (—) in anything players read or hear: use a period, comma or colon. `yarn lint` checks `src/`, `packages/` and `e2e/`. A lone one marks an empty cell in a table.

### Buttons

- Primary CTA: use `theme.colors.btnPrimaryBg` + `theme.colors.accentPrimary`.
- Secondary/quiet: use tokenized border/background from component style files.
- Danger actions: use `theme.colors.dangerText` + `theme.colors.borderDanger`.
- Focus state: use tokenized focus outlines (typically `accentPrimary`).
- `UpdateButton` stands for a new version that waits while its notice is closed. It always shows the word "Update", at least 44px high: beside the version number on the home screen, in the lower corner on other pages, and in the game's controls.

### Bars at the bottom

- Leave `theme.sizes.bottomRoom` free below a page's content. It covers the sound bar and, while it is open, the notice of a new version (`UpdateBanner` sets `--update-notice-height`). Use it for `scroll-padding-bottom` as well, so that the keyboard's focus never hides behind them.

### Form elements

- Inputs/selects use `bgInput` or `bgInputSm`.
- Borders use `borderForm`.
- Text uses `textPrimary`/`textBody`.
- Placeholders and hints use `textHint` or `textMuted`.

### Color swatches

- `TeamColorsSection` (team editor): 32px round swatches, each in a 44px label around a visually hidden radio, so arrow keys and screen readers work as in any radio group.
- Team colors are data, not theme tokens. They come from `src/shared/utils/teamColors.ts`, and those of generated teams from `packages/league/src/teams/clubColors.ts`. They are the one place a component may paint with a hex value from outside the theme. For text on a team color, use `textOn`. Give every swatch a border, because dark colors vanish on the app background.

### Team editor

- Making something new is a guide: named steps on top that can be opened in any order, "Back" on the left, "Next" on the right. Changing it is one page with a card for each part (`PartCard` in `workspaceStyles.ts`): the name, what it is now, and a "›".
- What is looked at stays in view beside or above the choices (`Picture`), and is hidden rather than removed, so that 3D loads once.
- Every problem is a link to the field it is about (`ErrorText`), and goes away once it is fixed. The field says it too, below itself.
- A player's screen only has "Done". Save and Cancel are on the page behind it. A saved player's main ratings are read-only; name, number, position, handedness, Fielding and Stamina remain editable.
- From 560px up to the desktop, `mq.twoColumns` puts the picture beside the choices.
- Nothing may only work by dragging: each player's screen has their place in the list as a select.

### Picture options

- `TeamJerseySection` (team editor) shows each choice as a small drawing of the jersey with its name below, over a visually hidden radio. Four fit side by side on a phone. The legend says which one is chosen, and the chosen card has a border and a tick, so it doesn't rely on color.

### Team logos

- Show a team's logo with `TeamLogo` (`src/features/teamLogos`), always beside the team's name. It is hidden from screen readers, because the name says it all.
- Sizes: 20px in line scores and tabs, 24px in schedules, standings and on the 3D scorebug, 26px on the 3D title card, 32px beside a line of text, 40px beside a select or a table heading, 48px in lists of teams and beside the champion, 56px in the mascot picker, 72px on a player's card, 88px on a team's own page, 128px in the team editor. Up to 40px it draws a simpler version.
- The art brings its own light outline, so it needs no background or border.
- A mascot's id is saved with teams, so never rename one. A change to how a mascot is chosen, or to `nameHash`, changes the logos of existing teams.

### Modals and dialogs

Order of buttons, words, focus and closing: [Windows and buttons](windows-and-buttons.md).

- Surfaces use `bgSurface`.
- Borders use `borderForm` or `borderCard`.
- Backdrop uses overlay tokens (`overlayDark`, `overlayMedDark`, `overlayLight`).
- Height-constrained dialogs use `dvh`.

### Cards/panels

- Card background: `bgSurface`.
- Card border: `borderCard` or `borderPanel`.
- Subtle separators: `borderSubtle` / `borderDark`.

### Player card and season tables

- `CareerCard` is our own design, not a copy of a card maker's. A strip in the team's color runs along the top. The logo stands where a portrait can go later (`portrait`).
- On a phone the card's table shows only the numbers that fit; the others are listed below it. It must fit without sideways scrolling from 360px up.
- A row that can be picked has a real button in its first cell, with `aria-pressed`. The picked row differs in more than color.

### Game surfaces

- Scoreboard and line score: `bgGame`, `textScore`, `textScoreHeader`, `textScoreDim`.
- BSO colors: `bsoBall`, `bsoStrike`, `bsoOut`.
- Decision panels: `bgDecisionOverlay`, `bgDecisionSection`, `bgDecisionButton`.

## Touch-target hit-area expansion (Sprint 1 — audited)

Buttons with a visual footprint below 44×44 CSS px use a transparent `::before` pseudo-element to expand the interactive hit area without altering layout:

```ts
const SmallButton = styled.button`
  position: relative;
  /* expand hit area to ≥ 44×44 without shifting layout */
  &::before {
    content: "";
    position: absolute;
    inset: -<N>px; /* choose N so visual_size + 2N ≥ 44 */
  }
`;
```

### Gap rule (mandatory — enforced by Sprint 1)

When applying `::before` hit-area expansion to **adjacent buttons in a flex row**, the `gap` between them **must be ≥ 2 × inset** to prevent overlapping hit areas. Overlapping pseudo-elements mis-route taps to the wrong button.

| Component               | Button size | Inset                             | Required gap                                           |
| ----------------------- | ----------- | --------------------------------- | ------------------------------------------------------ |
| `HelpButton`            | 25px        | −5px desktop / −3px mobile        | 10px desktop / 6px mobile (Controls gap provides this) |
| `ActionBtn` (save card) | 32px height | −6px                              | ≥ 12px (`spacing.md`)                                  |
| `AttributionLink`       | 16px text   | −16px top, −12px bottom and sides | 16px above, 12px below; its neighbors don't expand     |

**Pre-PR checklist item:** Before submitting a PR that adds or changes `::before` inset on any button in a flex container, verify the adjacent `gap` value satisfies `gap ≥ 2 × |inset|`.

## Verification checklist for UI changes

Before merging UI/token changes:

- [ ] No hardcoded visual hex/color literals were added in feature styles.
- [ ] New spacing/sizing uses `theme.spacing`, `theme.sizes`, `theme.radii`.
- [ ] Responsive changes use `mq` helpers only.
- [ ] Modal sizing uses `dvh` where viewport constrained.
- [ ] Any touched contrast-sensitive token updates are reflected in this guide.
- [ ] Any `::before` hit-area expansion satisfies `gap ≥ 2 × |inset|` for adjacent buttons.
