# GDS Design Artifact — Universal Navigation Menu

Date: 2026-12-24  
Track: Game Dev Studio UX/Systems alignment

## Goal

Reduce navigation friction by replacing repeated backtracking with a single predictable menu surface available everywhere in the app.

## Player-facing behavior

- Always-visible **Menu** trigger.
- Same destination set from every route.
- Optional **Active Game** section appears when a resumable session exists.
- The current destination is visibly highlighted in-menu.

## Game UX outcomes

- Fewer taps to move between game, saves, leagues, and setup flows.
- Reduced confusion around Resume (no longer grouped under Exhibition).
- Consistent nav model between league and exhibition players.

## Implementation guardrails

- Do not persist menu-open state.
- Do not mount gameplay globally in the shell.
- Keep route changes in React Router; no full-page reload navigation.
- Use existing modal/dialog interaction patterns and theme tokens.

## Verification focus

- Unit tests for open/close, active-route highlight, and destination navigation.
- Route-level checks that menu is present on game and non-game pages.
- Accessibility checks for keyboard open/close and route-state indication.

