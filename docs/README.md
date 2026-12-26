# Ballgame — Documentation Index

This directory contains the main engineering and contributor reference docs for [Ballgame](../README.md).

| Document                                         | What it covers                                                                                                                                                                                         |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [style-guide.md](style-guide.md)                 | **UI Style Guide** — color palette, typography, breakpoints, buttons, form elements, modals, cards, tables, and all status patterns. **Consult before adding any new color, font size, or component.** |
| [identity.md](identity.md)                       | BlipIt logo and name stamp, shared components and title photography                                                                                                                                    |
| [windows-and-buttons.md](windows-and-buttons.md) | How questions, windows and pairs of buttons work: order, words, closing, focus, touch. **Consult before adding a window or a question.**                                                               |
| [architecture.md](architecture.md)               | How the parts fit together (the engine, 3D Broadcast, packages), routes, auto-play scheduler, Manager Mode, notification system, shared logger                                                         |
| [broadcast/](broadcast/architecture.md)          | 3D Broadcast (beta): architecture, requirements tracker, coordination, asset provenance, development log                                                                                               |
| [repo-layout.md](repo-layout.md)                 | Full directory tree, file descriptions, path aliases                                                                                                                                                   |
| [rxdb-persistence.md](rxdb-persistence.md)       | RxDB setup, schema versioning, collections, SaveStore/CustomTeamStore APIs, fingerprints, export/import bundles                                                                                        |
| [seo.md](seo.md)                                 | What search engines and link previews see: titles, descriptions, site maps, structured data                                                                                                            |
| [e2e-testing.md](e2e-testing.md)                 | Playwright projects, E2E helpers, `data-testid` reference, visual snapshots, CI workflows, save fixtures                                                                                               |

**Packages** describe themselves: [`@blipit/broadcast`](../packages/broadcast/README.md), the broadcast presentation layer; [`@blipit/engine`](../packages/engine/README.md), the game engine; [`@blipit/league`](../packages/league/README.md), teams, stats and seasons; [`@blipit/scene3d`](../packages/scene3d/README.md), players, motion, ballpark and cameras; [`@blipit/testing`](../packages/testing/README.md), shared Vitest setup; and the [help site](../help-site/README.md).

**New game engine** (plays every new game): [requirements](../_bmad-output/planning-artifacts/new-engine/prd.md) and [decision log](../_bmad-output/planning-artifacts/new-engine/decision-log.md)

**League Mode planning artifacts** (details from May 2026; order and rules are in the [league PRD](../_bmad-output/planning-artifacts/league-module/prd.md), which wins where they differ):  
[`_bmad-output/planning-artifacts/league-mode-distillate/`](../_bmad-output/planning-artifacts/league-mode-distillate/)

---

For Copilot/AI agent instructions, see [`.github/copilot-instructions.md`](../.github/copilot-instructions.md).  
For contribution guidelines, see [`CONTRIBUTING.md`](../CONTRIBUTING.md).
