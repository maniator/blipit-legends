# BMAD Design Artifact — Global App Menu

Date: 2026-12-24  
Owner: PM + UX + Dev synthesis

## Problem

Players are using repeated browser-style back navigation to reach distant areas (home, leagues, saves, teams) from gameplay and detail pages.

## Design decision

Ship one persistent **Menu** entry point across all app routes, including game routes.

## Information architecture

1. Active Game (conditional)
   - Resume Current Game / Return to Active Game
2. Navigate
   - Home
   - New Exhibition Game
   - Leagues
   - Saved Games
   - Manage Teams
   - Career Stats
   - How to Play

## UX constraints

- Menu trigger visible on every page.
- Route currently being viewed is marked in the menu (`aria-current="page"`).
- Menu uses existing theme tokens only.
- Controls remain 44px+ touch-size.
- Home screen separates **Active Game** from **Exhibition** actions.

## Acceptance criteria

- Global menu trigger is visible on home, game, saves, teams, stats, help, and league routes.
- Menu navigation works without deep back-stack usage.
- Resume action is no longer presented inside the Exhibition grouping.
- Keyboard and screen-reader semantics are preserved.

