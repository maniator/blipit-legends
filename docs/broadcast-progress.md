# 3D Broadcast development log

Draft [PR #272](https://github.com/maniator/blipit-legends/pull/272), targeting `master`. Keep in draft until visual, audio, architectural, test and hardware acceptance gates are met. This file records verified milestones, not a claim of completion.

## Architecture gate

- Source simulation branches emit typed outcomes with their exact before/after game states. No English announcement parsing. The event observer is separate from persisted game state and does not consume the simulation RNG.
- Classic ball motion and Broadcast use the structured events; saved legacy games fall back to their authoritative state until a new event occurs. Read-only roster selectors share lineup, defensive position and handedness resolution.
- Projection, trajectory, appearance, camera, animation and sound timing remain presentation-only. New presenters must not dispatch simulation commands or infer outcomes from log wording.
- Regression probes run three complete seeded games, including custom rosters, shifts, substitutions, steals, bunts and intentional walks, against pre-feature master. The original state/log/RNG fingerprints are `3324dd60`, `5d595a8f`, and `7745f6a6`. Reworded narration does not change projected plays.
- Browser QA reproduced a pre-existing Classic-versus-Classic divergence on pristine master at Instant speed. The simulation now executes each command and log reduction exactly once outside React render, publishes a bounded ordered event batch, and yields timer ticks until the prior state is published. Three independent full browser games (Classic A, Classic B, Broadcast) now match all 280 chronological log entries, final score 2–1 and hits 6–6 for the regression seed. Exact log SHA-256: `ef2da7261b11c03d429b7bc4af884704c8e560bdb3b3bfc1c71f55cac86cee97`. This result covers that reproduced seed, not all devices or every seed.
- Independent adversarial review compared 19,465 reducer transitions including 30 full games against pristine master, with identical state, log, RNG and persisted action payload hashes. Four StrictMode in-memory save/resume probes passed. Review found and corrected transient pitch metadata leaking into event payload, lost batched management events, stale Classic animation on remount, 3D empty-base throw catches and anonymous runner position/appearance discontinuities. The existing same-tick AI substitution odds still use the pre-substitution matchup, intentionally preserving master seeded rules.

## Integrated development and independent review

| Workstream                                     | Responsibility and evidence                                                                                                           |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Lead integration / product                     | Requirements, architecture gate, branch and draft milestones, UI preferences, service worker and build integration.                   |
| Simulation (Buck / John / Amelia perspectives) | Source-branch events, presentation model, Classic integration, seeded and narration-independence tests.                               |
| Architecture and graphics (Winston)            | Three.js boundary, camera director, playback, lifecycle, quality presets, independent master parity probe.                            |
| Characters                                     | CC0 MakeHuman-derived anatomical rig, textured uniforms, equipment, deterministic appearance, skeletal poses and independent screens. |
| Stadium                                        | Original regulation geometry, CC0 surface photography, seated human geometry, instancing, material lighting and LOD.                  |
| Assets and audio (Mary / Paige)                | License provenance, CC0 audio, audio mixer and independent accessibility/performance review.                                          |
| QA (John / Sally perspectives)                 | Browser end-to-end tests, offline and capability failure checks, game logs, independent screenshots and video, mobile findings.       |

The repository's AGENTS.md, architecture, style guide, project context, BMAD personas, party-mode and code-review guidance informed the work. These perspectives were carried out by cooperating agents, not claimed as an execution of a separate native BMAD runtime. The independent critiques led to replacing the initial text-derived renderer adapter, tightening cameras and character grip, and improving stadium crowd geometry. Future reviews must explicitly check for presentation-to-simulation coupling, duplicate authority, asset licensing and resource lifetimes.

## Acceptance gates still open

- [x] Publish integrated playable version. [Automatic branch preview](https://blipit-legends-git-codex-3d-broadcast-maniator.vercel.app) supplied by the existing Vercel GitHub integration; GitHub reported a successful deployment. Direct Vercel management is restricted.
- [x] Document before/after desktop and mobile screenshots and genuine initial silent gameplay recording in [QA evidence](broadcast-qa.md).
- [x] Strict cross-view full-game browser parity for the reproduced Instant-speed seed; broader multi-seed device validation remains open.
- [ ] Broader authored motion coverage, real motion capture where licensed, precise foot placement and close-up visual signoff.
- [ ] Commentary talent/voice quality, factual two-announcer design, cue synchronization, multi-game listening QA.
- [ ] Full desktop/mobile regression CI, native installed PWA, real GPU benchmarks and Safari/Firefox/device matrix.
- [ ] Final screenshot/recording comparison, independent acceptance and adversarial reviews, owner review.

See [asset inventory](broadcast-assets.md), [player pipeline](broadcast-player-pipeline.md), and [QA evidence and limits](broadcast-qa.md) for asset and testing details. Software-rendered browser runs are functional/visual diagnostics only, never hardware frame-rate evidence.
