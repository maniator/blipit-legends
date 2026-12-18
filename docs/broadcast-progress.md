# 3D Broadcast development log

The [requirements and acceptance checklist](broadcast-acceptance.md) is the authoritative status record. Entries below are observations at earlier revisions.

## December 18 · Gameplay, booth and multitasking

The lead integrated continuous plate appearances, relief and inning movement, PA and booth introductions, matching local speech banks, the weighted spectator rig, fullscreen manager controls and the first floating player. Independent baseball, animation and listening reviewers covered games A–D. The performance reviewer is comparing instance culling strategies. The PiP specialist owns browser transport and the audio specialist is comparing expressive performances. See [game evidence and remaining defects](broadcast-acceptance.md#complete-game-observations).

At 1206c6ef the PiP integration passed the production build and type check. The native Android gate is still open. The earlier desktop run of the manager revision passed 218 focused cases. A separate 28-case Linux browser run reproduced two no-history test failures. The checklist tracks these under QA-05.

Draft [PR #272](https://github.com/maniator/blipit-legends/pull/272), targeting `master`. Keep in draft until visual, audio, architectural, test and hardware acceptance gates are met. This file records verified milestones, not a claim of completion.

## Integration checkpoint · December 18

- Continued on the existing branch. Fixed stale import recovery and Instant drawing pressure, expanded StrictMode parity, corrected scheduling and held presentation, and verified a real installed Chromium PWA offline. [Current evidence](broadcast-qa.md#hardware-and-transport-checkpoint).
- Added replay, free-view controls, responsive field layouts, compact scorebug, accessible manual pitch controls and fullscreen handling. Mobile review exposed a collapsed WebKit league wizard. Fixed it and tested the layout beyond gameplay.
- Tuned day, sunset and night, hooked delivery, receipt and transfer to the rig and reworked equipment, faces and swing contact. Added shared stadium sound, local two-voice calls and reaction timing.
- An independent adversarial reviewer applied the repository BMAD review steps and ran a solo Party Mode pass with Winston, Buck, Sally and John. The recommendation was to block acceptance. A season game could import a different save’s score (corrected in 72cdf5fc). Fielding and throwing speeds were implausible (bdcae7e3). Tracing 704 plays brought the sampled maxima for a fielder and a third-base throw from 19.52 and 62.73 m/s to 8.16 and 34.39 m/s. Gait refinements followed in 1783999e. Full visual review remains open. This was one reviewer using multiple roles. Final independent joint review is pending.
- A new pinch-runner regression caught an occupied base retaining the outgoing ID. The selector and replacement fix passed 64 tests at cfa9464a. New work includes on-field transitions, original organ music, modular spectators and natural dynamic commentary. The [matrix](broadcast-acceptance.md) supersedes earlier status lists.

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

## Broadcast pacing and scorebug milestone

- Separate Classic and 3D speed preferences preserve the existing four slider positions. Realistic Broadcast (default) and Slow use a single presentation lease, not a fixed next-pitch interval. Routine pitches are approximately 3.8 seconds at Realistic, home runs 11 seconds, and double plays 8.5 seconds, followed by a short appropriate rest; actual frame completion and bounded commentary determine advancement. Fast abbreviates and Instant settles.
- The renderer acknowledges outcome and completion independently; the external score, stats, log, stadium display and persistent DOM scorebug hold the pre-play state until the outcome is presented. The canonical game state, RNG, manager decisions and save writes remain untouched. Skip settles the authoritative play and discards current audio. While hidden, a current play settles and future Realistic pitches wait. Pausing cancels pending speech rather than queueing old calls after resume.
- The responsive scorebug reads the projected roster and typed events, including named runners and the active pitcher’s pitch count. Context graphics report factual stats, pitch types, scoring, substitution, inning and final results. Velocity is unavailable in the engine; no fabricated readings. Replay controls are not yet implemented.
- Independent Chromium software-WebGL QA restored the bottom eighth at 3–4 with two named runners, verified exact paused count/score and graphic, skipped a play once, entered 915×412 fullscreen, and played bottom eight through a complete top ninth to final 5–3 at Fast (47.1 seconds, 40 observed DOM transitions, no uncaught errors). 320×568, 390×844, 1280×800, and landscape viewports had no scorebug overflow or overlap with fullscreen; the portrait bug still occupies about 43% of the minimum-sized field and needs further cinematic framing/mobile polish. Device GPU benchmarks and listening quality remain open.
- The scorebug design, typed graphics, pacing architecture, voice cue and visual audits were independently reviewed by cooperating rendering, commentary, simulation, design, and QA agents. See [commentary](broadcast-commentary.md).

## Acceptance gates still open

- [x] Publish integrated playable version. [Automatic branch preview](https://blipit-legends-git-codex-3d-broadcast-maniator.vercel.app) supplied by the existing Vercel GitHub integration; GitHub reported a successful deployment. Direct Vercel management is restricted.
- [x] Document before/after desktop and mobile screenshots and genuine initial silent gameplay recording in [QA evidence](broadcast-qa.md).
- [x] Strict cross-view full-game browser parity for the reproduced Instant-speed seed; broader multi-seed device validation remains open.
- [ ] Broader authored motion coverage, real motion capture where licensed, precise foot placement and close-up visual signoff.
- [x] Typed two-announcer commentary and single-play reveal/cue coordination, with deterministic full-game and scheduler regressions.
- [x] Persistent accessible scorebug, contextual cards, separate presentation speed settings, natural completion and per-play skip.
- [ ] Professional voice quality and physical-device multi-game listening QA.
- [ ] Comprehensive mobile usability overhaul for game and non-game screens; physical touch and installed PWA validation.
- [ ] Full desktop/mobile regression CI, native installed PWA, real GPU benchmarks and Safari/Firefox/device matrix.
- [ ] Final screenshot/recording comparison, independent acceptance and adversarial reviews, owner review.

See [asset inventory](broadcast-assets.md), [player pipeline](broadcast-player-pipeline.md), and [QA evidence and limits](broadcast-qa.md) for asset and testing details. Software-rendered browser runs are functional/visual diagnostics only, never hardware frame-rate evidence.
