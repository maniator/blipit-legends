# 3D Broadcast development log

Draft [PR #272](https://github.com/maniator/blipit-legends/pull/272), targeting `master`. Keep in draft until visual, audio, architectural, test and hardware acceptance gates are met. This file records verified milestones, not a claim of completion.

## Architecture gate

- Source simulation branches emit typed outcomes with their exact before/after game states. No English announcement parsing. The event observer is separate from persisted game state and does not consume the simulation RNG.
- Classic ball motion and Broadcast use the structured events; saved legacy games fall back to their authoritative state until a new event occurs. Read-only roster selectors share lineup, defensive position and handedness resolution.
- Projection, trajectory, appearance, camera, animation and sound timing remain presentation-only. New presenters must not dispatch simulation commands or infer outcomes from log wording.
- Regression probes run three complete seeded games, including custom rosters, shifts, substitutions, steals, bunts and intentional walks, against pre-feature master. The original state/log/RNG fingerprints are `3324dd60`, `5d595a8f`, and `7745f6a6`. Reworded narration does not change projected plays.
- Browser QA found a separate Classic-versus-Classic divergence at Instant speed with the same seed. Keep the strict cross-mode end-to-end test; investigate global RNG and React dispatch scheduling separately. Reducer parity alone does not certify runtime parity.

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

- [ ] Publish integrated playable version and verify interactive preview deployment.
- [ ] Strict cross-view full-game browser parity, including Instant speed and incident regression.
- [ ] Broader authored motion coverage, real motion capture where licensed, precise foot placement and close-up visual signoff.
- [ ] Commentary talent/voice quality, factual two-announcer design, cue synchronization, multi-game listening QA.
- [ ] Full desktop/mobile regression CI, native installed PWA, real GPU benchmarks and Safari/Firefox/device matrix.
- [ ] Final screenshot/recording comparison, independent acceptance and adversarial reviews, owner review.

See [asset inventory](broadcast-assets.md), [player pipeline](broadcast-player-pipeline.md), and [QA evidence and limits](broadcast-qa.md) for asset and testing details. Software-rendered browser runs are functional/visual diagnostics only, never hardware frame-rate evidence.
