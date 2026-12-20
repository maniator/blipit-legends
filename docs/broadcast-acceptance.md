# PR #272 requirements and acceptance checklist

[Draft and dashboard](https://github.com/maniator/blipit-legends/pull/272) · [Branch preview](https://blipit-legends-git-codex-3d-broadcast-maniator.vercel.app) · [Development history](broadcast-progress.md) · [QA evidence](broadcast-qa.md)

This is the single status record. The numbered sources refer to takeover sections 1–35 and consolidated follow-up F1–F8. The three copies of the follow-up are identical. The comprehensive animation brief is numbered A1–A12. A1–2 and A12 also apply to PR and QA. A3–4 apply to SYNC and ART, A5 to PIT, A6 to BAT and AB, A7 to DEF, A8 to RUN, A9 to FAN, MIC, SND, ORG and AIR, A10 to MGR, PIP, PWA and UX, and A11 to QA and GPU. Later owner requests are included in the relevant workstreams. Use the stable ID to report or reopen a finding. Each section names the responsible workstream. Its evidence link supplies the relevant commits, implementation, automated checks and manual observations for that row. Evidence is scoped to the stated revision and environment. Unrecorded checks are pending.

**P0** gates review. **P1** is required follow-through. **Not Started** means there is no implementation or trial yet. **In Progress** includes failed checks and open investigations. **Implemented** means code exists and the stated acceptance test is still open. **Verified** means the specific criterion was observed in its stated scope. **Blocked** identifies a concrete dependency. **Accepted** requires the owner's decision. A working test or browser emulation cannot establish subjective or physical-device acceptance.

Update affected rows and evidence when publishing a milestone. Use `node scripts/report-broadcast-acceptance.mjs` to check references and refresh the counts in the PR description. Reopen a verified row if later evidence contradicts it.

## Workstreams

- [PR · Integration and BMAD](#pr)
- [SIM · Simulation and playback](#sim)
- [MGR · Manager Mode](#mgr)
- [PIP · Floating broadcast](#pip)
- [ART · Character modeling](#art)
- [PIT · Pitching and animation](#pit)
- [AIR · Ball flight, graphics and camera](#air)
- [AB · Player transitions and traditions](#ab)
- [FAN · Stadium and crowd](#fan)
- [MIC · Broadcast writing and performance](#mic)
- [SND · Stadium audio](#snd)
- [GPU · Graphics and performance](#gpu)
- [PWA · Offline and resilience](#pwa)
- [UX · Mobile, design and accessibility](#ux)
- [QA · Regression and release](#qa)
- [BAT · Batting biomechanics](#bat)
- [DEF · Infield and outfield defense](#def)
- [SYNC · Animation architecture](#sync)
- [RUN · Baserunning and steals](#run)
- [ORG · Ballpark organ](#org)
- [IDLE · Between-pitch behavior](#idle)

## PR

**Integration and BMAD** · 1–5, 26–29, 34–35, F7–F8

<!-- prettier-ignore -->
| ID | Priority | Status | Acceptance test | Evidence | Remaining work or constraint |
|---|---|---|---|---|---|
| PR-01 | P0 | Verified | Keep the original draft, master base, branch and commit history with one integrator. No competing implementation, force push, merge or production release. | [Handoff](#record-handoff) | Preserve on every push. |
| PR-02 | P0 | Verified | Read both specifications, repository guidance, workflows, previous evidence, diff, review threads and failing runs before choosing changes. | [Handoff](#record-handoff) | Repeat for new feedback. |
| PR-03 | P0 | Verified | Reproduce handoff defects and distinguish regressions from master behavior using isolated builds. | [Handoff](#record-handoff) | Recheck new defects individually. |
| PR-04 | P1 | In Progress | Use highest available effort and parallel owners with separate file responsibilities, independent critics and actual BMAD workflows. | [Review](#record-review) | Finish role and evidence audit. |
| PR-05 | P0 | In Progress | Review the entire diff for module boundaries, naming, TypeScript, React hooks, state, theme, selector reuse, storage, assets and dependency isolation. | [Review](#record-review) | Repeat on integrated head. |
| PR-06 | P0 | In Progress | Verify lifecycle cleanup, security, privacy, input handling, stale async work, migrations, dead files, debug output and bundle impact. | [Review](#record-review) | Recheck PiP, voice and cache code. |
| PR-07 | P1 | In Progress | Push scoped, independently testable commits, update this register and PR dashboard, preserve the preview and publish playable examples. | [Handoff](#record-handoff) | Reconcile each milestone and preview revision. |
| PR-08 | P0 | Verified | Resolve the import review thread and verify fallback when a lazy viewer chunk fails. | [Handoff](#record-handoff) | Watch for new threads. |
| PR-09 | P0 | In Progress | Cross-check this register against all original sections, follow-ups and owner additions. Require a named independent reviewer for each acceptance pass. | [Review](#record-review) | Cross-workstream audit pending. |
| PR-10 | P0 | Not Started | Run final Party Mode with product, architecture, development, baseball, design, sound, animation, performance, security, licensing and independent QA. Record disagreements and retest fixes. | [Review](#record-review) | Wait for integrated evidence. |
| PR-11 | P0 | Not Started | Obtain the owner's explicit decision after independent acceptance, green checks and known limitations. Keep PR draft pending that decision. | [Review](#record-review) | Owner gate. |

## SIM

**Simulation and playback** · 6–7, 17, 24, 29–30, 34, F4/F7

<!-- prettier-ignore -->
| ID | Priority | Status | Acceptance test | Evidence | Remaining work or constraint |
|---|---|---|---|---|---|
| SIM-01 | P0 | Verified | Only game actions decide pitch type and result, contact, catches, outs, scoring, steals, advancement, lineup, positions and substitutions. | [Authority](#record-authority) | Keep parity tests on future changes. |
| SIM-02 | P0 | Verified | Map typed events to player identities, runner paths, defense, substitutions, manager decisions, inning and game boundaries without parsing narration. | [Authority](#record-authority) | Recheck uncommon batches. |
| SIM-03 | P0 | Verified | Prove cameras, character variation, environment and speech do not advance game RNG. Compare complete seeded command and log sequences in both modes. | [Authority](#record-authority) | An independent comparison matched every command, cursor and log entry in two complete browser games. Keep regression coverage on future dispatch changes. |
| SIM-04 | P0 | Verified | Keep player appearance, team, custom lineup, batting order and roster identity stable across seasons, save reloads, substitutions and switches. | [Authority](#record-authority) | Custom lineup order, long names, identities, appearance and roster changes matched across exhibition, two mixed seasons and restore. |
| SIM-05 | P0 | Verified | Start a normal exhibition and discover Classic and 3D with onboarding. Persist view, quality, audio and independent Classic and 3D speeds. First 3D start uses Realistic. | [Modes](#record-modes) | Cold desktop and touch profiles passed both Help entry points, first use, settings persistence and route return. |
| SIM-06 | P0 | Verified | Load default Classic without Three.js, GLBs or neural initialization. Preserve opt-in voices and fall back safely on rendering failure. | [Modes](#record-modes) | Cold Classic and native PiP fetched no Three.js, GLBs or neural worker. Switching to 3D fetched Three.js and three GLBs. Voice opt-in and render fallback tests passed. |
| SIM-07 | P0 | Verified | League, exhibition, custom and generated teams can change views mid-play, paused and at game over without double dispatch or state loss. | [Modes](#record-modes) | Paired spectator and managed games matched through live, paused, decision and final switches in exhibitions and seasons. |
| SIM-08 | P0 | Verified | Release a single presentation lease on the rendered result. Keep score, stats, logs, graphics, calls and celebrations behind the result cue. | [Timing](#record-timing) | Audit new PiP and transition paths. |
| SIM-09 | P0 | Verified | Use event-specific timing, between-pitch rests, plate changes and half-inning breaks. Wait for natural completion at Realistic. | [Timing](#record-timing) | Whole Realistic game timed without skipping. All 219 presentations finished naturally through the seventh, a home run, lineup changes and final. |
| SIM-10 | P0 | Verified | Verify manual pitch, pause, resume, autoplay, shortcuts, skip, rapid changes and repeated inputs at every speed. | [Timing](#record-timing) | Independent transport checks passed all eight speed and view combinations, keyboard controls, replay of rapid inputs, manager prompts and inline PiP. |
| SIM-11 | P0 | Verified | At accelerated speeds shorten nonessential material, keep significant calls, bound queues and deliver all canonical events. | [Timing](#record-timing) | Fast preserved all 269 commands in order and all 84 eligible calls. Queue peaked at one. No speech errors. |
| SIM-12 | P0 | Verified | Instant coalesces draws and completes under contention without waiting on speech or animation. | [Timing](#record-timing) | Repeat full shard under load. |
| SIM-13 | P0 | Verified | Hidden tabs, slow GPU, failed or aborted loads, context loss, navigation, restored saves and end states leave no stuck lease or stale cues. | [Timing](#record-timing) | Passed loss, stalled rendering, delayed imports, hidden tab, process suspension, restore and floating output. Device sleep remains a platform check. |
| SIM-14 | P0 | Verified | Keep final score, game statistics, career records, saved progress, seeded event history and alerts consistent across restore. | [Authority](#record-authority) | Direct and cold-restored games matched 396 saved actions, 482 log entries, RNG and stats. Prompt, answer, replacement and stale-alert exports passed independently. |
| SIM-15 | P0 | Verified | Ensure setup validation, league headless games and other routes cannot steal the live random cursor or overwrite a running game. | [Authority](#record-authority) | The same field, cursor, next commands and final result survived setup rejection and a league day. An interrupted fixture also returned the original stream. |

## MGR

**Manager Mode** · 6, 17, 23–25, 30, F3/F7 and manager request

<!-- prettier-ignore -->
| ID | Priority | Status | Acceptance test | Evidence | Remaining work or constraint |
|---|---|---|---|---|---|
| MGR-01 | P0 | Verified | Render the existing manager decision controls in 3D, including native fullscreen, with no forced exit or view change. | [Manager](#record-manager) | Twelve innings in native fullscreen. Protect worked by keyboard at 568 × 320. |
| MGR-02 | P0 | Verified | Hold autoplay and block manual advance for every outstanding decision. No hidden, inert, offscreen, clipped or dialog-covered countdown expiry. | [Manager](#record-manager) | 528 decisions. Clipped, covered and off-route prompts held through the waits. |
| MGR-03 | P0 | Verified | Respond to steals, sacrifice bunts, intentional walks and combined steal or walk prompts with the existing rules. | [Manager](#record-manager) | Steal, bunt, walk and all three combined choices matched the reducer. |
| MGR-04 | P0 | Verified | Choose take or swing at 3–0, protect or normal at 0–2, deploy or decline a shift and skip explicitly. | [Manager](#record-manager) | Both branches at 3–0 and 0–2, shifts and explicit skips exercised. |
| MGR-05 | P0 | Verified | Open team and strategy controls, threshold tuning, lineup and bullpen while fullscreen. Restore pause state on close. | [Manager](#record-manager) | All seven compact Close targets passed. Pausing and return preserved. |
| MGR-06 | P0 | Verified | Replace pitchers, pinch hit, substitute a runner on base, change fielders and honor eligibility, fatigue, no reentry and slot identity. | [Manager](#record-manager) | Live bench, battery, runner and field changes plus eligibility regressions. |
| MGR-07 | P0 | Verified | Show the resulting bullpen, player routes, graphics and relevant booth call without making new decisions. | [Changes](#record-changes) | Routes and graphics reviewed. Native voice timing logged separately from the recording. |
| MGR-08 | P0 | Verified | Preserve pending input across Classic, 3D, fullscreen, PiP, away routes and saves. Do not expose private controls for league spectators. | [Manager](#record-manager) | Direct, away and reload paths retained ownership and the selected hitter. League spectators remained gated. |
| MGR-09 | P0 | Verified | Deliver actionable notifications when allowed. Reject stale pitch, game or decision actions. Offer return to visible controls otherwise. | [Manager](#record-manager) | Chrome worker routing and action handling passed with simulated delivery. Physical notification surfaces remain a device check. |
| MGR-10 | P0 | Verified | Play complete managed games on desktop and phone layouts at every speed, including resume, fullscreen and mode changes. Regressions block release. | [Manager](#record-manager) | All 16 complete browser games plus four Home or reload games passed. Phone results use Chrome touch emulation. Hardware and installed-app lifecycle remain separate. |
| MGR-11 | P0 | Verified | After enabling or disabling Manager Mode mid-game, restore the selected side, strategy, threshold and pending prompt on resume. Do not advance while waiting. | [Manager](#record-manager) | Power and 81 persisted on immediate hard reload with Manager Mode on and off. Team 0 restored. |
| MGR-12 | P0 | Verified | Changing view or fullscreen must keep the selected bench player and decision focus. Maintain access to the bottom toolbar in compact landscape. | [Manager](#record-manager) | Selection, focus and toolbar survived both rotations and view changes. |
| MGR-13 | P0 | Verified | Make the same decisions at the same pitch in Normal and Instant in both modes. A pending manager action must precede the next pitch even after a pinch hitter or change of sides. | [Manager](#record-manager) | 460 log entries and 33 choices matched across complete games. |
| MGR-14 | P0 | Verified | Offer the next eligible prompt at a fresh 0–0 after a first-pitch out, automatic walk or change of sides. Retire only the answered decision. | [Manager](#record-manager) | Fresh counts after outs, walks, side changes and restored answers passed. |
| MGR-15 | P0 | Verified | Restore the selected candidate and prevent a previously answered prompt from reopening on a save or Home → Resume. | [Manager](#record-manager) | After a shared shift only one event survived. A stale window paused and retired its prompt. A cold load and an explicit Load agreed. |
| MGR-16 | P0 | Verified | Show the current defensive assignment and occupied base for each active substitution target. Keep eligible bench and bullpen choices on roster refresh. | [Manager](#record-manager) | Occupied bases, current positions and eligible options survived roster changes. |
| MGR-17 | P0 | Verified | A pinch runner must not answer an unrelated pinch-hit request. Remove consumed options, preserve the chosen eligible player and recompute any pending steal percentage only from the existing formula. | [Manager](#record-manager) | Same pitch and selected bench player preserved. Steal chance changed from 77 to 78 as expected. |
| MGR-18 | P0 | Verified | Allow an eligible substitution while another decision is pending in fullscreen. Hold the pitch, preserve the prompt, and return focus after closing Manage. | [Manager](#record-manager) | Scoped to Windows Chrome 158. All 66 returns across two complete Instant games held focus. Decision and substitution restore passed on five viewport profiles. |
| MGR-19 | P0 | Verified | Read the selected pinch hitter on mouse and touch in Classic and fullscreen 3D at 4.5 to 1 contrast or better. | [Manager](#record-manager) | Measured 15.3 to 1 with desktop and touch Chrome. Linux Playwright covers the six configured profiles. |
| MGR-20 | P0 | Verified | On restore of a defensive shift, preserve the panel. Send one correctly scoped request to the service worker only for a hidden, permitted prompt. Respect the browser action limit and explain omitted choices. | [Manager](#record-manager) | Six Chromium checks passed on desktop and two emulated Pixel profiles with controlled permission and visibility. OS delivery and physical interaction remain open. |

## PIP

**Floating broadcast** · 17, 20–23, 30–31 and PiP requests

<!-- prettier-ignore -->
| ID | Priority | Status | Acceptance test | Evidence | Remaining work or constraint |
|---|---|---|---|---|---|
| PIP-01 | P0 | In Progress | Prioritize native video PiP on Android Chrome. Capture live 3D WebGL before buffer discard and draw the live Classic field into the same video path. | [Floating](#record-floating) | Desktop Chrome with Pixel 7 emulation now selects native video with both APIs available. Actual Android lifecycle and OS controls remain open. |
| PIP-02 | P1 | In Progress | Compare Document PiP and video on supported browsers. Offer a labeled in-app player when external windows are unavailable or denied. | [Floating](#record-floating) | Recovered paused frames in both fallback directions in Chrome. Check mobile OS and installed-app behavior. |
| PIP-03 | P0 | In Progress | Keep score, teams, inning half, occupied bases, count, outs, replay state and pending manager alert legible on the floating frame. | [Floating](#record-floating) | Retested 320 px names, score, full bases and manager prompt. Inspect real device scaling and screen reader access. |
| PIP-04 | P0 | In Progress | Follow the visible presentation on one active clock. Keep booth, PA, crowd and effects in sync without duplicate renderers, audio, events or simulation. | [Floating](#record-floating) | Check background stalls and transitions. |
| PIP-05 | P1 | In Progress | Expose pause, resume, mute and return where possible. Respect platform media controls and preserve original volume and speed. | [Floating](#record-floating) | Desktop native interruption and explicit resume retested. Check hardware controls, mute and return on other platforms. |
| PIP-06 | P1 | In Progress | Adapt camera, aspect, pixel cost and draw rate to the smaller field. Restore full quality on return. | [Floating](#record-floating) | Chrome emulation now fills the landscape field without a second renderer. Check real hardware cost and thermal throttling. |
| PIP-07 | P0 | In Progress | Keep one mounted game while switching modes and routes. Preserve timers, focus, manager prompts and game state when returning. | [Floating](#record-floating) | Windows native Document PiP held the original pending game during Stats and League navigation. Test game replacement, installed apps and mobile OS PiP. |
| PIP-08 | P0 | In Progress | Recover from minimizing, interruption, suspension, close or reload at the last durable state. Repeatedly open and close PiP without leaking tracks, pinned surfaces or handlers. Explain source termination. | [Floating](#record-floating) | Source closure, interrupted video, resume and replay rechecked in Chrome. OS discard during an unfinished write remains unproven. |
| PIP-09 | P0 | Blocked | On physical Pixel Chrome, return Home, open another app, watch advancing plays with uninterrupted sound and return to the exact live game. | [Devices](#record-devices) | No physical device connection in this pass. |
| PIP-10 | P0 | Blocked | Measure physical Pixel power use, battery drain, warmth and sustained motion against foreground under equivalent play conditions. | [Devices](#record-devices) | Device power measurements unavailable. |
| PIP-11 | P1 | In Progress | Independently compare desktop Chromium, other desktop engines, Android, iOS and installed PWA support. Document limitations separately from fallback. | [Floating](#record-floating) | Do not promote emulation to device acceptance. |
| PIP-12 | P0 | Verified | Classic floating fallback advances on a second route and returns. A denied native request stops the unused capture tracks. | [Floating](#record-floating) | Scoped to the tested browser profiles. Native OS entry remains separate. |
| PIP-13 | P0 | Implemented | A transport pause and restart must not override a game already paused by the user. Resume a playing game through the original media session only. | [Floating](#record-floating) | Desktop Chrome retested. Recheck on a physical device, during a pending decision and after re-entry. |

## ART

**Character modeling** · 8–10, 18–19, 32, F4 and anatomy requests

<!-- prettier-ignore -->
| ID | Priority | Status | Acceptance test | Evidence | Remaining work or constraint |
|---|---|---|---|---|---|
| ART-01 | P0 | Implemented | Render skinned, textured 3D humans with distinct faces, eyes, hair, skin, body builds and heights in close and wide views. | [Players](#record-players) | Independent face and silhouette review. |
| ART-02 | P1 | Implemented | Show roster-specific names, numbers, home and visitor colors and jersey and trouser detail on generated and custom teams across seasons. | [Players](#record-players) | Compare alternate uniforms and customization. |
| ART-03 | P0 | Implemented | Caps, helmets, cleats, gloves, masks, pads, bats and umpire gear stay attached in both hands and camera directions. | [Players](#record-players) | Check occlusion, contact and grip. |
| ART-04 | P0 | In Progress | Review shoulder, elbow, wrist, hip, knee and ankle topology, normal continuity, skin weighting, muscles and cloth through extreme poses. | [Players](#record-players) | Eliminate angular limbs in delivery and swing. |
| ART-05 | P1 | In Progress | Generate varied MPFB2 and CharMorph characters, measure creation time, joint sections, rig size and triangles. Compare matched bent poses visually. | [Rig](#record-rig) | Record reproducible benchmarks and distribution decision. |
| ART-06 | P1 | In Progress | Compare native Three.js skeleton, mixer, blend and retarget on the actual athlete with Quaternius and cleared motion capture. Check slipping, grip, clipping, time and backward seek. | [Rig](#record-rig) | Review upper-body hybrid in gameplay. |
| ART-07 | P0 | In Progress | Prototype licensed baseball motion, verify source rights and compare delivery phases against actual pitching footage. Preserve deterministic sampling. | [Pitch](#record-pitch) | Measure two pitch captures and review references. |
| ART-08 | P1 | In Progress | Retain reproducible build settings, tools, topology, rig mapping, compression, optimization and license trail for each adopted asset. | [Assets](#record-assets) | Update inventory for new prototypes. |
| ART-09 | P0 | In Progress | Independent wide and close gameplay views show believable people, uniforms, batting and fielding gloves and equipment without mannequin poses or placeholders. | [Players](#record-players) | Review live motion and identity across seasons. |

## PIT

**Pitching and animation** · 9–11, 30, 32, F4 and pitching request

<!-- prettier-ignore -->
| ID | Priority | Status | Acceptance test | Evidence | Remaining work or constraint |
|---|---|---|---|---|---|
| PIT-01 | P0 | Verified | Choose windup or shorter stretch from the actual baserunner situation. Vary load, arm slot and rhythm by stable pitcher identity and handedness. | [Pitch](#record-pitch) | Independent center-field and side film confirmed both hands in windup and stretch. Eight identity rhythms and real runner selection tested. |
| PIT-02 | P0 | Verified | Maintain balance through leg lift, back-leg load, hip lead and shoulder separation. Transfer weight into a powerful forward stride. | [Pitch](#record-pitch) | Wynn and Sanchez show load, hip lead, stride and uninterrupted weight transfer in both deliveries. |
| PIT-03 | P0 | Verified | Keep the pivot cleat supported and stride foot planted through acceleration with no hopping or sliding. | [Pitch](#record-pitch) | The front ankle stayed planted from 120 ms before release through plate crossing. Rear studs were 35–37 mm high at release. |
| PIT-04 | P0 | Verified | Track natural elbow, shoulder and wrist acceleration into a single exact ball release. Mirror both sides without detachment or hyperextension. | [Pitch](#record-pitch) | Independent recheck cleared the high-elbow circle on 12 matched angles and four live deliveries. See Pitch for the remaining cadence and recovery caveats. |
| PIT-05 | P0 | Verified | Continue torso rotation and arm travel across the body. Swing the rear leg through, recover and field the next ball without a pose snap. | [Pitch](#record-pitch) | Return and reset retested after a 230 mm wrist jump. Both wrists now stay within 5 mm across the idle switch. Two comebackers passed. Recovery is still brisker than the comparison film. |
| PIT-06 | P0 | Verified | Keep windup, delivery and pitch flight at real-time speed at Realistic and Slow. Add extra time between plays. Only explicit replay uses slow motion. | [Timing](#record-timing) | Matched live fastballs took 1.520 and 1.528 s. Two later rests gained about 2.5 s. Foul recovery was almost unchanged. |
| PIT-07 | P0 | Verified | Deliver before and after motion from multiple angles, compare with real pitching footage and obtain independent baseball and animation review. | [Pitch](#record-pitch) | New before and after comparison at full and one-third speed from center field, the side and home plate. Independent reviewer checked both arms against real pitching footage and an uncut broadcast. |
| PIT-08 | P0 | Implemented | Show preparatory batting stance, stride, take, check, swing, exact bat contact and through-swing for both handedness variants. | [Field](#record-field) | Inspect slow-motion bat contact and wrists. |
| PIT-09 | P0 | In Progress | Give runners leads, turns, natural walk and sprint, steal and slide with ground contact and appropriate braking. | [Field](#record-field) | Live first-base touch confirmed in frames 194–199. Verify corner routing, both slides and recovery at more speeds. |
| PIT-10 | P0 | In Progress | Field grounders, jump, dive, catch, recover, transfer, throw and tag in sequence with hands, glove and ball aligned. | [Field](#record-field) | The moving high catches and the turn into the relay passed review. Continue through the full throw, low diving catches and tags. Review glove direction as well as contact. |
| PIT-11 | P0 | Verified | Catcher tracks the actual pitch to the receiving pocket. Keep mitt, forearm and body continuous through close and wide shots. | [Receive](#record-receive) | Both hands tracked the receive and return. Independent review checked the low curve and 79 ordinary plays. Wrist steps across six resting handoffs stayed below 1 mm. |
| PIT-12 | P0 | Verified | Block low pitches, absorb the catch, transfer to throwing hand and return to mound or throw to a base. No floating or clipping ball. | [Receive](#record-receive) | All 304 transfers past the bat and helmet cleared on retest. Both angles of the throw to third and the live steals were reviewed. |
| PIT-13 | P0 | Verified | Umpire signals the actual call after reception with natural timing, then resets. No premature third strike or truncated inning-ending catch. | [Receive](#record-receive) | Independent full-speed review confirmed the hand closes for strikes after the catch and resets before both third-out cuts. Fouls retain two open hands. |
| PIT-14 | P1 | In Progress | Vary ready posture, idle motion, position shifts, celebrations and transitions without frozen clones or player and equipment intersections. | [Field](#record-field) | First-base overlap on the Alvarez walk-off and Reed tie is fixed. Matched films and posed-geometry checks passed. Review remaining upright defenders, glove clearance and bench handoffs in a full inning. |
| PIT-15 | P0 | Verified | Reach the mitt within 8 mm for both throwing sides and low breaking pitches across stable game identities. Keep the pitch and count authoritative. | [Receive](#record-receive) | The same 11.03 mm miss was reproduced on both OSes. All 34 targeted tests now pass on both including the pitch-location assertions. |

## AIR

**Ball flight, graphics and camera** · 11–13, 17, 23, 30–32, F4

<!-- prettier-ignore -->
| ID | Priority | Status | Acceptance test | Evidence | Remaining work or constraint |
|---|---|---|---|---|---|
| AIR-01 | P0 | Verified | Fastballs, sliders, curves and changeups have differentiated flight, handed break and timing without deciding the result. | [Pitch](#record-pitch) | Verified mirrored break and distinct arrival times with 1 ms samples and a 25 fps gameplay review. |
| AIR-02 | P0 | Verified | Match ground bounces, line drives, fly balls, popups, fouls and home-run arcs to the canonical outcomes and visible wall. | [Field](#record-field) | Checked 1,472 trajectories and 1,024 roll cases including 320 caroms. Measured the visible wall and nearest poles. |
| AIR-03 | P0 | Verified | Keep continuous possession across catches, throws, assists, tags, returns and close plays. Show the correct runner and out. | [Field](#record-field) | Independent possession and continuity sweep and targeted tests passed for supported events. No canonical fielding error exists to replay. |
| AIR-04 | P0 | Verified | Offer center field, behind plate and pitcher, player close-ups, wide stadium, infield, outfield and baserunner coverage. | [Camera](#record-camera) | All 12 camera modes reached in fullscreen. Independent Chrome footage and framing review. |
| AIR-05 | P0 | Verified | Establish the matchup, track action, use readable cuts and avoid walls, cables, net posts, score overlays and camera whips. | [Camera](#record-camera) | Foul, popup, low-angle and portrait coverage passed. Rechecked all seven crossings after separating the scoring lane. The manual behind-pitcher view crops the near shoulder. |
| AIR-06 | P0 | Verified | Keep the scoring runner and plate in view on singles, doubles, tags and the game-winning run. Hold the final catch before cutting. | [Camera](#record-camera) | All 114 reducer scoring projections, 240 additional homer crossings and 198 flyout guards passed. All seven scoring touches in the paired recording were visible. |
| AIR-07 | P1 | Verified | Support orbit, zoom, pan, free camera, mouse, touch, keyboard, fullscreen and reduced motion. Keep page scroll usable. | [Camera](#record-camera) | Independent desktop and emulated touch checks passed orbit, pan, pinch, keyboard, wheel and scroll. Reduced motion matched Wide. |
| AIR-08 | P0 | Verified | Play the last play and highlights on an independent replay clock, pause, seek, change rate, skip and return with correct historical score and replay label. | [Replay](#record-replay) | Confirmed the historical count and score after 20 scrubs. Pause, half speed, restart, PiP, Classic interruption and the next real pitch passed. |
| AIR-09 | P0 | Verified | Show both team names or abbreviations, colors, scores, inning, half and count with outs on every camera, cut, fullscreen and replay. | [Score](#record-score) | Tested a loaded save and long names in six normal and fullscreen layouts. No blocked detail points or horizontal overflow. Singular score, ball and strike labels passed. |
| AIR-10 | P0 | Verified | Show occupied bases as a diamond, expose all runners accessibly and display the actual pitcher, batter and pitch count. | [Score](#record-score) | Loaded game at 37 pitches retained all three runner identities, batter and pitcher. Long team and player names checked at three viewport sizes. |
| AIR-11 | P0 | Verified | Show supported pitch type, stats, prior appearance, substitutions, scores, homers, inning summaries, replay and final cards. Omit unsupported velocity or history. | [Score](#record-score) | Confirmed a real pinch hitter, earlier batting results, all four pitch families, 322 play graphics, 23 inning recaps and two final cards through a 12th-inning walk-off. |
| AIR-12 | P0 | Verified | Keep the scorebug clear of action and reduce the original 43 percent portrait obstruction without dropping essential information. | [Score](#record-score) | Portrait board used 23.54% of field and board combined with minimum contrast 7.58 to 1. Active decisions regain focus and time holds while Info is open. |
| AIR-13 | P1 | Verified | Show the catch before following the first tag-up stride, then the real run. Stay with the secured ball if every runner holds. | [Camera](#record-camera) | The catch at 44.44 s precedes the cut to Hunt, whose cleat stayed planted until about 44.7 s. The held runner test stayed on the ball. Reviewed at 30 Hz. |

## AB

**Player transitions and traditions** · 10, 13–17, 30, F3/F4 and at-bat continuity

<!-- prettier-ignore -->
| ID | Priority | Status | Acceptance test | Evidence | Remaining work or constraint |
|---|---|---|---|---|---|
| AB-01 | P0 | Verified | Use a reusable event-driven presentation sequence for each ordinary plate change, substitution and half change. Keep identity, uniform, equipment and position throughout. | [Changes](#record-changes) | Checked shared identities and equipment in the transition trace and on film. No duplicates. Route clearance is tracked in AB-07 and AB-09. |
| AB-02 | P0 | Verified | After completed outs, carry the retired hitter to a credible dugout exit before culling. Prevent duplicated batters and visible disappearance. | [Changes](#record-changes) | Both exit directions and third-out cuts reviewed on film. No exposed removal in the camera scan. |
| AB-03 | P0 | Verified | On a hit or walk, take the same batter to the correct base and keep them there until an authoritative move or replacement. | [Changes](#record-changes) | Independent route sweep kept 56 occupied-base handoffs in place, including the hitter reaching on a hit or walk. |
| AB-04 | P0 | Verified | Bring the next hitter from on deck, adjust the helmet, practice, settle and show the following batter preparing with no jump. | [Changes](#record-changes) | Repeated and pinch appearances checked on film, including helmet adjustments, stance and the next warm-up. |
| AB-05 | P1 | Verified | Reset pitcher, catcher, umpire and defense. Show on-deck, base coach and dugout activity, natural camera changes and a timed PA and graphic. | [Changes](#record-changes) | Checked reset, wide and close cuts, bench activity and the PA. The short gap after a long result call correctly suppressed a second introduction. |
| AB-06 | P0 | Verified | Send the departing pitcher to the dugout while the designated reliever leaves the bullpen. Introduce the new matchup on air and on screen. | [Changes](#record-changes) | Both trips and the reliever warm-up were visible. The graphic and native speech callback identified the same player. Voice quality is separate. |
| AB-07 | P0 | Verified | Show pinch hitters entering the box, pinch runners taking the correct bag, replacements and position changes at the correct location. | [Changes](#record-changes) | Both reserve arrivals, loaded SS and 2B exchanges and both shifted outfield routes passed film, uniform, obstruction and separation checks. |
| AB-08 | P0 | Verified | Only stage a mound visit when a structured event specifies it. Never fabricate tactical choices, positions or personnel. | [Changes](#record-changes) | All six fixture changes traced to reducer commands. No mound-visit event exists, so no visit was presented. |
| AB-09 | P0 | Verified | Walk or jog fielders off at the half and route the other team from the bench into position without collisions or team teleportation. | [Changes](#record-changes) | Verified 733 route cases, 160 flyouts and 96 camera cases. Both shifted third outs and a saved flyout cleared the screens and maintained the handoff. |
| AB-10 | P0 | Verified | At Realistic allow the change to finish before another pitch. Abbreviate or skip at higher speeds and invalidate stale cues. | [Timing](#record-timing) | Full and shortened breaks, a skipped stretch and the next live pitch had no stale music or callbacks. |
| AB-11 | P1 | Verified | Stage establishing shots and named introductions before first pitch. Vary entertainment and booth exchanges between innings. | [Tradition](#record-tradition) | Reviewed the named opening, skip during pregame and return from breaks. No stale call after skip. |
| AB-12 | P0 | Verified | Between top and bottom seven only, stand and stretch the crowd, play cleared music, acknowledge it, cut to stands and preparations and display a graphic. | [Tradition](#record-tradition) | The full game showed the graphic, booth, music and stretching after top seven. The shortened fixture also cleared the tune before returning to play. |
| AB-13 | P1 | Verified | Celebrate home runs, change atmosphere in extras and react to a walk-off without anticipating it. | [Tradition](#record-tradition) | Wall and walk-off calls followed the visible result. Extra innings had their own graphic, organ and exchange. |
| AB-14 | P0 | Verified | At final out show planted handshakes and celebrations, final score and player of the game from actual game lines. Stop live ambience after completion. | [Tradition](#record-tradition) | Independent ending review matched the final and player accomplishments to the game lines and checked the stop and handshake tests. |
| AB-15 | P1 | Verified | Use NEXT instead of BAT when the card identifies the incoming player during a departing player’s result. Keep name, status and count consistent. | [Changes](#record-changes) | 161 observed handoffs identified the correct incoming hitter. The recorded grand slam shows the NEXT to BAT change. |
| AB-16 | P1 | Verified | Carry one continuous home-run celebration from the plate touch into the entrance of the next hitter. Clear the catcher and umpire before runners arrive. | [Changes](#record-changes) | Every occupied layout, both clubs and both batting sides cleared the plate before the first touch. The recording shows one continuous celebration. |
| AB-17 | P1 | Verified | Route the exiting player around an occupied on-deck circle and maintain separation from warm-up swings. | [Changes](#record-changes) | Fox and Dale cleared the catcher and the occupied warm-up circle on opposite sides. Inspected both exits frame by frame. |
| AB-18 | P1 | Verified | Leave the discarded bat on the dirt during the home run celebration until the cut to the incoming hitter. Reproduce its position after seeking. | [Changes](#record-changes) | Four rendered bat checks held both endpoints within 1 mm through the cut, including reverse seeks. Confirmed on film. |
| AB-19 | P1 | Verified | Fit a rendered PA introduction into a scoring play changeover and existing rest without delaying the next pitch or interrupting commentary. Cancel on transport changes. | [Booth](#record-booth) | After Shaw scored, the PA introduced Park with room for the new pitch. Timing and transport regressions independently reviewed. |
| AB-20 | P1 | Verified | Stagger postgame gestures and turns by player, with a readable paired handshake and planted feet. Preserve the actual winning roster and end pose across replay. | [Tradition](#record-tradition) | Compared the old unison pose with three distinct staggered pairs and the wide ending in a restored walk-off. Official roles retained. |
| AB-21 | P0 | Verified | Retain the identifiable walk-off scorer with the hitter from plate crossing to the postgame greeting. Preserve the actual identities, helmets, spacing and route speeds. | [Tradition](#record-tradition) | The extended 144-case check now passes. All winning identities, uniforms and greetings retained. The two runners in the six previously failing cases no longer intersect. |

## FAN

**Stadium and crowd** · 8, 12, 16, 18–20, F2 and crowd requests

<!-- prettier-ignore -->
| ID | Priority | Status | Acceptance test | Evidence | Remaining work or constraint |
|---|---|---|---|---|---|
| FAN-01 | P1 | Implemented | Use regulation field dimensions and base distances. Render grass, mowing, dirt, mound, bases, plate, chalk, batters’ and coaches’ boxes. | [Park](#record-park) | Aerial turf overlap corrected. Review chalk, boxes and new parks. |
| FAN-02 | P1 | Implemented | Show warning track, walls, foul poles, dugouts, bullpens, backstop and netting with clear field sightlines. | [Park](#record-park) | Verify camera and player clearance. |
| FAN-03 | P1 | Implemented | Use original signage, accurate stadium scoreboard, stands, chairs, sky, surroundings and believable day, sunset and night lighting. | [Park](#record-park) | Check shadows, exposure and distant views. |
| FAN-04 | P0 | Implemented | Generate different male and female faces, skin tones, hairstyles, facial hair, heights and builds for children, teens, adults and seniors. | [Crowd](#record-crowd) | Judge variety behind home plate. |
| FAN-05 | P1 | Implemented | Fit caps, shades, team jerseys, T-shirts, hoodies, jackets, shorts, jeans and merchandise with distinct garment structure, texture and lighting. | [Crowd](#record-crowd) | Check folds, material response and shadows. |
| FAN-06 | P1 | Implemented | Group families, friends, singles and empty seats naturally. Distinguish home, away and neutral reactions and clothing. | [Crowd](#record-crowd) | Check visible boundaries and repeated designs. |
| FAN-07 | P1 | Implemented | Attach drinks, popcorn, foam fingers, gloves, phones and homemade signs to moving hands. Show eating, drinking, reading and neighbor conversations. | [Crowd](#record-crowd) | Reduce repeated signs and verify grip. |
| FAN-08 | P0 | Implemented | Vary seated posture, gaze, head tracking, gestures, walking, standing, applause, waves, boos and disappointment per person. | [Crowd](#record-crowd) | Check aisle steps and elbow clearance. |
| FAN-09 | P0 | Implemented | Stagger anticipation and reactions by affiliation, significance and person for homers, great catches, close plays and walk-offs. Align with crowd sound and the visible result. | [Crowd](#record-crowd) | Check reversal, replay and pause. |
| FAN-10 | P0 | Implemented | Use continuous weighted knee and elbow loops with thigh, calf and shoulder taper. Retain natural skin, shorts and bent cloth through rise, cheer and return. | [Knees](#record-knees) | Independent close-up footage across body types. |
| FAN-11 | P0 | Implemented | Sit against the cushion and plant standing soles at terrace height with no toe overhang, floating feet or chair penetration. | [Knees](#record-knees) | Stress weight, tilt, age and both detail tiers. |
| FAN-12 | P0 | In Progress | Remove shoulder spikes, fractured hands, exposed skin and disconnected shoes from distant crowd geometry. Avoid abrupt visual boundaries. | [Knees](#record-knees) | Far GLB deformation still visible. |
| FAN-13 | P0 | In Progress | Prioritize detail behind home plate, share animation tracks, batch and cull with deterministic reduced-motion and quality variants. | [Crowd](#record-crowd) | Inspect pitch, wide and close gameplay at all tiers. |
| FAN-14 | P1 | In Progress | Compare native instancing and Three.ez InstancedMesh2 at fixed cameras and moving cuts. Measure CPU, rendered frames, memory, download and visual equality before adoption. | [Rig](#record-rig) | Native selected on desktop. Review mobile hardware and wider park geometry. |
| FAN-15 | P0 | In Progress | Independently inspect full-resolution center-field pitching, premium close and wide moving gameplay with audio. Check silhouettes, props, clothing, reactions, pause, replay, reduced motion and speed changes. | [Crowd](#record-crowd) | Need updated gameplay, including distant spectators. |
| FAN-16 | P1 | In Progress | Demonstrate a second original park can be configured without restructuring the renderer. | [Crowd](#record-crowd) | Document a tested alternative. |

## MIC

**Broadcast writing and performance** · 14–15, 17, 30, F1 and announcer requests

<!-- prettier-ignore -->
| ID | Priority | Status | Acceptance test | Evidence | Remaining work or constraint |
|---|---|---|---|---|---|
| MIC-01 | P0 | Implemented | Introduce the named booth pregame, keep pairings across games and distinguish an American male play-by-play voice from the American analyst and separate PA. | [Booth](#record-booth) | Check all presets and unsupported voices. |
| MIC-02 | P0 | Implemented | Vary name, jersey, position and lineup introductions. Avoid generic batting-order filler, repeated names and invented details. | [Booth](#record-booth) | Independent review heard all ten planned PA introductions in H and I. Audit a full game for variety. |
| MIC-03 | P0 | Implemented | Use actual batting average, homers, RBI, previous at-bats and recent performance when available. Omit unavailable history. | [Booth](#record-booth) | Listen to restored games and unusual rosters. |
| MIC-04 | P0 | Implemented | Introduce relief pitchers with pitching lines, matchup, pitch count and verified streaks. Discuss only real managerial actions. | [Booth](#record-booth) | Managed game and relief listening. |
| MIC-05 | P0 | Verified | Radio conveys inning, score, count, outs, runners, matchup and play without pictures. TV leaves space for visible action. | [Booth](#record-booth) | Independent full-game radio listening review passed. All 17 inning handoffs, both starters, scoring plays and the 2–1 final were clear. On two local-voice retests the 2–0 call finished before the next pitch. Voice matching and brief pops remain under MIC-18. |
| MIC-06 | P1 | In Progress | Give each announcer a consistent viewpoint and delivery. Alternate questions, answers, friendly disagreement, humor and specific analysis without restating the play. | [Booth](#record-booth) | Review conversational relevance. |
| MIC-07 | P1 | In Progress | Refer back to a genuine earlier observation or prediction. Allow longer banter during breaks and pitching changes, yield to important live action. | [Booth](#record-booth) | Verify callbacks, interrupts and natural silence. |
| MIC-08 | P0 | In Progress | Use distinctly performed relaxed routine pitches and outs and surprised or admiring called strikeouts, with natural American emphasis and breaths. | [Voices](#record-voices) | Compare new takes with restrained baseline. |
| MIC-09 | P0 | In Progress | Build suspense only during visible deep flight. Distinguish home runs, grand slams, exceptional defense and disappointment without revealing outcomes early. | [Voices](#record-voices) | After the revised cue a 479–500 ms gap separates the observation and result. Review emotion in complete games. |
| MIC-10 | P0 | In Progress | Scale performance with inning, margin, runners, tying and winning runs, comeback, extras, milestones and walk-offs. Use rivalry or postseason context only when supplied. | [Voices](#record-voices) | Two directed calls now build into the walk-off. Check grand slams, late rallies, extra innings and sustained delivery. |
| MIC-11 | P0 | In Progress | Use expressive neural performances with changes in emphasis, tempo and intonation, conversational hesitation, laughter or silence where appropriate. No artificial shouting or simple gain-only fix. | [Voices](#record-voices) | 57 directed reactions auditioned. In-game selection and complete mixes still under review. |
| MIC-12 | P0 | In Progress | Avoid repeated groundouts, first strikes, consecutive scoring-position prompts and empty scripted exchanges. Rotate terminology without contradicting the game. | [Booth](#record-booth) | Independent listening found useful Hayes and Blake observations. Assess repetition of score and count prompts over a complete game. |
| MIC-13 | P0 | In Progress | Pronounce generated, custom, uncommon and accented player and team names accurately, with usable overrides. | [Voices](#record-voices) | Recheck Cho, Romero, Cruz, Jon and uncommon names. |
| MIC-14 | P0 | Implemented | Offer independent play-by-play and analyst volume, previews, pairing, PA, device voice selection and TV or radio controls. | [Voices](#record-voices) | Check restoration, keyboard and touch. |
| MIC-15 | P1 | Implemented | Compare browser, stock recordings, local synthesis, WASM, WebGPU suitability and hybrid caching. Track licensing, intelligibility, latency, bandwidth, memory and CPU. | [Voices](#record-voices) | WASM tested. Measure expressive alternatives, WebGPU suitability and device power. |
| MIC-16 | P0 | Implemented | Use professional stock audio where reliable. Disclose device fallbacks, including possible network use by system voices. No paid service, imitation, surprise download or text upload by local synthesis. | [Voices](#record-voices) | Audit device speech handoffs. |
| MIC-17 | P0 | Implemented | Prepare only known facts, discard expired lines, synchronize speech to visible outcome and bound queues across pause, skip, replay, manager, mute and mode changes. | [Voices](#record-voices) | Check partial game-over interruption. |
| MIC-18 | P0 | In Progress | No clipped scores, missing walk-off, silent introductions or voice jumps. Verify matching actor before and after dynamic synthesis, even when device audio is outside the recording. | [Voices](#record-voices) | The previous full game retained the selected voices on 360 of 361 turns. Two fresh renders kept both voices on the remaining groundout. Verify the full repeat, forced delays and cold starts. |
| MIC-19 | P0 | In Progress | Independent listeners hear complete TV and radio games, speaker and headphone comparisons, routine calls and high moments. Publish audible samples and limitations. | [Voices](#record-voices) | Physical listening, mobile offline behavior and revised performances pending. |
| MIC-20 | P1 | In Progress | Sustain conversational variety across a season. Use team and season history only where supported by actual data. | [Booth](#record-booth) | Review repeat games for stale callbacks. |
| MIC-21 | P1 | Verified | Use enough remaining walk-up time for a single PA after a live call. Drop it on skip, replacement, hidden broadcast or insufficient time and never hold a pitch. | [Booth](#record-booth) | The shortened Lee Hunt announcement and full Marcus Rivera introduction both finished once. Delayed starts, a prior analyst, skip, hidden tab, pause and replay were tested independently. |
| MIC-22 | P0 | Verified | On a paced home run, deliver the actual hitter, run count and score during the trot. Preserve skip and faster playback timing. | [Booth](#record-booth) | Three live production mixes called Matt Reed, his two-run homer and the 3–3 tie during the trot. Both 12th-inning walk-off recordings also passed. Skip, faster playback, unavailable clips and either mic muted passed independent checks. |
| MIC-23 | P0 | Implemented | Link consecutive steals by the same runner only after the first exchange airs. Use the correct score, outs, runner and side to explain the stakes. | [Booth](#record-booth) | Restored N and 66 tests passed. Spoken energy and alternative pairings remain under review. |
| MIC-24 | P1 | Implemented | Vary inning wrap-ups, leave space between scoreless halves and avoid the extra vowel after the leader in the local voice. | [Booth](#record-booth) | 160 tests passed. Listen to the new lead wording during a full game. |
| MIC-25 | P0 | Implemented | Describe an actual break or a developing hit in time for the ruling. Never call a result before the base, catch, tag or scoring touch. | [Booth](#record-booth) | Independent review confirms the two starts and the dash home. Check less common plays and radio delivery. |
| MIC-26 | P1 | Implemented | Keep intentional walks and other eligible lines in the local voice mix when speech is ready. Measure substitutions of the system voice and missing lines separately. | [Voices](#record-voices) | Eight targeted replays stayed on Web Audio in Chrome. Repeat the uninterrupted game and check device fallback. |
| MIC-27 | P1 | Verified | Recall the sacrifice-fly opportunity only when both speakers finished, the same players and pairing remain, and the official log confirms the play. Speak the complete sentence. | [Booth](#record-booth) | The restored callback and PA both finished. Reviewers still describe the exchange as terse. Conversational quality remains open under MIC-19. |
| MIC-28 | P1 | Verified | Name the actual winning runner in scoring position during a two-out tie in the bottom of the ninth or later. No result or invented identity. | [Booth](#record-booth) | Two listeners heard Kim named at second after strike one and the win only after he scored. Restored ninth with Grant and Tess. |
| MIC-29 | P1 | Implemented | Build excitement from a visible hit through the infield to a dash home in the two local pairings. Preserve the stronger result call. Leave other voices available when a take is missing. | [Voices](#record-voices) | Both local voices auditioned. Live Grant and Tess game reviewed twice. Hear Miles and Dana in a complete game. |
| MIC-30 | P1 | Verified | Call a visible tag-up from third only after a secured fly and a real break toward home. Stay quiet for a hold, two outs or too little remaining time. | [Booth](#record-booth) | Both local calls auditioned. The actual eighth has time for Grant’s observation and then a separate result after crossing. |

## SND

**Stadium audio** · 14–16, 30, F1–F3

<!-- prettier-ignore -->
| ID | Priority | Status | Acceptance test | Evidence | Remaining work or constraint |
|---|---|---|---|---|---|
| SND-01 | P0 | Verified | Share one park mix between Classic and 3D. Preserve settings and avoid duplicated cues when switching, restoring or finishing. | [Audio](#record-audio) | One mixer through Classic, 3D, PiP, resume and final. No duplicate live beds. |
| SND-02 | P0 | Verified | Build anticipation and variable ambience, cheers, applause, groans, celebrations and silence from the observed play, home support and leverage. | [Audio](#record-audio) | Rally, insurance, steal and walk-off reactions independently heard. |
| SND-03 | P0 | Verified | Time bat, mitt, backstop, footsteps, slide, umpire, dugout and PA to the actual event, frame or Classic keyframe. | [Audio](#record-audio) | Live contact, glove, steps and PA reviewed against frames and source clocks. |
| SND-04 | P0 | Verified | Control commentary, ambience, crowd and effects separately with mute, ducking, balanced loudness and clean transitions without clipping or overlap. | [Audio](#record-audio) | Independent full Classic radio and 3D TV listening found balanced transitions, no clipped samples or overlapping speech. Capture clock faults are documented below. |
| SND-05 | P1 | Verified | Use original or redistributable park music. Check the seventh-inning tune, inning breaks, victory and stop behavior. | [Tradition](#record-tradition) | Stretch, victory, inning music and stop behavior checked with source records. |
| SND-06 | P0 | Verified | End looping park sources at the final score including late canvas mount and restored completed saves. Avoid replaying old cues. | [Audio](#record-audio) | Late final mount and restored completed game left no live loop. |
| SND-07 | P1 | Verified | Check camera-relative stereo cues, autoplay restrictions, hidden and resumed playback, replay and speed gating. | [Audio](#record-audio) | Camera pans, autoplay, tab, replay, PiP and speed gates exercised in Chrome. |
| SND-08 | P1 | Verified | Make adjacent steals sound distinct with clean individual footfalls at varied intervals. Leave the umpire and booth intelligible. | [Audio](#record-audio) | Two adjacent steals and a late rally reviewed by ear. |
| SND-09 | P1 | Verified | Sustain the home crowd past a winning run and through the final analyst response without drowning the call or leaving a loop on. | [Audio](#record-audio) | Walk-off cheer extended through the analyst and stopped before suspension. |
| SND-10 | P1 | Verified | Avoid a distracting drop in stadium volume between pitches when commentary falls silent. | [Audio](#record-audio) | No distracting drops during booth silences across either game or the separate ninth-inning recording. |
| SND-11 | P1 | Verified | Let home fans react more strongly to a late tie or lead than to an insurance run, only after the run is visible. | [Audio](#record-audio) | Late tie and insurance sacrifice flies compared at the same settings after the score changed. |
| SND-12 | P1 | Verified | Bring up uncertain crowd anticipation during a visible dash home before the result. No celebration or ruling ahead of contact, no extra mix on skip or replay. | [Audio](#record-audio) | During the final 1.5 s, the eighth gained 3.6 dB and the ninth 4.6 dB in the restored comparison. No result before contact. Classic uses its own event clock. |
| SND-13 | P0 | Verified | Keep crowd and stadium loops continuous through the final delivery. Stop after the presentation and respect pause, speed, skip and manual play. | [Audio](#record-audio) | The previous recording restarted both beds on the last pitch. Confirmed one start per loop and a clean stop in the updated ninth. |

## GPU

**Graphics and performance** · 8, 18–20, 22, 24–25, F6/F7

<!-- prettier-ignore -->
| ID | Priority | Status | Acceptance test | Evidence | Remaining work or constraint |
|---|---|---|---|---|---|
| GPU-01 | P1 | In Progress | Compare Three.js, React Three Fiber, Babylon, WebGL2, WebGPU and alternatives for fidelity, rig support, TS integration, tooling, compatibility, size, mobile, offline and extension cost. | [Render](#record-render) | Recheck choices after new prototypes. |
| GPU-02 | P1 | In Progress | Evaluate physical materials, light probes, environment, reflections, shadow quality, occlusion, tone mapping, AA and post-processing under actual camera conditions. | [Render](#record-render) | Review quality tradeoffs at night. |
| GPU-03 | P1 | Implemented | Check Auto, Low, Medium, High and Ultra resolution, crowd density, geometry, textures, light, shadow, animation and expensive effects with responsive controls. | [Render](#record-render) | AA stays on. Identify fixed and omitted effects, compare effective costs. |
| GPU-04 | P0 | Implemented | Use adaptive resolution, compressed optimized assets, shared materials and geometry, skeletal animation, instancing, culling and LOD without visible gaps or stalls. | [Render](#record-render) | Measure new weight and culling paths. |
| GPU-05 | P0 | In Progress | Target 60 FPS on capable desktop. Report measured frame times, distribution, 1 percent lows, CPU and simulation overhead per speed, hardware and renderer. | [Render](#record-render) | One RTX 3060 headless diagnostic completed. Headed hardware and current revisions pending. |
| GPU-06 | P0 | Blocked | Measure at least 30 FPS on supported mobile hardware with touch response, memory, battery and thermal limits on sustained play. | [Devices](#record-devices) | Physical mobile hardware unavailable. |
| GPU-07 | P0 | In Progress | Measure startup, transferred bytes, draw calls, triangles, texture memory and resource trends over repeated games, replays, detached views and route changes. | [Render](#record-render) | New integrated measurements pending. |
| GPU-08 | P0 | Implemented | Detect capabilities, recover gracefully on context loss, reclaim listeners, workers, GPU resources and audio on abort, unmount and remount. | [Render](#record-render) | Classic fallback or retry on context loss. Repeat stress cases after PiP. |
| GPU-09 | P0 | Implemented | Stop ordinary hidden rendering, bound battery use and only keep one active floating clock when appropriate. | [Render](#record-render) | Check real hidden-tab throttling. |
| GPU-10 | P0 | Implemented | Audit dependencies and assets across models, uniforms, equipment, animation, capture, park, HDR, sounds and voices. Verify author, license, attribution, modifications and GPL-3.0 distribution rights. | [Assets](#record-assets) | New motion and voice rights review. |
| GPU-11 | P0 | Implemented | Exclude ripped content, unauthorized likenesses, trademarked branding, copied parks, unlicensed material and required third-party runtime assets. Keep licensed originals reproducible. | [Assets](#record-assets) | Independent inventory audit. |
| GPU-12 | P0 | In Progress | Compare matched Classic and 3D startup, bytes, simulation CPU, heap, GPU use and input latency at each preset with moving crowds and warm commentary. | [Render](#record-render) | Headless, software and emulated runs are diagnostic only. |

## PWA

**Offline and resilience** · 7, 19–22, 24–25, F1/F6

<!-- prettier-ignore -->
| ID | Priority | Status | Acceptance test | Evidence | Remaining work or constraint |
|---|---|---|---|---|---|
| PWA-01 | P0 | Implemented | Keep startup light. Download 3D progressively with understandable progress and error states. No graphics cost in a Classic-only start. | [Offline](#record-offline) | Check new PiP chunks. |
| PWA-02 | P0 | Verified | In installed Chromium, reuse cached 3D, matching viewer chunks, effects and local clips offline through a complete game. | [Offline](#record-offline) | Refresh after asset changes. |
| PWA-03 | P0 | Implemented | Version and verify downloads, recover interrupted, missing, corrupt or evicted assets, bound caches and offer Classic on offline failure. | [Offline](#record-offline) | Repeat after service worker upgrade. |
| PWA-04 | P0 | Implemented | Play installed speech offline, cancel, retry and remove voice pack without clearing game data or other caches. | [Offline](#record-offline) | Check private browsing and low storage. |
| PWA-05 | P0 | Blocked | Verify installed Android and iOS home-screen launch, orientation, offline play, interruption, restore and platform PiP limitations independently. | [Devices](#record-devices) | No handset connected. |

## UX

**Mobile, design and accessibility** · 7, 21, 23–25, 31, 33–34, F5

<!-- prettier-ignore -->
| ID | Priority | Status | Acceptance test | Evidence | Remaining work or constraint |
|---|---|---|---|---|---|
| UX-01 | P0 | Implemented | Keep field primary, compact controls and collapsible logs, stats and settings. Resolve the original 61 px field and scroll traps on narrow Classic and 3D phones. | [Mobile](#record-mobile) | Repeat beside manager and PiP controls. |
| UX-02 | P0 | Implemented | Verify Home, navigation and game setup, including invalid forms and keyboard, without overflow or clipped submit controls. | [Mobile](#record-mobile) | New user and short-screen recheck. |
| UX-03 | P0 | Implemented | Test manager, league wizard, managed schedule, standings and season completion across portrait, landscape, tablet and desktop. | [Mobile](#record-mobile) | Verify live retained game. |
| UX-04 | P0 | Implemented | Reach all team and roster editor fields, selection dialogs and actions using touch and keyboard. | [Mobile](#record-mobile) | Repeat with long names and virtual keyboard. |
| UX-05 | P0 | In Progress | Check team summary, leaders, player career, innings pitched, ERA, selection and sortable tables with and without imported history. | [Stats](#record-stats) | Career and leader CI failures. |
| UX-06 | P0 | Implemented | Exercise saves, settings, import, export, help, modals and alerts. Keep first and last controls reachable without scroll capture. | [Mobile](#record-mobile) | Repeat small screen journeys. |
| UX-07 | P0 | In Progress | Check accessible targets, hit areas, contrast, focus order, keyboard shortcuts, screen-reader labels and live status. Respect reduced motion. | [Mobile](#record-mobile) | Retest help, save icons and assistive technology. |
| UX-08 | P0 | Implemented | Verify safe areas, dynamic height, rotation, full view, landscape, page panning, pinch and zoom. Prevent unintended horizontal page overflow. | [Mobile](#record-mobile) | Physical device and touch laptop gaps. |
| UX-09 | P0 | In Progress | Review every major journey after feature stabilization with independent design, accessibility and new-player feedback plus before and after images. | [Mobile](#record-mobile) | Whole-app polish remains a release gate. |

## QA

**Regression and release** · 24–29, 33–35, F6–F8

<!-- prettier-ignore -->
| ID | Priority | Status | Acceptance test | Evidence | Remaining work or constraint |
|---|---|---|---|---|---|
| QA-01 | P0 | In Progress | Pass repository formatting, lint, type check and circular-dependency checks on the same release candidate. | [Checks](#record-checks) | 923842bf passed Linux types, browser types, cycles, lint and formatting. Remote CI and lint passed on that revision. Rerun on release candidate. |
| QA-02 | P0 | In Progress | Pass unit, coverage, integration and production build. Include focused regressions for each found defect and all feature areas. | [Checks](#record-checks) | Linux build and all 3,728 tests passed at 923842bf. Await the final release candidate. |
| QA-03 | P0 | In Progress | Pass all Chromium, WebKit, WebGL and league Playwright shards without increasing timeouts or suppressing assertions. Inspect canonical snapshot changes individually. | [Checks](#record-checks) | All jobs passed at a7ede169, including the three formerly failing Chromium shards. Recheck later motion revisions. |
| QA-04 | P0 | In Progress | Verify Instant contention, remount and preferences, manual skip and reveal, saves readiness, manager snapshot stability and final-state audio. | [Checks](#record-checks) | Rerun across CI browser projects. |
| QA-05 | P0 | In Progress | Resolve stale no-history expectations and inconsistent leader or career navigation, including zero saves, pitching tab and retired players. | [Stats](#record-stats) | Zero-history and zero-save rows tested separately. 45 desktop and eight mobile checks passed. Monitor intermittent CI navigation. |
| QA-06 | P0 | In Progress | Resolve Help and save icon target failures by testing actual edges on hover and touch. Ensure adjacent hits never activate the wrong action. | [Mobile](#record-mobile) | 11 desktop, emulated Pixel 7 and iPhone 15 layout and touch checks passed. Continue full matrix. |
| QA-07 | P0 | In Progress | Independent functional testers, baseball fans, new players, sports gamers and broadcast reviewers watch complete games and assess understanding, enjoyment and accuracy. | [Review](#record-review) | Repeat managed, rare, extra-inning and revised games. |
| QA-08 | P0 | In Progress | Independent graphics, animation, design, audio, mobile, accessibility, performance and adversarial architecture reviewers document findings, fixes and retests. | [Review](#record-review) | Integrated build and final sign-off pending. |
| QA-09 | P0 | In Progress | Run Windows and Linux browser tests, Chromium, Firefox and WebKit. Separate emulation, software renderer, native GPU, macOS Safari and unavailable hardware. | [Devices](#record-devices) | Latest browser coverage and native Safari outstanding. |
| QA-10 | P0 | Blocked | Independently verify real Android, iPhone, tablet and touch hardware where available, including prolonged play, battery, headset and speakers. | [Devices](#record-devices) | Physical platforms unavailable in current pass. |
| QA-11 | P0 | In Progress | Publish current before and after footage with synchronized sound, difficult plays, replays and mobile comparisons. Identify reviewer, revision, fixture, seed, browser, device, preset, speed and audio. | [Review](#record-review) | Replace older samples and note missing device audio. |
| QA-12 | P1 | In Progress | Update README, user guide, architecture, typed contracts, asset and animation pipelines, commentary, graphics, offline, performance, testing and changelog. | [Handoff](#record-handoff) | Reconcile after integration. |
| QA-13 | P0 | In Progress | Report revision, preview, status by workstream, measured results, agent and skill use, known limitations, independent review and blockers on PR #272. | [Handoff](#record-handoff) | Keep synchronized with each meaningful push. |
| QA-14 | P0 | Not Started | Demonstrate all final criteria in an ordinary playable game. Clear every mandatory finding, every required review, CI and evidence gate. | [Review](#record-review) | No release or owner acceptance yet. |
| QA-15 | P0 | Verified | On a Classic-to-3D switch after an out, show the current matchup. Replaying the next delivery must show the correct identities, count and camera without adding log entries. | [Replay](#record-replay) | Unchanged replay flow passed on desktop Chromium and emulated Pixel 7, including camera, identity and log checks. Physical devices tracked separately. |

## BAT

**Batting biomechanics** · 9–11, 30, F4 and batting request. Merge blocker

<!-- prettier-ignore -->
| ID | Priority | Status | Acceptance test | Evidence | Remaining work or constraint |
|---|---|---|---|---|---|
| BAT-01 | P0 | Implemented | Choose noticeably different but stable batting stances from actual player identities. Keep handedness correct across at-bats, saves and camera changes. | [Field](#record-field) | Four stable setup profiles tested on both sides. Compare a complete lineup on mobile. |
| BAT-02 | P0 | Implemented | Plant feet naturally at distinct stance widths and angles. Use knee flexion, balanced weight, shoulder tilt and eyes toward the mound. | [Field](#record-field) | Verified lead plant through the hitting zone and pivot about the rear toe. Review game-speed movement across player sizes. |
| BAT-03 | P0 | In Progress | Wrap both hands around the handle with correct ordering, finger curl and wrist angles. Keep the grip intact through load and finish. | [Field](#record-field) | Both grip orientations and 4,238 face vertices checked. Continue skin, finger and wrist review on close cameras. |
| BAT-04 | P0 | In Progress | Vary breathing, bat waggle, weight shift, practice swing and adjustment between pitches without pose snaps. | [Field](#record-field) | Observe multiple hitters and full innings. |
| BAT-05 | P0 | Verified | Coil and load, stride and plant the front foot before transferring weight and leading shoulder rotation with the hips. | [Field](#record-field) | All 581 sampled swings held the stride foot at contact and rotated the hips ahead of the chest across four stances and both batting sides. |
| BAT-06 | P0 | Implemented | Accelerate the bat explosively into the strike zone and carry momentum through follow-through at real speed independent of broadcast rest. | [Field](#record-field) | Barrel travel measured across ±3 ms and 100 ms after impact. Check extension and wrist roll in live footage. |
| BAT-07 | P0 | In Progress | Vary the path and finish of contact and power swings, checks and swinging strikes using supported event context. | [Field](#record-field) | Verify the difference in both boxes. |
| BAT-08 | P0 | In Progress | Show distinct foul, squared bunt and two-strike defensive mechanics. Never infer an unsupported game decision. | [Field](#record-field) | Record each outcome and check authoritative command. |
| BAT-09 | P0 | Verified | Adjust the path to the presented height and lateral location. The sweet spot meets the ball on contact and clears it on a miss. | [Field](#record-field) | Independent six-game check and corner views confirmed the planned lane, 455 contacts and 126 misses. No extra cases inferred. |
| BAT-10 | P0 | Implemented | Align ball departure, sound, camera, commentary and score with the existing contact and reveal events. Keep simulation outcomes independent of animation. | [Field](#record-field) | Repeat under replay, skip and speed changes. |
| BAT-11 | P0 | In Progress | Inspect elbows, shoulders, wrists, spine and leg skinning for angular distortion, hand separation, bat clipping, skating or abrupt changes. | [Players](#record-players) | The two filmed outside swings kept both hands on the grip and the cleats grounded. Check other locations and swing families. |
| BAT-12 | P0 | In Progress | Follow a strikeout, walk, hit or home run with a distinct reaction and continuous move to the correct destination. | [Changes](#record-changes) | Keep the outgoing bat clear of the wrist. The independent sweep found intersections on both batting sides. |
| BAT-13 | P0 | In Progress | Test cleared batting capture and reusable skeletal clips, blending, IK and weighted deformation on the game rig. Record licensing and retain only measured improvements. | [Rig](#record-rig) | Evaluate baseball-specific options. |
| BAT-14 | P0 | In Progress | Compare live batting to real footage from behind the pitcher and behind home plate at normal speed and slow motion. | [Camera](#record-camera) | Captured both angles in a deterministic replay. Match more normal-speed and slow-motion clips to real footage. |
| BAT-15 | P0 | In Progress | Repeat from side-on and close-up views at both speeds with independent baseball and biomechanics review. | [Camera](#record-camera) | First comparison found a late reset, tucked arms and a buried knob. Verify the revised four-angle capture independently. |
| BAT-16 | P0 | Verified | On swinging strikes including strike three, track the same location as the delivered pitch. Miss the whole barrel before the catcher takes possession. | [Field](#record-field) | Independently replayed all 126 misses, including 42 swinging third strikes. The closest approach to the full bat axis was 126.55 mm. |
| BAT-17 | P0 | Verified | Separate the ball from the full barrel after the contact frame, including deflections, popups, grounders and fouls. Keep landing points, possession, timing and rulings unchanged. | [Field](#record-field) | Compared 455 plays before and after the separation change. No endpoint, possession or assignment changed across 7,728 samples. Bunts were absent from these games. |
| BAT-18 | P0 | In Progress | Keep the helmet, visor, upper arms and both wrists clear of the bat path through an outside pitch and recovery. | [Field](#record-field) | The 34 original wrist clips pass after correction. Independent full-actor checks found nine lead-arm contacts during departure and seven earlier forearm contacts. Reproduce 31415 pitch 125 and 12186 pitch 43. |

## DEF

**Infield and outfield defense** · 6, 10–13, 16, 30, F4 and defensive-play request

<!-- prettier-ignore -->
| ID | Priority | Status | Acceptance test | Evidence | Remaining work or constraint |
|---|---|---|---|---|---|
| DEF-01 | P0 | Verified | Read the ball off the bat from a ready position. Delay the first step by a plausible reaction, then accelerate into a reachable interception without snapping to a pose. | [Field](#record-field) | Independent review of 16, 112, 209, 104 and 13 confirmed the delayed read and first step. Loaded drift through the three infield releases stayed below 9 mm. See DEF-03 for the subsequent slide entry. |
| DEF-02 | P0 | Verified | Track overhead balls along curved outfield routes, change direction and carry momentum through running and reaching catches. | [Field](#record-field) | Three tracking-camera reviews confirmed the moving high and over-the-shoulder catches after the stride fix. Stud drift fell from 755–862 mm to 4–11 mm on those plays. A brief hand silhouette overlap and short recovery steps remain visible. |
| DEF-03 | P0 | In Progress | Blend dives, slides and over-the-shoulder plays only on appropriate paths, with controlled landing and recovery. | [Field](#record-field) | Reopened after [frame review](https://github.com/maniator/blipit-legends/pull/272#issuecomment-7881510833). On 112 the fielder drops to the grass in about 0.2 seconds. Retest the load, landing and rise from the side and wide at full and half speed, retaining possession and planted feet. |
| DEF-04 | P0 | In Progress | Play deep drives at the actual wall. Show a leap or unsuccessful robbery attempt only if reachable and consistent with the result. | [Field](#record-field) | Live 15 holds the chase and landing through frame 196 before cutting. Retest with wall-crossing call and crowd. |
| DEF-05 | P0 | Verified | Chase balls through gaps, field rolling balls and retrieve physically consistent caroms, avoiding straight magnetic travel to stationary gloves. | [Field](#record-field) | Independent review covered 98 rolling pickups and gap chases, including 10 wall rebounds. Second-angle review of pitch 212 confirmed the low pickup, planted turn, arm drive and follow-through. |
| DEF-06 | P0 | Verified | Coordinate communication, backup pursuit, cutoff positioning, bag coverage and realistic throws between distinct players. | [Field](#record-field) | Independent review on 212 confirmed the backup, cutoff signal, glove take and throw. Drift at the planted ankle fell from 889 to 4.1 mm, with all 31 tracked cutoffs within 6.5 mm. |
| DEF-07 | P0 | In Progress | Charge slow rollers and field lateral, backhand and short-hop plays with appropriate approach angle and lowering of the glove. | [Field](#record-field) | No knee penetration through the scoop in 62 infield plays. Independent review confirmed that 77 and 128 still end in a square scoop. A real backhand must carry the web across the lead knee. |
| DEF-08 | P0 | In Progress | Use diving stops, leaps, barehand pickup or off-balance throw only when appropriate. Retain momentum through gather and recovery. | [Field](#record-field) | The shortstop no longer hangs after pitch 91. On 25 additional jumps both feet cleared the turf for 390 ms and the landing absorbed the catch. Check low pickups and off-balance throws. |
| DEF-09 | P0 | Verified | Stretch the first baseman toward the throw while one foot stays on the bag until the force. | [Field](#record-field) | Independent close-ups confirmed the right cleat stayed on first as the raised glove took pitch 11. Both hands and body sizes covered by rig tests. |
| DEF-10 | P0 | Verified | Coordinate pivots, force plays, tags, coverage and supported rundowns. Keep hands, throws, footwork and runners synchronized. | [Field](#record-field) | The moving uniforms on 104 stay at least 44 cm apart through the pivot and both force outs. Independent replay checks on 201, 202, 222 and 224 confirmed safe slides and tags to the wrist and ankle. The simulation supplies no rundown event. |
| DEF-11 | P0 | Verified | Only depict errors, bobbles, recovery, assists or rundowns consistent with supported game events. Never turn inferred effort into an official achievement. | [Authority](#record-authority) | Independent audit of 1,000 official events in seven games found no extra throws, conflicting possession or changes to results in 318 defensive chains. Errors, bobbles, assists and rundowns lack separate events and receive no official credit. |
| DEF-12 | P0 | Verified | Use varied launch angles, arcs, decaying hops, roll, wall rebounds and throws. Compute a deterministic interception point first. Preserve continuous ball possession and every official result. | [Field](#record-field) | Seven games with no speed gain on 90 infield hops or 109 rolls, including the final rise to the mitt. All 11 caroms lost speed. The 439 catches, 128 transfers or releases, 478 returns and seven steal attempts stayed continuous. The hard grounder on 11 closed at 7.75 to 8.25 m/s. |
| DEF-13 | P0 | In Progress | Follow the developing play and effort with no early revelation. Align anticipation, stadium audio and commentary with contact, catch or failure. | [Camera](#record-camera) | Force throws stay on screen through release, but the single on 164 cuts to the runner on the first frame of possession. Allow a brief view of the secured catch and review sound timing. |
| DEF-14 | P0 | Verified | Offer suitable exceptional-defense replay angles with consistent geometry and outcome. | [Replay](#record-replay) | Normal-speed replay review passed the dive, leap, slide, over-the-shoulder take and double play. The new reverse view keeps the raised web clear on 31 and 166. No cap, hair or skin obstruction across 280 samples from 70 catches. |
| DEF-15 | P0 | In Progress | Independently evaluate routine and exceptional defense from several gameplay cameras at real-time speed, including architecture, licensing and mobile rendering cost. | [Review](#record-review) | Independent review identified forced pickup, dive and run-through issues in four live plays. Repeat after fixes and on mobile. |

## SYNC

**Animation architecture** · Animation follow-up A1–A7, A9–A12

<!-- prettier-ignore -->
| ID | Priority | Status | Acceptance test | Evidence | Remaining work or constraint |
|---|---|---|---|---|---|
| SYNC-01 | P0 | In Progress | One typed projection owns event timing for actors, equipment, possession, camera, sound, graphics, managers and result. Distinguish known events from illustrative tracking. | [Authority](#record-authority) | Unify remaining independent phase thresholds. |
| SYNC-02 | P0 | In Progress | Define explicit release, impact, reception, transfer, relay, foot plant, tag and ruling markers. Verify monotonic clocks in both directions and bounded gates. | [Timing](#record-timing) | Bidirectional clock now includes steals. Continue auditing other phases. |
| SYNC-03 | P0 | In Progress | Pause, skip, seek, change speed or view, suspend, recover from failure and restore saves without duplicate actions, stale calls, dropped decisions or deadlocks. | [Timing](#record-timing) | Stress slow devices and every interruption phase. |
| SYNC-04 | P0 | In Progress | Blend authored or captured motion with a common constrained skeleton. Validate finite joints, root motion, momentum, smooth pose changes and no slipping or hyperextension. | [Players](#record-players) | Solvers now blend gait into the defensive take, pitch and batter movement. Recheck the fastest post-release recovery and both sides. |
| SYNC-05 | P0 | In Progress | Maintain correct sockets for helmets, bats, batting gloves, mitts and ball on both hands. Check exchanges and clearance without covering defects with a cut. | [Players](#record-players) | Audit every contact from multiple angles. |
| SYNC-06 | P0 | In Progress | Inspect skin, fabrics, shoes, silhouettes, hair, faces and topology on players, officials and spectators while deforming hips, ankles, wrists and other joints. | [Players](#record-players) | Require independent review of real motion at each LOD. |
| SYNC-07 | P0 | Implemented | Keep visual style and variation stable across cameras and events without consuming simulation randomness or presenting generated styles as real traits. | [Authority](#record-authority) | Check substitutions and restored seasons. |
| SYNC-08 | P0 | In Progress | Bound per-frame animation cost, uploads and skeleton count by distance. Measure foreground quality, loading, draw calls, memory and cleanup with one render clock. | [Render](#record-render) | Check pregame zoom and complete mobile recapture. |
| SYNC-09 | P0 | In Progress | Reproduce each reported defect with a named fixture. Retain unfavorable cases, normal and slowed comparisons, and show raw action from behind home, side, center, infield, outfield and wide. | [Review](#record-review) | Capture current failures and rerun corrected scenarios. |
| SYNC-10 | P0 | In Progress | Independent biomechanics, baseball, art, UI, performance, audio and architecture reviewers watch complete innings and games. Run a final BMAD Party Mode review and resolve findings. | [Review](#record-review) | Document actual participants, reviews and unmet hardware gates. |
| SYNC-11 | P0 | In Progress | Test matched management commands, saves, replay and seeds across Classic and 3D, full games at each speed and rare events. Run required CI and repeat integrated mobile QA. | [Checks](#record-checks) | All 16 Manager speed, view and layout combinations and four saved-game runs matched. Complete the rare-event, integration and device checks. |
| SYNC-12 | P0 | Verified | Call a home run and release the crowd once on visible clearance. Show the homer and score, keep the current hitter and defer FINAL, the next lineup and manager prompts through settlement. | [Voices](#record-voices) | Independent review confirmed the 12th-inning walk-off on both production recordings. The stadium and TV score change together once, the current hitter stays until settlement and replay seeks restore the correct score without repeating the call. |
| SYNC-13 | P0 | Verified | Call an inning-ending catch at secure possession. Mark the third out while retaining the correct half until the recovery and changeover finish. Never show the result before the glove closes. | [Timing](#record-timing) | Independent game, final-out, extra-inning and interruption checks kept the old half until changeover. The sound of contact leads the call by 164–170 ms at Realistic speed. |
| SYNC-14 | P0 | Verified | At an inning-ending caught steal show the third out, remove the retired runners and call out after the tag while the original half stays visible. | [Running](#record-running) | Two direct reducer cases filmed and independently timed. The normal manager never offers a two-out steal. The out and empty bases stayed on the correct half. |
| SYNC-15 | P0 | Verified | Retain each glove, umpire and crowd cue when events share a refresh. Never repeat them on seek or skip. | [Running](#record-running) | All 4,815 attempts in the frequency and speed sweep emitted two glove contacts and a single correct ruling. |
| SYNC-16 | P0 | Verified | Hold the center-field shot through the start of follow-through and cut before the ball leaves the lens in landscape and portrait. | [Camera](#record-camera) | All 2,436 seek and resume cases and five production recordings now pass. Independent live comparisons found no framing changes across 1,827 live contacts and screen sizes. |

## RUN

**Baserunning and steals** · Animation follow-up A1, A3, A5, A7–A12 · Merge blocker

<!-- prettier-ignore -->
| ID | Priority | Status | Acceptance test | Evidence | Remaining work or constraint |
|---|---|---|---|---|---|
| RUN-01 | P0 | Implemented | Reproduce the late visible steal and seated glide in seeded gameplay, identify the timing and deformation causes and regression-test from the first lead. | [Running](#record-running) | Two consecutive steals reproduced. Confirm new camera and dive at each speed. |
| RUN-02 | P0 | Implemented | Preserve identity and ownership from batter to runner and across occupied bags, pinch runners and inning changes. Never show the future base state. | [Running](#record-running) | Verify anonymous and multiple runners. |
| RUN-03 | P0 | In Progress | Show primary and secondary leads, anticipation, athletic sprint starts, acceleration, distance-matched steps and braking. Maintain ground contact. | [Running](#record-running) | Test stance to stride blending. |
| RUN-04 | P0 | In Progress | Turn and round each actual bag, run through first, score and recover without skating or abrupt flips. Align the crossing with the official run. | [Running](#record-running) | [Both home-run turns](https://github.com/user-attachments/assets/41c6d2c4-babc-40e7-be95-11044f627c66) passed at normal and half speed. The first baseman stays clear of the hitter on 351 and 230. Ball, runner, bag and score clocks match. Finish the multi-run exit review. |
| RUN-05 | P0 | In Progress | Hold, force, retreat or tag up as supported on pitches, line drives, flies, grounders and tags. Cover every actual active runner. | [Running](#record-running) | Test holds, double plays, runners at second and third. |
| RUN-06 | P0 | In Progress | Use appropriate first and third base coaching gestures. Never imply an unsupported decision or change strategy. | [Running](#record-running) | Check simultaneous runner coverage. |
| RUN-07 | P0 | Implemented | Show the lead before a steal, then the break during a coordinated set and delivery. Keep event totals, count, pitcher and batter unchanged. | [Running](#record-running) | The steal sequence includes a delivery but creates no pitch result. Both attempts in the eighth preserve Wynn at 93 and the count at 0–0. RUN-27 covers the explanatory note. |
| RUN-08 | P0 | In Progress | Synchronize catcher receipt and transfer, throw, defender coverage, approach, tag, base contact, ruling and recovery in one timeline. | [Running](#record-running) | Target-specific throw and receiving stance revised. Check catcher pickup and live possession on both sides. |
| RUN-09 | P0 | Implemented | Frame the runner from the initial lead through the play. Keep the action readable in auto, replay and portrait without prematurely revealing safe or out. | [Running](#record-running) | Inside angle improves third. Recheck 100 ms hold and tighter portrait composition on a phone. |
| RUN-10 | P0 | In Progress | Test both safe and caught attempts at second and third, other occupied bags and third outs. Never advance an uninvolved runner. | [Running](#record-running) | 533 natural attempts and two direct third-out boundary cases passed the clock checks. Physical device and final recovery review open. |
| RUN-11 | P0 | Verified | Only show pickoffs, double steals, aborted attempts and exceptions with explicit event support. Verify supported combinations or prove absence in the event schema. | [Running](#record-running) | Producer and schema audit found one recorded target, second or third. No supported pickoff, simultaneous steal, abort or steal of home. Keep unsupported actions absent. |
| RUN-12 | P0 | In Progress | Feet-first slides lower the center of mass, rotate the hip, tuck one leg and extend the leading foot. Carry momentum through ground contact and braking. | [Running](#record-running) | Added a hip roll after contact and moved the support arm. Continue review of leg tuck and the transition from glide to stance. |
| RUN-13 | P0 | Implemented | A headfirst approach dives and reaches with the leading hand, decelerates into contact and recovers without losing the base or intersecting the defender. | [Running](#record-running) | Saw the corrected hand-to-cleat transfer and knee arc on the normal-speed comparison. Inspect more builds and replay poses. |
| RUN-14 | P0 | In Progress | Hook slides approach off center and reach around the tag with a controlled foot or hand. Show standing arrivals where the play allows. | [Running](#record-running) | Both base angles appear in the hook comparison. Check the final planted shoe and standing arrivals on mobile. |
| RUN-15 | P0 | In Progress | Constrain the reaching limb and receiving glove to a credible tag with single possession, contact ordering and no floating. Show a controlled rise or departure. | [Running](#record-running) | 13 clearance tests and 4,815 timing checks pass. Verify the deepest flex and recovery after reducing residual penetration. |
| RUN-16 | P1 | Implemented | Assess dirt displacement or accumulation against mobile budget and turf context. Document the selection. | [Running](#record-running) | High and Ultra only. One draw for 32 points, about 0.04 ms isolated desktop cost. No mobile budget claim. |
| RUN-17 | P0 | In Progress | Verify every running case through saved games, replay seeks, pauses, skips, speed switches, camera changes and PiP. Review complete innings including close plays and failures. | [Running](#record-running) | N restored the same single and two successful steals. The 535-case clock audit covered holds, speed changes and skips. Review PiP and physical devices separately. |
| RUN-18 | P0 | Verified | Select both headfirst and bent-leg feet-first steals by runner and bag. Preserve the style on seek, replay and re-render, independently of the safe or caught ruling. | [Running](#record-running) | Hunt repeated both entries on successive steals in the live game and restores. Tested caught variants, seek and replay. Portrait hardware remains a device gate. |
| RUN-19 | P0 | Implemented | From the catcher's exchange through release, step and turn toward second or third. Keep the throwing hand clear of the bat and visible through release. | [Running](#record-running) | Distinct planted throws and third-base sightline in replay. Check batter and catcher combinations. |
| RUN-20 | P0 | Implemented | While waiting for the throw, the receiver loads the knees, presents the glove and moves into the sweep. Runner continues moving naturally through a controlled stop. | [Running](#record-running) | Both receivers step into the sweep in the paired comparison. Review caught attempts at both bases. |
| RUN-21 | P0 | Implemented | Carry a continuous gait around first, second and third. Plant the inside cleat on the bag for the hitter and each runner ahead with no change to the play clock. | [Running](#record-running) | M showed contact on 166.77–166.93 s. The later speed correction passed the scoring runner tests. Recheck the final approach under the tracking camera. |
| RUN-22 | P0 | Implemented | Prevent the folded calf, balancing hand and trailing shoe intersecting the cover or bag as the runner gets up after a hook. | [Running](#record-running) | 24 combinations clear the covering player and caught shoe. Safe sole depth is tracked in RUN-23. |
| RUN-23 | P1 | Implemented | Keep the soles on the dirt and safe foot on the bag without burying either. Preserve trouser shape during deep flexion on the rise. | [Running](#record-running) | No sole crossed the solid bag in sampled slides. Up to 4 mm of tread sinks into the dirt. Inspect other uniform builds. |
| RUN-24 | P0 | Implemented | Keep the trailing knee and ankles moving smoothly during the headfirst push-up. Keep each shoe clear of the bag and the ball through the tag in either stance. | [Running](#record-running) | All 28 glove contacts held on the sampled rigs. Continue with more camera and body combinations. |
| RUN-25 | P1 | Verified | Keep the free hand relaxed through the tag and smoothly release the wrist as the cover recovers without shifting the mitt. | [Receive](#record-receive) | Independent review followed the free hand through the tag and full rise at second and third. Additional 1,100 samples of both throwing hands found continuous wrist motion and no displacement of the captured ball. |
| RUN-26 | P0 | Verified | Return to the bag, brace on dirt, wait for the catch and accelerate from a planted tag-up with no change to runner, ruling or arrival time. | [Running](#record-running) | The corrected rig passed both sides across three bags and a dense sweep at third. Two reviewers saw the catch, planted foot, push and tying run in order. |
| RUN-27 | P1 | Verified | Explain the repeated pitch total for a standalone steal in the result graphic only after a ruling. Suppress the explanation if the same pitcher’s total changed or is unknown. | [Score](#record-score) | The independent viewer confirmed clear notes after each tag at 21.6 and 30 s in the revised eighth. |

## ORG

**Ballpark organ** · Stadium entertainment request, A9–A12

<!-- prettier-ignore -->
| ID | Priority | Status | Acceptance test | Evidence | Remaining work or constraint |
|---|---|---|---|---|---|
| ORG-01 | P1 | Verified | Play short, varied original organ turns during the gap between batters. Fit the arrival of the new batter and the PA. | [Music](#record-music) | The independent full-game review heard varied arrivals without spill into the next delivery. |
| ORG-02 | P1 | Verified | Provide longer, upbeat half-inning arrangements, pregame and postgame music and the seventh-inning tradition. | [Music](#record-music) | Independent listens include opening, long breaks, stretch, win and close. |
| ORG-03 | P1 | Verified | Alternate organ prompts with audible clapping and cheering. Time visible crowd gestures to the responses. | [Music](#record-music) | Restored Classic and 3D and four paired TV responses verified by ear and visible gestures. |
| ORG-04 | P1 | Verified | Use restrained musical tension in important at-bats and late-close situations based only on known game state. | [Music](#record-music) | Pressure builds in late close counts. No result cue ahead of contact. |
| ORG-05 | P1 | Verified | Distinguish home scores, homers and victory stingers, plus playful strikeout reactions. No cue may predict an outcome. | [Music](#record-music) | Home runs, scoring, strikeouts and victory reviewed against the score and play. |
| ORG-06 | P1 | Verified | Give home parks stable subtle musical traits and rotate a substantial repertoire without recent repetitions. | [Music](#record-music) | 71 pieces including 24 arrivals and 18 breaks. Park identity and rotation checks passed. |
| ORG-07 | P0 | Verified | Leave room for calls, PA, crowd and player movement. End or fade before the next delivery, mute, pause or skip without spill. | [Music](#record-music) | Three Classic pause checks now resume silently. Normal, speed, skip and mute also passed. |
| ORG-08 | P1 | Verified | Give ballpark music an independent persisted volume and mute, distinct from effects, ambience, announcers and menu music. | [Music](#record-music) | Music volume, mute, remount and other faders exercised independently. |
| ORG-09 | P0 | Verified | Use a single offline-capable source in Classic and 3D with supported PiP, no duplicate layers, and clean disposal. | [Music](#record-music) | Live desktop Chrome PiP and offline source continuity exercised. Device lifecycle remains in the platform gates. |
| ORG-10 | P0 | Verified | Use original, public-domain or redistributable performances with a source and transformation record. Avoid required paid services. | [Music](#record-music) | Local synthesis and arrangement sources reviewed in the music record. |
| ORG-11 | P0 | Verified | Independent listeners watch and hear complete games with synced music, review variety, timing, crowd participation and mix, and document the findings. | [Music](#record-music) | Two listeners independently checked both full game soundtracks with synchronized pictures and separate coverage of two gaps in the ninth. No music defect found. The Music record distinguishes sampled viewing and uninterrupted audio. |
| ORG-12 | P1 | Verified | Start the opening score on the first successfully rendered 3D intro frame even if the next draw is delayed. Do not delay the opening pitch or start a second source. | [Music](#record-music) | The cold-start frame tests passed, followed by the 18 browser cases and six overlapping runs. Physical sound and sustained listening remain separate. |

## IDLE

**Between-pitch behavior** · Between-pitch and between-play request, A4–A6 and A9

<!-- prettier-ignore -->
| ID | Priority | Status | Acceptance test | Evidence | Remaining work or constraint |
|---|---|---|---|---|---|
| IDLE-01 | P0 | Implemented | Use individual deterministic routines at natural times. Blend to and from the next action, respecting pause, skip, reduced motion and changes of view or pace. | [Players](#record-players) | Confirm continuous lead-in at live speed. |
| IDLE-02 | P1 | Implemented | Let hitters rehearse, waggle, shift feet, tap the plate, step out and settle in the box. Maintain two-handed contact and plausible ground clearance. | [Players](#record-players) | Review live and batter camera. |
| IDLE-03 | P1 | Implemented | Show actual adjustment of batting gloves, helmet, sleeve and protective equipment with anatomically plausible reach. | [Players](#record-players) | Inspect sockets and intersections in slow replay. |
| IDLE-04 | P1 | In Progress | Look to the pitcher, coaches and dugout. React to close pitches, misses, calls and fouls from known facts. Vary individual mannerisms. | [Players](#record-players) | Check handoff to the next pitch. |
| IDLE-05 | P0 | Implemented | Keep the actual next hitter on deck, warming up, stretching and rehearsing while the lineup and bench identities remain correct. | [Changes](#record-changes) | Check substitutions, batting around and both sides. |
| IDLE-06 | P1 | Implemented | Allow appropriate bat inspection, selection, weighted warm-up and equipment handoff. Remove warm-up weights before a real at-bat. | [Changes](#record-changes) | Review equipment continuity. |
| IDLE-07 | P1 | In Progress | Show dugout teammates conversing, watching, stretching and preparing to enter in their actual roles. | [Changes](#record-changes) | Compare both benches in wide and low views. |
| IDLE-08 | P1 | In Progress | Pitchers check grip and mound, adjust the cap and acknowledge catchers. Avoid committing to a future pitch or a pickoff. | [Pitch](#record-pitch) | Check pitcher-camera idle to live. |
| IDLE-09 | P1 | In Progress | Catchers adjust gear, reposition and exchange ambiguous signs without revealing future choices. | [Receive](#record-receive) | Check correct hands and mask clearance. |
| IDLE-10 | P1 | Implemented | Show umpire equipment adjustments, communication and an occasional plate brushing during an appropriate break. | [Receive](#record-receive) | Inspect brush position and retreat. |
| IDLE-11 | P1 | In Progress | Fielders stretch, adjust gloves, shift weight and move into ready positions without synchronized loops. | [Field](#record-field) | Inspect all nine defenders. |
| IDLE-12 | P1 | In Progress | Runners watch the mound and coaches and lead naturally without pre-advancing or snapping back as a pitch starts. | [Running](#record-running) | Check occupied bases and consecutive steals. |
| IDLE-13 | P0 | In Progress | Align cutaways and movement with music, PA and conversations. Do not add delays, hide live play or compromise decisions. | [Timing](#record-timing) | Review interruptions and full innings. |
| IDLE-14 | P0 | In Progress | Independently watch uninterrupted daytime and evening games and check routine variation, anatomical contact, transitions, baseball roles and performance. Document reused motion rights. | [Review](#record-review) | Daytime innings H and I reviewed. Whole games and evening conditions outstanding. |
| IDLE-15 | P1 | Implemented | Carry the bat through the dugout entrance. Start a weighted rehearsal only with time to remove the weight and still rehearse on the field. | [Changes](#record-changes) | J shows Cho carrying the bat upright to the circle. The camera cut before the rehearsal. Check alternate angles. |
| IDLE-16 | P1 | Implemented | Keep one umpire through the change of sides. Rise, adjust the mask, wait upright and change slots for the new hitter before returning to a crouch. | [Changes](#record-changes) | Independent review of L confirmed both changes of sides with right-handed batters. Still need the opposite slot. |

## Evidence records

The implementation and tests are linked for reproducibility. A test file alone is a test target. Results and observations below state what has actually been checked.

### Record Running

[74a68b5a](https://github.com/maniator/blipit-legends/commit/74a68b5a) · [3115cbdc](https://github.com/maniator/blipit-legends/commit/3115cbdc) · [First-base comparison](https://github.com/user-attachments/assets/41c6d2c4-babc-40e7-be95-11044f627c66) · 30nl0i pitch 351 and ku6bz pitch 230. The original arms and cleats intersected after first. Their new posed surfaces clear by at least 92 cm in 5 ms samples. Both 65-frame cuts keep identical clocks. An independent review checked the original scores, bags, 12th-inning walk-off and ninth-inning tie. The forced runner on 104 stays on the original advancement clock and curves around the pickup.

[d1e91fdf](https://github.com/maniator/blipit-legends/commit/d1e91fdf) · Independent review of two real reducer events, recorded with game audio and PiP overlay. Seed s8 #36 bottom first tag 4.837 seconds, out 4.870, new side 17.895. Seed sv #53 top third tag 4.842, out 4.886, switch 17.889. Each showed the out once. Neither recording tested booth audio.

[91d87db1](https://github.com/maniator/blipit-legends/commit/91d87db1) · [1b8a127e](https://github.com/maniator/blipit-legends/commit/1b8a127e) · [093bc753](https://github.com/maniator/blipit-legends/commit/093bc753) · [Hunt steals twice and tags up](broadcast-evidence/hunt-steals-and-tags.mp4). One restored inning excerpt with sound at Realistic Broadcast. Hunt’s hand reaches second at 21.1 s. He slides feet-first into third at 29.5 s, tags up after the catch at 44.44 s and crosses at 47.8 s. A second inspection accounted for the 27 mm clay surface and an overlap of trouser legs. All 700 close lower-leg mesh checks across five builds and both orientations were clear with a 42 mm outward arc. The loaded cleat was 1 mm above the pad in the final sweep.

[7aa1ce6f](https://github.com/maniator/blipit-legends/commit/7aa1ce6f) · [91d87db1](https://github.com/maniator/blipit-legends/commit/91d87db1) · The tag-up now accelerates from rest on the existing play clock. Corrected a roughly 10 cm shoe intersection using the skinned foot profile and independent leg targets. Both mirrored checks on each of three bases passed. An independent 4,280-pose sweep at third with Hunt and four other builds found the back sole within 2 mm of the top through release. The front sole stayed at least 44 mm clear of the pad.

[94ccbc4f](https://github.com/maniator/blipit-legends/commit/94ccbc4f) · [Two consecutive steals in the eighth, with sound](broadcast-evidence/eighth-rally.mp4). In a 58 s excerpt of restored game `r8sk73` in 3D, Hunt singles, dives into second at 0:21 and goes feet-first into third at 0:30. Two reviewers checked the touches before the rulings and the same count across both steals. They are separate attempts by the same runner. The clip ends after Blake’s introduction and before the next delivery.

[2e24c9b4](https://github.com/maniator/blipit-legends/commit/2e24c9b4) · Measured the bare wrist through 4,212 poses from 72 setups. Peak flexion during the first recovery step fell from 60.6° to 17°. The ball, shoulder anchor and glove wrist coordinates matched before and after. None of the 180 sampled close passes intersected the runner’s hands or forearms. 14 tests passed, including the mirrored cover. A side view can still obscure one hand.

[ee1a9119](https://github.com/maniator/blipit-legends/commit/ee1a9119) · [863643db](https://github.com/maniator/blipit-legends/commit/863643db) · [a2f2ab28](https://github.com/maniator/blipit-legends/commit/a2f2ab28) · [Normal-speed recovery comparison](broadcast-evidence/recovery.mp4) with matched cameras and 213 frames per side. Play rs 216 is headfirst, rs 278 feet-first, zk 187 a hook and ry 203 a tag short of the bag. Measured glove distance below 0.5 mm on 28 mirrored samples and at least 32 mm ball clearance from the shoe. The 70-test character check and final 8 affected tests passed. The knee no longer flips on the rise. `slideClay.ts` shows a short spray over clay on High and Ultra. In isolated 50-frame batches on an RTX 3060 at 1440 × 900 the high effect rendered 32 points in one call at a median 0.05 ms per frame against 0.01 ms with no spray on Medium. No persistent marks or mobile claim.

[cd33d92d](https://github.com/maniator/blipit-legends/commit/cd33d92d) · [76248ba7](https://github.com/maniator/blipit-legends/commit/76248ba7) · In the restored bottom ninth the scoring runner used to stop over the plate. `model/running.ts` now continues his stride through the cut. 243 model and camera tests passed. An independent review of the 30 fps source found the plant in frames 787–791, stride in 792–798, final score in 799 and win call at 26.71 s. In the eighth the reaching hand touches second in 820 and the cleat touches third in 1080, before both late swipes. [Watch the two slides with sound](broadcast-evidence/steal-calls.mp4).

[17de5c0e](https://github.com/maniator/blipit-legends/commit/17de5c0e) · [d0b248e1](https://github.com/maniator/blipit-legends/commit/d0b248e1) · [Watch the hook from the line, above second and across third](broadcast-evidence/hook.mp4). The 30 fps comparison uses seeded plays zk 187, 15f 173 and 11r 216. The runner rises away from the covering player. In 24 mirrored combinations the minimum tested folded calf to shin distance rose from 25 to 181 mm. `hookClearance.test.ts` and the paired tag tests cover the lead heel, tag timing and caught shoe. The side view still shows some compression at the hip and sole.

[42f9c9b9](https://github.com/maniator/blipit-legends/commit/42f9c9b9) · [ca121804](https://github.com/maniator/blipit-legends/commit/ca121804) · [Rounding third and leaving the bat](broadcast-evidence/third-base.mp4) in M on 01734c8f. Independent frame review confirmed the plant at frames 5003–5008 and the bat on the chalk through the home angle until frame 5290. The later arc-length fix spreads the added distance over the approach. Scoring doubles had peaked at 10.88 m/s. The unchanged 9.6 m/s test now passes, with 62 running and tag tests green.

[ede77838](https://github.com/maniator/blipit-legends/commit/ede77838) · [8d03a884](https://github.com/maniator/blipit-legends/commit/8d03a884) · Independent 500-game scan found 207 safe and 54 caught at second, 207 safe and 65 caught at third, 40 with another runner. Two additional recorded reducer commands exercised third outs at [second](broadcast-evidence/third-out-heel.mp4) and [third](broadcast-evidence/third-out-tag.mp4). Normal decisions require fewer than two outs. These clips use the production renderer, score overlay and stadium audio. The tag appeared at 4.83 s. The umpire called the out around 5.53 s and the next side appeared around 6.37 s. All 535 cases at Fast, Realistic and Slow at 15, 30 and 60 Hz preserved two glove cues and one ruling. Covers 4,815 timing checks, 1,605 speed changes and 1,605 replay checks. Instant skips presentation separately.

[6816f683](https://github.com/maniator/blipit-legends/commit/6816f683) · [8da5498f](https://github.com/maniator/blipit-legends/commit/8da5498f) · [ede77838](https://github.com/maniator/blipit-legends/commit/ede77838) · [8d03a884](https://github.com/maniator/blipit-legends/commit/8d03a884) · [fac33ae8](https://github.com/maniator/blipit-legends/commit/fac33ae8) · The [full-game excerpt](broadcast-evidence/live-steals.mp4) and [restored version with the new exchange](broadcast-evidence/back-to-back.mp4) show Lee Hunt stealing second and third. The count and 93 pitches stay fixed. Hook samples include 15f, vy, xn, zk and 11r. Geometry tests passed for mirrored heels, but independent review still found collisions on recovery. The simulation emits one target per steal. No producer for pickoffs or simultaneous steals was found in the reducer, AI, manager or notification paths.

[52eef451](https://github.com/maniator/blipit-legends/commit/52eef451) · Long appeared to miss third at 165.27–165.43 s of recording L. The new route in `roundBase.ts` follows the tangent through each turn. `baseTouch.ts` pins the inside cleat to the pad. The 87 passing tests include `runThroughFirst`, which measures the actual skinned footwear and ankle within 8 mm during support, plus route length, speed and replay checks.

[9ce1fdaa](https://github.com/maniator/blipit-legends/commit/9ce1fdaa) · [98a43c6a](https://github.com/maniator/blipit-legends/commit/98a43c6a) · [Tag comparison](broadcast-evidence/tags.mp4) recorded from r8sk73, Hunt #12, eighth inning. Events 201 and 202 run at normal speed then half speed. Independent baseball review checked both hand and heel against the base through the sweep and the hand-to-foot transfer. The matched replay has 300 frames at 30 fps with no audio. [Full approaches](broadcast-evidence/steals-after.mp4) include the breaks and throws.

[9ce1fdaa](https://github.com/maniator/blipit-legends/commit/9ce1fdaa) · In stealDefense.ts and defensiveRig.ts the covering glove now descends from 1.06 to 0.703 m over a former 270 ms freeze. The planted cleat no longer slides 19.2 cm at second or 16.9 cm at third. 175 focused tests included geometry checks across both bases, styles, hands, sizes and rulings.

[263f67ba](https://github.com/maniator/blipit-legends/commit/263f67ba) · [7af4ffbb](https://github.com/maniator/blipit-legends/commit/7af4ffbb) · [First base](broadcast-evidence/infield-run.mp4). The retired hitter steps through first in live play 11. This sample predates the latest scoop refinement. The updated [automatic view](broadcast-evidence/steals-after.mp4) also shows the second-base transfer without the hitter blocking the mitt.

[d9a99a26](https://github.com/maniator/blipit-legends/commit/d9a99a26) · [f14affbd](https://github.com/maniator/blipit-legends/commit/f14affbd) · Independent review of the two safe steals confirmed a palm at second and heel at third before the tags. A 1.19 s throw to both bases and a four-frame rear foot tuck prompted another pass. The revised third-base flight is about 0.92 s. Rechecked lower mitt, hand-to-foot overlap and lateral clearance with the skinned runner.

[914d8266](https://github.com/maniator/blipit-legends/commit/914d8266) · [59322146](https://github.com/maniator/blipit-legends/commit/59322146) · Independent review confirmed hand contact at frame 116 and heel contact at 116–117 before catches near 131 and tags near 139–140. Fingertips crossed the third baseman’s jersey at 141–145. Moved the arm, swept the outside of the shoe and lifted the mitt. Updated both comparison clips and inspected frames 139–149. New fingertip clearance assertions cover both sides. 34 battery and contact tests followed by 14 focused checks.

[ab5ef676](https://github.com/maniator/blipit-legends/commit/ab5ef676) · [a2fbbfb6](https://github.com/maniator/blipit-legends/commit/a2fbbfb6) · [a900be1a](https://github.com/maniator/blipit-legends/commit/a900be1a) · [9c88126c](https://github.com/maniator/blipit-legends/commit/9c88126c) · [Automatic camera](broadcast-evidence/steals-after.mp4) · [Side view](broadcast-evidence/steals-close.mp4) · [Previous broadcast](broadcast-evidence/steals-before.mp4). The two silent comparisons replay the same recorded r8sk73 events 201 and 202 via 30 fps deterministic seeks. The automatic camera runs at 1× and the close diagnostic view at ½×, both updated for the revised arrival and hand-to-cleat overlap. The updated automatic view holds 100 ms after release and uses an offset plate angle for the throw to third. Both safe calls show contact before the catch. Independent review found stiff legs, a static catcher and an abrupt recovery. The 49 targeted tests cover replay, both outcomes and limb contact, with 33 lens checks including portrait.

[42386cf5](https://github.com/maniator/blipit-legends/commit/42386cf5) · [13c425c0](https://github.com/maniator/blipit-legends/commit/13c425c0) · [Action clock](../src/features/gameplay/broadcast/model/actionClock.ts) · [Clock tests](../src/features/gameplay/broadcast/model/actionClock.test.ts) · [Headfirst contact](../src/features/gameplay/broadcast/characters/headfirst.test.ts). The break, delivery, catcher transfer, throw and tag now share named markers. 127 focused timing and movement tests passed. A separate 38-test run checked headfirst arrivals, both handedness variants, three player builds and contact on recovery. First slow inspection showed a defender crowding the helmet. Visual review stays open.

[Runner projection](../src/features/gameplay/broadcast/model/running.ts) · [Glove and tag checks](../src/features/gameplay/broadcast/characters/fieldContact.test.ts) · [Battery](../src/features/gameplay/broadcast/model/battery.ts) · [Direction](../src/features/gameplay/broadcast/renderer/cameraDirector.ts)

- **Reproduced** in [two live steals](broadcast-evidence/steals-before.mp4), [44eb0746](https://github.com/maniator/blipit-legends/commit/44eb0746), seed r8sk73, Lakewood at Riverside, bottom eight, Lee Hunt. Automatic direction remains on home during the break. The first clear view is late in the run. The body reclines without convincing ground contact. The separate steal event holds the pitcher and starts the ball at the catcher. It does not increment the official pitch count.
- **Outstanding** — shared phase and contact tests, recorded corrections at all speeds, independent runner and baseball review.

### Record Music

[7c2723f7](https://github.com/maniator/blipit-legends/commit/7c2723f7) · ORG-11 complete. Two independent reviews covered the [Classic radio game](https://github.com/user-attachments/assets/68440346-7845-4531-a06d-443dd4087d96) and TV game with the organ-game-272 seed, plus a separate ninth to cover two picture gaps. The second listener heard all 3,650 s at original speed with one synchronized picture per second and 4–10 fps at key plays. This was sampled viewing. Both games had 73 phrases and all 16 ordinary breaks matched the expected rotation durations. Call and response stayed intelligible, the run stings were subdued and no early cutoff was audible. Waveform correlation put the 16 TV claps 62–68 ms after the cue and 38–85 ms after visible hand closure with no accumulating drift. One short nonmusical transient did not repeat. [TV sound sample from a separate stretch and walk-up test](https://github.com/user-attachments/assets/d34d4d4b-1637-4f49-9c29-36e8f1f70964).

[7c2723f7](https://github.com/maniator/blipit-legends/commit/7c2723f7) · [Classic radio with Windows voices, seventh-inning organ and home run](https://github.com/user-attachments/assets/68440346-7845-4531-a06d-443dd4087d96). Excerpt from the full game before the separate MIC-05 scoring fallback.

[7c2723f7](https://github.com/maniator/blipit-legends/commit/7c2723f7) · 73 organ phrases in each game. All 16 sampled TV hand closures fell within 24 ms of the scheduled cues. See the separate process audio measurement above. Independent listening at original speed with 6,269 Classic and 42,283 TV aligned picture samples, plus selected full frames, covered the stretch and final play. TV had two large picture gaps of 4.8 and 7.98 seconds near the end. The 5,785-frame repeat covered the affected plays with no bottom-ninth frame interval above 204 ms. Full-size uninterrupted viewing remains open. Retained the process captures outside Git.

[dc3d16ba](https://github.com/maniator/blipit-legends/commit/dc3d16ba) · Classic radio recorded 73 phrases. The reviewer heard two deferred crowd answers near 258 and 495 s and four response fills, followed by the stretch at 856 s, a homer at 883 s and the ending at 1,115 s. Listening covered the complete audio with chronological thumbnails and detailed spot checks. This was not a continuous full-size viewing.

[7c2723f7](https://github.com/maniator/blipit-legends/commit/7c2723f7) · Independent audio retest compared three pause positions in Classic. All 3,360 residual samples at 48 kHz disappeared in each case. Uninterrupted 7.04 s playback, skip, switching speeds and mute passed in the Classic and 3D checks. The reviewer reran 112 tests. Local listening comparison is `pause-spill-ab.wav`.

[5d1cb9df](https://github.com/maniator/blipit-legends/commit/5d1cb9df) · [2bff0c99](https://github.com/maniator/blipit-legends/commit/2bff0c99) · The reviewer heard all 54 consecutive segments of the 36 min 36 s local TV mix and inspected chronological game frames. Offline playback continued after 22.44 s through a 3–2 Riverside walk-off. Four paired breaks with 16 opening claps were clear. All 73 pieces stayed in their windows. Web Audio captured 367 spoken lines. One 3.867 s OS voice was absent, the pre-pitch image held 4.694 s around 1,924 s, and aligning an audio clock shift introduced a short flutter around 2,142 s. The two source stems were clean there. The complete TV and radio runs precede the shorter Classic retests.

[053507b0](https://github.com/maniator/blipit-legends/commit/053507b0) · [c7bfdd04](https://github.com/maniator/blipit-legends/commit/c7bfdd04) · [66d2a549](https://github.com/maniator/blipit-legends/commit/66d2a549) · [5d1cb9df](https://github.com/maniator/blipit-legends/commit/5d1cb9df) · [2bff0c99](https://github.com/maniator/blipit-legends/commit/2bff0c99) · Independent Classic radio review covered 1,133.893 seconds of the complete local Web Audio recording, 7,129 captured frames and 73 organ performances. The capture omitted 33 system-voice starts. At 250.241 s the score masked both crowd answers. In four replayed Classic breaks using the same organ registration, busy bars now use a quiet lower-manual echo of the previous three notes. In the sixth, the score ended at +5.320 s and claps and cheering were clear at +5.640 s. With the booth muted both responses played. Next pitch timing moved by at most 14 ms. All 104 targeted checks passed. Separate 3D retests covered the [seventh](broadcast-evidence/free-stretch.mp4), an active crowd response and the booth handoff. The updated full-game TV listen is pending.

[1b42f3a5](https://github.com/maniator/blipit-legends/commit/1b42f3a5) · Measured the routed output during organ playback in Classic and 3D, with other stadium channels silent. Six cases passed. A separate test copy muted the final gain, which produced zero seconds of output signal and correctly failed the assertion.

[adb7de79](https://github.com/maniator/blipit-legends/commit/adb7de79) · [3d2d7981](https://github.com/maniator/blipit-legends/commit/3d2d7981) · The first stadium draw starts the opening organ. In a failing software-rendered run a 50 ms page timer woke after 6.60 s, missing the 6.496 s performance. `e2e/tests/broadcast-audio.spec.ts` now samples on the audio thread and requires over five seconds of rendered input frames with the existing peak, single start and deadline checks. All six overlapping runs passed.

[adb7de79](https://github.com/maniator/blipit-legends/commit/adb7de79) · One of 18 Linux checks missed the opening under simultaneous video capture and coverage. The fourth rendered intro frame arrived 17.72 s after the first, later than the 15 s analyser window. The unchanged test passed three times in isolation. A new regression reproduced the missing first-frame cue. The organ now follows the first successful establishing draw. All 69 focused tests passed.

[ebf57bc1](https://github.com/maniator/blipit-legends/commit/ebf57bc1) · [bb38690f](https://github.com/maniator/blipit-legends/commit/bb38690f) · [Classic crowd response](broadcast-evidence/organ-classic-highlight.mp4) · [Seventh and home run](broadcast-evidence/organ-classic-seventh.mp4). Recorded nine innings of organ-game-272 with commentary muted, offline four seconds after opening. Visitors won 2–1. All 73 phrases finished without overlap. Four crowd answers. Review audio raised 14 dB. Video timestamps aligned to the Web Audio clock. Six applause variants were tested separately after capture.

[66d2a549](https://github.com/maniator/blipit-legends/commit/66d2a549) · [30f6666e](https://github.com/maniator/blipit-legends/commit/30f6666e) · [ebf57bc1](https://github.com/maniator/blipit-legends/commit/ebf57bc1) · Classic clock and tail protection, mixer fades and offline instrument. 104 integration checks and 79 mix checks. A Chromium analyser detected over five seconds of audio and a single opening in each mode on 914d8266 with the recording path blocked. This does not measure listening quality.

[053507b0](https://github.com/maniator/blipit-legends/commit/053507b0) · [c7bfdd04](https://github.com/maniator/blipit-legends/commit/c7bfdd04) · [Repertoire and provenance](broadcast-organ.md). 17 synthesis and response tests and 92 integration checks. Two monitor mixes compared. A broader clap spread reduces the sharp attack. Full-game listening, Classic and PiP are outstanding.

[a3465c77](https://github.com/maniator/blipit-legends/commit/a3465c77) · [cb3d62d5](https://github.com/maniator/blipit-legends/commit/cb3d62d5) · [Volume control](../src/features/gameplay/broadcast/ui/StadiumControls.tsx) · [Browser checks](../e2e/tests/broadcast-audio.spec.ts) · 44 unit checks and three browser profiles passed across both views, keyboard and touch. Desktop and emulated Pixel 5 and 7 only.

[Organ and current score](../src/features/gameplay/broadcast/audio/organ.ts) · [Stadium mix](../src/features/gameplay/broadcast/audio/index.ts) · [Audio evidence](#record-audio)

- **Outstanding** — expand existing synthesized cues, hook up independent music controls, test synchronization and offline recovery, then review complete games by ear. Existing seventh-inning music does not establish repertoire coverage.

### Record Handoff

[Implementation](broadcast-progress.md) · [a12b64fd](https://github.com/maniator/blipit-legends/commit/a12b64fd) · [a05d852c](https://github.com/maniator/blipit-legends/commit/a05d852c)

- **Automated** — [GitHub checks](https://github.com/maniator/blipit-legends/actions) and history
- **Manual** — [Initial audit](#historical-handoff), review thread and branch preview checked. No production release.

### Record Review

[184aa82d](https://github.com/maniator/blipit-legends/commit/184aa82d) · BMAD milestone review with Buck and Winston requested all 34 close-up retests and a fresh integrated parity run. Pitch 20 was an over-the-shoulder catch, while 212 was a carom. Retested both on the field clock. Keep final Party Mode and owner approval separate. Work is limited to three assignments. Simulation and playback comes first, with separate reviews of plate and inning transitions and stadium sound. Other unfinished rows describe the backlog.

[Implementation](architecture.md) · [a12b64fd](https://github.com/maniator/blipit-legends/commit/a12b64fd) · [2ec8fb86](https://github.com/maniator/blipit-legends/commit/2ec8fb86)

- **Automated** — [QA record](broadcast-qa.md) and [test suite](../e2e/tests)
- **Manual** — [Working method](#working-method) and initial cross-review. Final independent acceptance remains open.

### Record Authority

[74a68b5a](https://github.com/maniator/blipit-legends/commit/74a68b5a) · Independent review of 2,593 frames covering 97 force plays, seven double-play relays, 31 cutoffs and seven steals or caught attempts found no invented credits or extra possession. SimulationOutcome has no separate rundown, error or assist event.

[c4440ded](https://github.com/maniator/blipit-legends/commit/c4440ded) · [93e81dea](https://github.com/maniator/blipit-legends/commit/93e81dea) · [59c8a427](https://github.com/maniator/blipit-legends/commit/59c8a427) · Independent Chrome 158 exports on `30nl0i` matched direct Instant against Fast → 3D Slow → cold reload at pitch 31 → Instant. Both finished 9–10 in 12 with 396 timestamped events, 482 combined lines, RNG cursor 2450817556644, 18 batter records, two pitchers and one career game, even after reopening FINAL. A reordered custom lineup kept nine players through a saved exhibition and two mixed seasons. The automatic slot at pitch zero recorded the replacement exactly once. At pitch nine `mgrfull5` preserved the pending decision and the Protect answer across two cold loads. Stale and duplicate service worker inputs were ignored. The dispatch signature required updating a CI assertion. All 81 notification and persistence tests then passed.

[13a8fb6c](https://github.com/maniator/blipit-legends/commit/13a8fb6c) · Two independent Chrome runs of the seeded comparison in `e2e/tests/broadcast.spec.ts` matched Classic after the 3D field stayed live during a rejected same-team setup and an autogenerated league day. A local observer at `observeReduction` sampled commands, sequence and RNG without dispatching. Independent deep comparison matched 237 commands, 204 sequence changes, 758 draws, 280 log lines and a 2–1 final. All four samples across navigation retained seed 814061229 and cursor 81402957001. A forced exception after a league draw preserved the next draw at seed zero. The observer compared commands, not typed outcome fields. The three focused suites passed 16 tests, with a separate 84-test review.

[Implementation](../src/features/gameplay/context/simulationEvents.ts) · [c677d0ff](https://github.com/maniator/blipit-legends/commit/c677d0ff) · [57185e2c](https://github.com/maniator/blipit-legends/commit/57185e2c) · [38b7273b](https://github.com/maniator/blipit-legends/commit/38b7273b)

- **Automated** — [Parity](../src/features/gameplay/broadcast/model/masterParity.test.ts), determinism, setup and headless league tests
- **Manual** — [Seeded desktop games](broadcast-qa.md#hardware-and-transport-checkpoint). Repeat with retained routes.

### Record Modes

[184aa82d](https://github.com/maniator/blipit-legends/commit/184aa82d) · Independent Chrome checks on 1280×850 and 390×844 touch profiles found the Game Flow instructions from Home and during play. First selections were Classic Normal and 3D Realistic. Classic Fast, 3D Slow, Low, Wide, Sunset and music, crowd, ambience and effects values 0.2, 0.4, 0.5 and 0.7 survived Home, Resume and a fresh exhibition after reload. Paired league runs matched 352 lines, 13 decisions and 11–0 in the managed season and 304 lines and 4–3 in the generated spectator season. Lineups, initial and final stats and the saved results agreed through in-flight, paused and final switches.

[Implementation](../src/features/gameplay/broadcast/ui/FieldView.tsx) · [93a16603](https://github.com/maniator/blipit-legends/commit/93a16603) · [29fbfe3a](https://github.com/maniator/blipit-legends/commit/29fbfe3a)

- **Automated** — [View and league journeys](../e2e/tests/broadcast.spec.ts)
- **Manual** — [Installed run](broadcast-evidence/installed.jpg), cold fallback and mode switching. New route pending.

### Record Timing

[2b73dad3](https://github.com/maniator/blipit-legends/commit/2b73dad3) · The commentary test now requires an out call at glove closure for all four types of airborne contact. [CI](https://github.com/maniator/blipit-legends/actions/runs/50573194651) and [all ten Playwright shards and merged report](https://github.com/maniator/blipit-legends/actions/runs/50573194663) completed successfully on this revision.

[d1e91fdf](https://github.com/maniator/blipit-legends/commit/d1e91fdf) · [7d28713a](https://github.com/maniator/blipit-legends/commit/7d28713a) · The scorebug, PiP and field hold three outs through the 11.5-second change or 18-second stretch. Glove impact now precedes the call and crowd. Independent review covered 118 tracked and 22 isolated tests, 135 clock cases with early callbacks down from 60 to zero, 405 refresh cases, 180 interruptions and 648 catches including 54 dives, 108 jumps and 27 slides. In the 271828 stretch recording the hit to the glove at 16.029 seconds led the reaction by 163 ms and call by 164 ms. Mid-seventh at 19.682 became bottom seventh at 37.652. The late-game repeat retained the old half at 63.566 and 133.799.

[93e81dea](https://github.com/maniator/blipit-legends/commit/93e81dea) · A follow-up used native Document PiP in Chromium 145. The opener actually went hidden for 8.8 s. Playback advanced, then pause, return and skip worked. Physical suspension remains a separate device check.

[13a8fb6c](https://github.com/maniator/blipit-legends/commit/13a8fb6c) · [00120943](https://github.com/maniator/blipit-legends/commit/00120943) · For Fast the reviewer cloned the roster with shifts enabled, steal 65 and pitching aggression 80. Classic Instant independently matched all 269 typed commands including identities, pitch keys and outcomes, all 316 log entries and a 1–3 final. The [242 events](broadcast-evidence/fast-events.csv) span 223 completed batches. Times are relative to navigation. The 17 shifts and two pitching changes share batch timings with paired events. Repeated call values in those rows count once. Speech callbacks confirmed 84 starts and ends, including four scoring calls. Both CSVs were independently reconstructed cell by cell. The follow-up ran 99 simulation tests in ten suites. Speech quality has its own listening gates.

[184aa82d](https://github.com/maniator/blipit-legends/commit/184aa82d) · [13a8fb6c](https://github.com/maniator/blipit-legends/commit/13a8fb6c) · [00120943](https://github.com/maniator/blipit-legends/commit/00120943) · Independent simulation review passed 15 of 15. In a complete Realistic Chrome 3D game at Low, [220 observations](broadcast-evidence/realistic-timing.csv) start at observer installation just before Play Ball. The opening took 12.371 s. The 219 presentations included 151 pitch gaps (657–693 ms), 51 batter gaps (1,255–1,287 ms) and 16 breaks (2,410–2,425 ms). The stretch took 9.766 s. Final settled 8.985 s after the last out. Classic Instant matched all 282 log lines and the 2–3 result. No skips or manual pauses. [Separate Realistic gameplay with mono audio](broadcast-evidence/realistic-sequence.mp4) shows a single, double and two introductions. The full-game record is a timing trace.

[93e81dea](https://github.com/maniator/blipit-legends/commit/93e81dea) · [05fd1c45](https://github.com/maniator/blipit-legends/commit/05fd1c45) · Independent interruption tests included a real hidden tab, freeze and resume, two 38.7 s renderer process suspensions, 6× CPU throttle, a 35 s stalled frame, WebGL context loss, an aborted import and document PiP with a simulated hidden opener. Keyboard and mouse skips recovered with the same counts as Classic. Two short timing probes timed out under load before the repeat passed. This did not test physical phone sleep. Live and skipped seventh-inning footage cleared the cue before play resumed.

[184aa82d](https://github.com/maniator/blipit-legends/commit/184aa82d) · [c4440ded](https://github.com/maniator/blipit-legends/commit/c4440ded) · Independent exhibition runs matched 33 manager choices, 460 lines and a 2–3 final in 12 innings for `mgrfull5`. The unattended side matched 315 lines and 1–2 across all four speeds and both views, inline PiP and final switches. Keyboard review used the existing focused controls on master. On `30nl0i` the first three saved events could all use pitch 2 despite identical scores. The new delayed creation and batched dispatch regression failed before the fix and passed afterward with 62 tests in four files.

[a64403bb](https://github.com/maniator/blipit-legends/commit/a64403bb) · [057407eb](https://github.com/maniator/blipit-legends/commit/057407eb) · [Live pitch pace, Realistic and Slow](broadcast-evidence/pitch-pace.mp4). Four browser runs used the UI slider and yes-272-1. At 1×, Victor Cruz’s second delivery to Jon Hayes reached the mitt 1.520 and 1.528 s after the matchup. The next two starts were separated by 4.423 and 6.927 s, then 5.532 and 8.044 s. A foul used almost equal recovery. This silent comparison is independent of the replay clock.

[cf424e04](https://github.com/maniator/blipit-legends/commit/cf424e04) · [b5d19cf3](https://github.com/maniator/blipit-legends/commit/b5d19cf3) · Recording J, Windows Chrome 158, RTX 3060 High, Realistic, automatic day, yes-272-1, Grant and Tess TV, game audio from two synchronized Web Audio buses. Independent playback confirmed the glove at 181.396 and 291.594 s, calls within 6 ms, Cruz at 16 and Wynn at 12 until the switch. [Top half](broadcast-evidence/third-out.mp4) · [Bottom half](broadcast-evidence/third-out-home.mp4) · [Hitter handoff](broadcast-evidence/hitter-handoff.mp4). Two Windows speech lines elsewhere in the inning were outside the mix.

[1339c9d3](https://github.com/maniator/blipit-legends/commit/1339c9d3) · [45accc27](https://github.com/maniator/blipit-legends/commit/45accc27) · [e7c2e157](https://github.com/maniator/blipit-legends/commit/e7c2e157) · Vaughn and Brooks were announced 3.70 and 3.58 s after the sound. Both calls moved to possession in recording I, but a competing crowd cue suppressed the glove and swapped totals showed 0 and 16. Retain the defending side’s official count and mix both cues on the same frame. 106 timing and 122 audio checks passed.

[35e1dd33](https://github.com/maniator/blipit-legends/commit/35e1dd33) moved Slow’s 2.5 seconds of additional rest out of live movement. 272 tests passed across 23 timing, movement and rendering files.

[Implementation](../src/features/gameplay/broadcast/model/pacing.ts) · [42361d7f](https://github.com/maniator/blipit-legends/commit/42361d7f) · [b5dc48de](https://github.com/maniator/blipit-legends/commit/b5dc48de) · [faae5eb4](https://github.com/maniator/blipit-legends/commit/faae5eb4)

- **Automated** — [Timing](../src/features/gameplay/broadcast/model/timing.test.ts), pacing, renderer and scheduler tests
- **Manual** — [Transport tests](broadcast-qa.md#hardware-and-transport-checkpoint) and full-game observations. Some delivery motion still slow.

### Record Manager

[470ac66e](https://github.com/maniator/blipit-legends/commit/470ac66e) · [dc3d16ba](https://github.com/maniator/blipit-legends/commit/dc3d16ba) · The independent reviewer ran `mgrfull5` in Windows Chrome 158 with ordinary timers and no skips. Classic and 3D each finished at every speed on 1280×800 desktop and 390×844 emulated touch. The 16 games had 528/528 prompts focused, 1,976/1,976 hit targets reachable, 7,360 matching log lines and the same 3–2 Portland finish in 12. All included pause, a view change and fullscreen. The 3D games also checked the Manage drawer twice. The two Slow 3D games lasted 67m25s and 67m33s. Four more Instant games on the history fix preserved 49/49 lines at decision four and all 460 at the final out, with 132 prompts and 494 controls. Voices and system alerts were muted for this matrix. This closes the browser workstream. Physical-device and owner review remain separate.

[4d1ead9b](https://github.com/maniator/blipit-legends/commit/4d1ead9b) · The exact lifecycle snapshot test now requires the new strike log line explicitly. The lifecycle, save and game suites passed 65 tests.

[dc3d16ba](https://github.com/maniator/blipit-legends/commit/dc3d16ba) · Two regressions reproduced a missing log in saves and restores. 89 targeted tests, typecheck and lint passed after saving the latest displayed history and restoring it without speaking old calls or issuing simulation commands. Independent full Classic and 3D desktop and touch tests resumed at decision four via Home and reload. They retained the same 49 lines at resume and finished with identical 460-line logs, all 132 choices and 494 targets across four runs. Slow and Realistic clocks are separate checks.

[46f00a15](https://github.com/maniator/blipit-legends/commit/46f00a15) · [9b895077](https://github.com/maniator/blipit-legends/commit/9b895077) · [470ac66e](https://github.com/maniator/blipit-legends/commit/470ac66e) · Two windows reading the same pending shift exposed a conflict. A stale copy could record a second answer. The original regression now leaves one shift event at pitch 28. The second window pauses and drops the prompt. A fresh load and a manual load agreed. Two competing save tests failed before the fix. Independent follow-up covered 15 passing browser probes and 274 tests. Separate active slots restored at pitches zero and one, after a strike. Power and 81 persisted across hard reloads and the second hitter remained selected at 42, including while management was disabled. A separate full-game test recovered all 33 decisions but dropped the first 49 visible log entries on Home and Resume.

[1879adb6](https://github.com/maniator/blipit-legends/commit/1879adb6) · [e330f56c](https://github.com/maniator/blipit-legends/commit/e330f56c) · [19f3a454](https://github.com/maniator/blipit-legends/commit/19f3a454) · [ce080272](https://github.com/maniator/blipit-legends/commit/ce080272) · Independent Windows Chrome 158 review covered 711 tests in 33 suites, 197 targeted tests on the restore change and four desktop and emulated touch notification runs. In 16 complete games on a controlled clock, 528 decisions and 1,712 controls passed. A live-clock 3D Instant game reproduced 33 questions and answers and 460 log entries over 12 innings, ending 2–3. A 568 × 320 keyboard user could choose Protect when the prompt dismissed Info. Clipped and covered decisions held their full countdown for 10.9 and 10.8 seconds. Seven compact layouts accepted taps on the Decision Tuning close control. A second game could neither change the first team's choice nor enable a league spectator. At pitch 42 the second bench selection and a separate skip both survived disabling management, Home, Resume and re-enabling. The selected pinch runner at second left the other candidate available to hit. Chrome used a real service worker, controlled permission and simulated clicks. The correct tab returned from PiP despite a second /game window. A second window loading the same slot also exposed a separate stale save conflict after a shift. Physical OS delivery remains untested.

[bfb81f79](https://github.com/maniator/blipit-legends/commit/bfb81f79) · Hiding the pending shift now precedes worker activation in the test. The captured application message resolves the prompt only for the correct game. A stale reply for the same pitch left the panel intact on all three browser profiles.

[c1ea5ac8](https://github.com/maniator/blipit-legends/commit/c1ea5ac8) · `e2e/tests/notifications.spec.ts` intercepts the service worker request on the restored pending shift. Headless Chromium reported granted through the Permissions API and denied through the Notification API. The test controls the latter and visibility, checks silence for denied and foreground cases, then inspects the real game key, pitch 28, prompt, tag and choices. Both tests passed on desktop, Pixel 7 and Pixel 5 browser profiles. No OS notification was displayed.

[47ae2e43](https://github.com/maniator/blipit-legends/commit/47ae2e43) · [cdd7a90c](https://github.com/maniator/blipit-legends/commit/cdd7a90c) · [975f97fb](https://github.com/maniator/blipit-legends/commit/975f97fb) · Manager QA in actual Chrome 158 with native 3D fullscreen and a real clock. All 66 Manage returns in two 12-inning Instant games matched the reference. Two more Classic versus 3D pairs, one aggressive with 10 steal offers and one balanced with two bunts, matched every row. At pitch 42 the drawer preserved a pinch-hit request across runner changes and export/import. A second test removed the selected candidate after using him as a runner. Both confirmed players, positions and pitch count in the subsequent export. Fixed the blank desktop picker from 1 to 15.3 contrast, retested eight selected values, 44 px touch target, 27 Linux manager tests and the refreshed Chromium baseline.

[b26d7d1c](https://github.com/maniator/blipit-legends/commit/b26d7d1c) · Independent full game in Windows Chrome 158, 1280×800, 3D native fullscreen at Fast with a real clock and muted audio. In 13 min 44 s the manager made all 33 decisions using Enter. Focus, visibility, hit testing and pause held. Boston 2, Portland 3 after 12 matched the Classic Normal log of 460 lines, SHA-256 `647fd9bbc4d7f7d2de6c36b960458f84668b2ebc8f5a03de5baaf4c10cbcfb24`. Conducted before the later drawer update.

[47ae2e43](https://github.com/maniator/blipit-legends/commit/47ae2e43) · Added Manage access from a pending fullscreen prompt and return focus after dismissal. The 80 focused test cases passed, as did TypeScript. Live review and a fresh complete managed game remain open.

[619a319f](https://github.com/maniator/blipit-legends/commit/619a319f) · [b26d7d1c](https://github.com/maniator/blipit-legends/commit/b26d7d1c) · mgrfull5 matched over all 16 virtual runs, Classic and fullscreen 3D, four speeds, keyboard at 1280×800 and touch at 390×844. Each game reached 12 innings, 460 entries and 33 decisions. At pitch 42 a pinch runner formerly answered an unrelated pinch-hitter prompt. Chrome export and reload now kept Lee at second with Patel chosen for Park. A restored synthetic combined decision updated from 77 to 78 percent using the existing strategy and runner formula. 396 focused tests passed. On desktop and 568×320 touch, actual substitutions preserved CF, SS, two opposing runners and relief eligibility.

[619a319f](https://github.com/maniator/blipit-legends/commit/619a319f) · SubstitutionPanel now resolves the occupied base and current position from the active lineup. Chosen player IDs survive reordering while eligibility and no-reentry still apply. All 33 manager and panel tests passed, including three originally failing cases.

[a65f4b6a](https://github.com/maniator/blipit-legends/commit/a65f4b6a) · [a79666e2](https://github.com/maniator/blipit-legends/commit/a79666e2) · [8de65099](https://github.com/maniator/blipit-legends/commit/8de65099) · Replaced the earlier 415-entry baseline after finding a skipped 0–0 decision. The mgrfull5 fixture now goes 12 innings, 2–3, with 460 rows and 33 decisions (7 two-strike, 2 three-ball, 12 shifts, 4 intentional walks, 4 named pinch hitters and 4 empty-bench choices). Six Instant replays matched Normal. Eight virtual-clock Classic games over all speeds and desktop keyboard and phone touch layouts matched all rows and held Next Pitch at 264 visible prompts. Explicit save and Home → Resume kept K. Patel and continued at 0–1 after declining. A Chrome worker NotificationEvent activated one matching choice and rejected stale actions. This was a synthetic event, with no OS click. Manager tests included 100 prompt, 95 notification and 244 restore checks in overlapping suites.

[7246e4e1](https://github.com/maniator/blipit-legends/commit/7246e4e1) · 30 focused checks. The command journal and 415 lines from the 11-inning mgrfull5 Normal game matched all six Instant replays, with 27 identical choices and a 2–3 final in Classic and 3D across desktop, 390×844 and 568×320. This addresses a pitch arriving ahead of the decision at a new count.

[26c570b7](https://github.com/maniator/blipit-legends/commit/26c570b7) · [4a84deb7](https://github.com/maniator/blipit-legends/commit/4a84deb7) · [eefb3c42](https://github.com/maniator/blipit-legends/commit/eefb3c42) · 139 focused checks. Chrome saved a live manager selection with the pending decision. K. Patel remained selected through Classic, 3D and fullscreen at 568×320. The clipped panel stopped counting down. Tested rotation between 390×844 and 844×390. On a separate 11-inning seed, Instant and Normal diverged before an intentional-walk prompt. This remains a release blocker.

[7af4ffbb](https://github.com/maniator/blipit-legends/commit/7af4ffbb) · Chrome 158 at 1280×800, mgrfull1, home manager, Instant, muted. Fullscreen 3D and Classic both finished Boston 6–1 Portland with identical commands, 17 decisions and 364 log entries. Separate mid-game manager, compact landscape and pinch-selection cases failed. See MGR-08, MGR-11 and MGR-12.

[3f82d9e2](https://github.com/maniator/blipit-legends/commit/3f82d9e2) protects decisions while off-route and restores focus on return. 107 focused tests passed including [DecisionPanel](../src/features/gameplay/components/DecisionPanel/DecisionPanel.test.tsx).

[Implementation](../src/features/gameplay/components/DecisionPanel/index.tsx) · [5ebdd91d](https://github.com/maniator/blipit-legends/commit/5ebdd91d) · [2ec8fb86](https://github.com/maniator/blipit-legends/commit/2ec8fb86)

- **Automated** — 218 focused tests across 12 files, including [manager controls](../src/features/gameplay/components/GameControls/GameControls.test.tsx). Type check and build passed.
- **Manual** — Existing decision actions retained. Fullscreen and complete managed games still require independent play.

### Record Changes

[dd795351](https://github.com/maniator/blipit-legends/commit/dd795351) · [791bcfd5](https://github.com/maniator/blipit-legends/commit/791bcfd5) · [5d1cb9df](https://github.com/maniator/blipit-legends/commit/5d1cb9df) · [Both reserves, outfield exchanges and a third out](broadcast-evidence/dugout-clearance.mp4) in the actual renderer. The first four scenes use substitution fixtures. At 39 s the recording switches to the saved bottom-second flyout at pitch 49. At 60 Hz the independent reviewer checked 450,018 frames from 733 cases, 0.652 m minimum player gap, 8.960 m/s peak, at least 0.55 m from the screen and no duplicates or kit mismatches. All 160 additional flyouts cleared the net by at least 0.5809 m, versus 22 incursions. Dugout structures left 928 of 960 sampled chest positions visible, up from none, across two orientations and two sizes. Both players were visible in motion. The latest nine suites passed 89 checks.

[05fd1c45](https://github.com/maniator/blipit-legends/commit/05fd1c45) · [c22e615d](https://github.com/maniator/blipit-legends/commit/c22e615d) · Independent review sampled 450,018 frames at 60 Hz across 253 seeded transitions and 480 additional cases. No duplicate identities or pairs closer than 0.62 m. The 96 camera projections went from 636 visible arrivals or disappearances to zero. [Reducer-driven scoring exits](broadcast-evidence/scoring-exits.mp4) show Fox passing the catcher at about 10 s and Dale clearing the circle and gate at 31–33 s. [Panned Free view at the stretch](broadcast-evidence/free-stretch.mp4) returns to the same orbit. Separate geometry checks found bullpen net collisions in 22 of 160 flyout variations and an obstructed bench camera. AB-07 and AB-09 remain open.

[403c88ae](https://github.com/maniator/blipit-legends/commit/403c88ae) · [05fd1c45](https://github.com/maniator/blipit-legends/commit/05fd1c45) · [c22e615d](https://github.com/maniator/blipit-legends/commit/c22e615d) · [Grand slam and handoff with sound](broadcast-evidence/loaded-plate.mp4) uses the production renderer and a scripted reducer fixture. The lead runner crossed at 7.987 s, after the wall at 6.165 s and clearance at 7.213 s. Independent sampling across 28 lineups measured at least 1.184 m between scorers. The outgoing bat held through the camera cut on all four sides and hands. Three seeded games exercised 253 transitions and 161 next-hitter cards. The relief fixture showed the outgoing pitcher, Reed entering from the bullpen and warming up, the matchup graphic and the matching native speech start and end. System speech is outside the Web Audio recordings. The 60 Hz rerun covered 310,280 frames over 480 route cases. The camera sweep went from 636 visible abrupt changes to zero in 96 comparisons across 12 views, two aspects and four half innings. All panned orbits returned intact. 251 model tests and 29 camera tests passed.

[184aa82d](https://github.com/maniator/blipit-legends/commit/184aa82d) · Independent inspection of recording K at 956.68 s showed numbers 51 and 38 merging at the near entrance after an RBI single. Reducer tracks sampled at 30 Hz measured 0.077 m between centers at the gate on seed 271828, pitch 72, and 0.283 m from a scorer to the catcher on seed 2, pitch 60. A 64-case substitution probe also found a 0.070 m plate crew gap. Four loaded home-run fixtures reached home at progress 0.630 before the 0.670 wall beat.

[51b2256f](https://github.com/maniator/blipit-legends/commit/51b2256f) · [86deb2b9](https://github.com/maniator/blipit-legends/commit/86deb2b9) · [01734c8f](https://github.com/maniator/blipit-legends/commit/01734c8f) · [Changing sides](broadcast-evidence/side-change.mp4) shows the new umpire reset. Independent review of L found both glove impacts at 187.21 and 297.46 s and the same umpire rising, standing through the change and crouching for the next battery. Both sides batted right. L also showed the dropped bat popping out at 172.30 s. `plateExchange` now carries it until the on-deck cut. `batExit.test` checks the bat on the dirt, the exact cut and a backward seek.

[51b2256f](https://github.com/maniator/blipit-legends/commit/51b2256f) · In J the umpire stayed crouched through both changes. Share the official between teams, use the reset stance through the break and walk between opposite slots. 65 checks passed including the seventh and three determinism fixtures.

[9c2daf84](https://github.com/maniator/blipit-legends/commit/9c2daf84) · [54afcaaa](https://github.com/maniator/blipit-legends/commit/54afcaaa) · [d3fb922c](https://github.com/maniator/blipit-legends/commit/d3fb922c) · [cf424e04](https://github.com/maniator/blipit-legends/commit/cf424e04) · The new NEXT label held for both exits in recording I. Long raised his arms once at 162–166 s, and both exiting players cleared the circle. Cho began practicing in the doorway at 171.43–172.10 s. The weighted routine now shares the arrival schedule with the walk and practice swing. The last 39 focused checks passed.

[857358d9](https://github.com/maniator/blipit-legends/commit/857358d9) · 130 focused checks including 344 poses during bat exchange, gear removal, on-deck and in-hole assignments, and gate spacing. Watch a full inning before accepting.

[Implementation](../src/features/gameplay/broadcast/model/transitions.ts) · [9e7e47f0](https://github.com/maniator/blipit-legends/commit/9e7e47f0) · [a796740e](https://github.com/maniator/blipit-legends/commit/a796740e) · [fa43593c](https://github.com/maniator/blipit-legends/commit/fa43593c) · [2f4060dd](https://github.com/maniator/blipit-legends/commit/2f4060dd)

- **Automated** — [Routes](../src/features/gameplay/broadcast/model/transitionRoutes.test.ts), substitutions and approach tests
- **Manual** — [Game B](#complete-game-observations) covered every plate change. Rereview gates and replacements after fixes.

### Record Floating

[cdd7a90c](https://github.com/maniator/blipit-legends/commit/cdd7a90c) · Windows Chrome native Document PiP at 1280×800. During 23.85 s away in Career Stats and the League wizard the single original scoreboard and pending decision stayed mounted with the countdown at 8 s. The action returned to the game, restored focus and K. Patel, and applied the choice once for C. Park. Export still showed Torres on second at pitch 42. Android native video PiP and OS notification taps are distinct open tests.

[bb22aaee](https://github.com/maniator/blipit-legends/commit/bb22aaee) · [15f5920c](https://github.com/maniator/blipit-legends/commit/15f5920c) · [0726496d](https://github.com/maniator/blipit-legends/commit/0726496d) · Chrome 158 on Windows, Pixel 7 emulation. In 11.85 s, hidden 3D filled 320 of 320 px instead of 236. Average rate was 15.86 versus 15.96 fps. Desktop Document PiP used 544×306 instead of 668×375 at 30 fps. The 320 px test used an 18–12 game, bottom of the 17th, bases loaded. A delayed denial of either API restored a still frame via the other. A manager prompt paused both modes through 10.85 s hidden and regained focus on return. Replay seek held 15 journal rows and a 2.1 s browser freeze resumed. Focused suites of 54, 89 and 64 passed. No physical Android battery or background result.

[bf791bff](https://github.com/maniator/blipit-legends/commit/bf791bff) · 45 checks plus the production build. Chrome 158 on Windows in Pixel 7 emulation with both APIs enabled opened a 640×452 native video. With the source hidden for 6.9 seconds, Classic advanced from 8 to 133 decoded frames and 3D from 23 to 134. Both modes kept Document PiP on desktop. Exit ended the capture track without replacing the original game. Battery and Android suspension remain unmeasured.

[6de5d0b4](https://github.com/maniator/blipit-legends/commit/6de5d0b4) · [fde72dea](https://github.com/maniator/blipit-legends/commit/fde72dea) · 26 checkpoint tests and 42 PiP tests. Chrome 158 on Windows with native output and a hidden source. Classic resumed at cursor 2 with a 1–1 count on two runs and at cursor 7 after five more pitches. 3D restored cursor 3 with two balls and a strike. A video restart previously advanced a manually paused game by three log entries. Retest stayed at 13 entries. Explicit resume advanced 154 to 194 frames with one mixer. These are desktop observations only.

[7af4ffbb](https://github.com/maniator/blipit-legends/commit/7af4ffbb) · Chrome 158 headless desktop. During 6.83 s of hidden-tab playback, native video PiP decoded 114 3D frames and 122 Classic frames with one active field mix. Document PiP advanced separately. The source-close restore failed and a forced freeze could not be confirmed. This does not verify Android.

[4b1d5603](https://github.com/maniator/blipit-legends/commit/4b1d5603) · [Browser coverage](../e2e/tests/floating-player.spec.ts) passed nine cases across desktop and emulated phone and tablet profiles. Covered moving frames, route aliases and rejected capture cleanup. No physical device was connected.

[Implementation](../src/features/gameplay/broadcast/pip) · [37872ef4](https://github.com/maniator/blipit-legends/commit/37872ef4) · [0c2f6f53](https://github.com/maniator/blipit-legends/commit/0c2f6f53) · [1206c6ef](https://github.com/maniator/blipit-legends/commit/1206c6ef)

- **Automated** — [Transport](../src/features/gameplay/broadcast/pip/destination.test.ts), visibility and player tests. 14 PiP cases and 117 visibility-related tests passed at their respective milestones.
- **Manual** — Real external window, navigation, device continuity and recovery pending. [Browser API](https://developer.chrome.com/blog/watch-video-using-picture-in-picture).

### Record Devices

[Implementation](broadcast-qa.md) · [6dcf67b1](https://github.com/maniator/blipit-legends/commit/6dcf67b1) · [1206c6ef](https://github.com/maniator/blipit-legends/commit/1206c6ef)

- **Automated** — [Playwright configuration](../playwright.config.ts) uses emulation.
- **Manual** — [Windows measurements](broadcast-qa.md#hardware-and-transport-checkpoint) and [installed desktop app](broadcast-evidence/installed.jpg). No physical handset power or thermals.

### Record Players

[0c1d9fdb](https://github.com/maniator/blipit-legends/commit/0c1d9fdb) · [90e01a6a](https://github.com/maniator/blipit-legends/commit/90e01a6a) · [f88f53e9](https://github.com/maniator/blipit-legends/commit/f88f53e9) · Character routine tests sampled 1,952 positions, plus both mirrored brush sequences over 201 frames each. Gameplay review remains open.

[Implementation](../src/features/gameplay/broadcast/characters) · [8cf57b24](https://github.com/maniator/blipit-legends/commit/8cf57b24) · [1783999e](https://github.com/maniator/blipit-legends/commit/1783999e)

- **Automated** — [Character tests and rig](../src/features/gameplay/broadcast/characters)
- **Manual** — [Faces](broadcast-evidence/faces.jpg), [equipment](broadcast-evidence/equipment.jpg) and [pipeline](broadcast-player-pipeline.md). Motion approval pending.

### Record Rig

[d264ab82](https://github.com/maniator/blipit-legends/commit/d264ab82) · [8ab9a0d7](https://github.com/maniator/blipit-legends/commit/8ab9a0d7) · [Seat visibility](../src/features/gameplay/broadcast/stadium/spectators/visibility.ts) · [Tests](../src/features/gameplay/broadcast/stadium/spectators/visibility.test.ts). Native culling beat linear Three.ez on four counterbalanced desktop and compact rounds. The initial zoom regressed. Reusing conservative bounds reduced desktop instance uploads from 681.66 to 17.37 KiB/frame and compact from 382.31 to 12.97 with 36 byte-identical views. 35 stadium checks passed. The upload follow-up did not measure FPS.

[Implementation](../src/features/gameplay/broadcast/stadium/spectators) · [609de1eb](https://github.com/maniator/blipit-legends/commit/609de1eb)

- **Automated** — Geometry tests and local Blender and Three.js comparison probes. No production adoption of alternate packages yet.
- **Manual** — MPFB and CharMorph working rigs. Independent 11-clip trial found excess full-body slip. [Comparisons](#character-trials) pending on-field validation.

### Record Pitch

[dcc0616b](https://github.com/maniator/blipit-legends/commit/dcc0616b) · [Pitcher return catches from the front and side](https://github.com/user-attachments/assets/5ce37a3d-2594-4706-a919-aef5328cf226) · Last two comparisons, seed 272 pitches 8 and 24. Both hands now receive above the chest with the web facing the descending toss. Independent comparison of eight 36-frame clips confirmed the squeeze, give and reset. The 144 combinations of build and throwing hands kept contact through 210 ms. Film stops just before the next pitch. A small elbow displacement before receipt and an 11.7 mm idle reach error on one extreme build remain under observation.

[b039ba83](https://github.com/maniator/blipit-legends/commit/b039ba83) · [Original and revised pitching side by side](https://github.com/user-attachments/assets/636ae43d-0c46-4b89-87a9-996f51fe12f6) from the same plays, both arms and multiple angles. The revised footage shows the working tree committed here. Independent film review is separate from owner acceptance.

[b039ba83](https://github.com/maniator/blipit-legends/commit/b039ba83) · The previous arm fix did not clear the owner’s motion report. A high elbow and a 230 mm return-to-idle jump reproduced independently. A lower hand break, rotating forearm, earlier glove tuck and shared set target fixed both. Across two 1,435-sample cycles at 5 ms, the largest hand drop below the elbow fell from 386 to 50 mm and the idle wrist gap to 4.6 mm. The measured grip still meets the release. The reviewer repeated 56 focused tests, inspected the four deliveries from three angles, compared the real pitching film and saw no recurrence in four live pitches and two returns. Local `pitcher-compact-delivery.mp4` covers full speed and one-third speed. `booth29/uncut29.mp4` shows the live game at 6.83, 13.20, 30.85 and 49.60 s. This is picture evidence only. The forearm is briefly horizontal, the recovery is quicker than the reference and some captured poses repeat. 92 local tests, lint, typecheck and production build passed. Owner review remains separate.

[b68fd8fe](https://github.com/maniator/blipit-legends/commit/b68fd8fe) · This revision clears the low hand and retains release contact in 884 independent samples across four pitches and three filmed angles. All 46 focused tests passed. Owner feedback and the subsequent live broadcast showed a loop around the raised elbow. The error is easiest to see at 18.4–19.1 s of the local `armLive28/complete.mp4`. PIT-04 stays open.

[0295ad09](https://github.com/maniator/blipit-legends/commit/0295ad09) · Reopened PIT-04 on the first Cruz delivery in the local TV game. With the hand still low, the previous motion reached across the back of the jersey. The earlier checks covered the released arm, the grip and the elbow through separation, leaving this part of the arm circle insufficiently tested.

[edfeb939](https://github.com/maniator/blipit-legends/commit/edfeb939) · Independent 1 ms sampling at Realistic and Slow measured release at 1,100 ms. Fastball, slider, change and curve flights took 423, 460, 481 and 510 ms. Handedness reversed horizontal movement. Actual 25 fps gameplay put fastball release to glove at about 440 ms, slider to contact at 440 ms and curve to foul at 480 ms. The clock measurements distinguish glove arrival from contact.

[0295ad09](https://github.com/maniator/blipit-legends/commit/0295ad09) · [5081590c](https://github.com/maniator/blipit-legends/commit/5081590c) · Independent retest of the published comparison at 7.80–9.53 and 26.13–27.87 s confirmed the arm descent and the trailing leg sweeping through a bent knee. Lead ankle drift rounded to zero through plate crossing. The film uses the precommit tree for 0295ad09. Separate comebacker tests passed on both throwing sides.

[0295ad09](https://github.com/maniator/blipit-legends/commit/0295ad09) · [5081590c](https://github.com/maniator/blipit-legends/commit/5081590c) · [Deliveries from the side and center field](broadcast-evidence/delivery-comparison.mp4) at game speed and quarter speed. On pitches 11, 13, 81 and 102 the revised rear stud clearance at release was 35–37 mm, down from 205–218 mm. The lead foot stayed planted and the sampled ball did not change within 1 mm. The rear knee now stays between 93 and 130 degrees during recovery. 53 targeted tests passed.

[59ed1d6c](https://github.com/maniator/blipit-legends/commit/59ed1d6c) · [6a7a4c46](https://github.com/maniator/blipit-legends/commit/6a7a4c46) · A sweep of 15,912 poses over 72 deliveries found at most 24.4 mm of glove-elbow travel per 5 ms. The worst measured pivot tread moved 1.9 mm through the plant. Independent 30 Hz gameplay and 5 ms skeletal checks covered Wynn 11/13 and Sanchez 81/102. The reviewer compared the trailing leg with [MLB Network’s delivery analysis](https://www.mlb.com/video/luis-severino-breaks-down-his-pitching-mechanics) and found a fast knee fold and arm recoil after release. See PIT-05.

[622d738c](https://github.com/maniator/blipit-legends/commit/622d738c) · [070e4612](https://github.com/maniator/blipit-legends/commit/070e4612) · Revised the set, shoulder lead, elbow path and transfer from capture to the mirrored skeleton. In the player-42 test, the peak hip and chest turns moved from 1,005 and 1,010 ms to 965 and 1,025 ms. Release remains at 1,100 ms. The first revision passed 47 checks on an isolated copy of the staged tree. The second passed 48 targeted checks and 4,420 skinned poses through release across ten builds with runners and bases empty. Further footwork and footage review is in progress.

[93f7c558](https://github.com/maniator/blipit-legends/commit/93f7c558) · [Grounder 24](broadcast-evidence/pitch-exit.mp4), normal speed from center and the side. Eight batted-play exits measured at most 0.881 mm of skinned-sole penetration through 5.5 m from the rubber. The independent reviewer confirmed the cleat stayed visible on plays 24 and 155. 89 tests passed.

[a738ca64](https://github.com/maniator/blipit-legends/commit/a738ca64) · [Center field](broadcast-evidence/pitch-center-recovery.mp4) · [Side](broadcast-evidence/pitch-side-recovery.mp4). Diagnostic cameras on the actual r8sk73 play 32. Silent, 30 fps, normal speed. Side 17 and 32 confirmed a rear-foot landing and clear release. The 87 passing checks cover plant, release, return timing and fielding. Center 24 failed visual review at the mound exit.

[936c1cd8](https://github.com/maniator/blipit-legends/commit/936c1cd8) · Independent comparison identified rear knee collapse and cleat drift during recovery. See PIT-03 through PIT-05.

[936c1cd8](https://github.com/maniator/blipit-legends/commit/936c1cd8) · [Converter and provenance](broadcast-assets.md#pitching-motion) · [Hand checks](../src/features/gameplay/broadcast/characters/pitchContact.test.ts). The isolated motion tree built and passed type checking and 387 tests across 49 files before combining the new defensive routes. The seven-build, two-handed sweep samples 133 instants per throw. [Original](broadcast-evidence/pitch-before.mp4) · [Retargeted](broadcast-evidence/pitch-after.mp4) · [Closer angle](broadcast-evidence/pitch-side.mp4). Same r8sk73 opening strike, Chrome D3D11 High, sunset, Realistic with radio sound. Original is 1206c6ef. The motion recordings use the isolated patch atop d264ab82. Continue reviewing knee direction, follow-through and the arm after release.

[Implementation](../src/features/gameplay/broadcast/model/battery.ts) · [4a8cef5d](https://github.com/maniator/blipit-legends/commit/4a8cef5d) · [a8b58c9b](https://github.com/maniator/blipit-legends/commit/a8b58c9b)

- **Automated** — [Movement](../src/features/gameplay/broadcast/model/movement.test.ts) and timing tests
- **Manual** — [Initial delivery](broadcast-evidence/receive-day.mp4). [Reference material](#character-trials) collected. New comparison pending.

### Record Assets

[Implementation](broadcast-assets.md) · [091d2df4](https://github.com/maniator/blipit-legends/commit/091d2df4) · [438521b9](https://github.com/maniator/blipit-legends/commit/438521b9)

- **Automated** — Digest and cache tests in [cache](../src/features/gameplay/broadcast/cache)
- **Manual** — [Asset ledger](broadcast-assets.md), [neural notices](broadcast-neural-voices.md#sources-and-rights). Verify each added artifact before inclusion.

### Record Field

[efe51ce6](https://github.com/maniator/blipit-legends/commit/efe51ce6) · [7fec771f](https://github.com/maniator/blipit-legends/commit/7fec771f) · The first correction slowed the shortstop pickup on 11 below the existing 120 Hz regression threshold. The adaptive hop restored the closing speed and passed the unchanged test. Independent checks found no acceleration at impact or through the last 181 ms of all 109 rolls. The previous abrupt lift on 185 and 212 is gone, with glove offsets of 3.48 and 0 mm. All 58 focused tests passed.

[f39c792a](https://github.com/maniator/blipit-legends/commit/f39c792a) · [751b6e02](https://github.com/maniator/blipit-legends/commit/751b6e02) · [e68564d8](https://github.com/maniator/blipit-legends/commit/e68564d8) · [3a409091](https://github.com/maniator/blipit-legends/commit/3a409091) · [12920d55](https://github.com/maniator/blipit-legends/commit/12920d55) · [19c22b8c](https://github.com/maniator/blipit-legends/commit/19c22b8c) · Replayed the pickup on 154 and 164 and the underhand releases on 30 and 128. The fingers unfold over 55 ms on 15 short feeds with all 47 ordinary throws unchanged. Independent review checked the cutoff and tags, found no final-hop speed gains in 3,200 additional cases, and flagged the square backhand. All 50 focused ball, hand and movement tests passed. Slide entry on 112 is back in review.

[5c144528](https://github.com/maniator/blipit-legends/commit/5c144528) · The wrist on pitch 209 used to turn 56° in 1 ms. All 62 sampled approaches now keep changes under 2.1° per ms. Film still showed the glove clipping a knee before four pickups.

[ecf7c321](https://github.com/maniator/blipit-legends/commit/ecf7c321) · [a950c031](https://github.com/maniator/blipit-legends/commit/a950c031) · [522ef763](https://github.com/maniator/blipit-legends/commit/522ef763) · [22aa6240](https://github.com/maniator/blipit-legends/commit/22aa6240) · [0f62bea4](https://github.com/maniator/blipit-legends/commit/0f62bea4) · [fb194939](https://github.com/maniator/blipit-legends/commit/fb194939) · Game replays and skinned rig sweeps covered short approaches, planted throws, trailing toes and knee clearance. The abrupt thigh turn on 112 dropped from 28.8° to 3.1° or less in 2 ms. The infield pickup no longer twists 38° at contact. Independent review measured under 6 mm of loaded shoe drift during the reset on 209, 104 and 13.

[6547085c](https://github.com/maniator/blipit-legends/commit/6547085c) · [7f46dc1f](https://github.com/maniator/blipit-legends/commit/7f46dc1f) · [03f3cfad](https://github.com/maniator/blipit-legends/commit/03f3cfad) · [Paired fielding replays, full and half speed](https://github.com/user-attachments/assets/92a41357-1390-412c-8626-3ec6542ebd32). Independent review passed the rising web, landing and tuck on 91 and 51, the dive on 16, and the glove, hand brace and recovery on 112. On 25 additional jumping catches the loaded stud moved at most 13.1 mm. On 112 the player now rises in two planted steps. Rig tests cover forward and retreating liners, the slide and both throws across the diamond. Pre-slide and pre-dive support and the final prone recovery are still under review.

[90213749](https://github.com/maniator/blipit-legends/commit/90213749) · [5e0d94ec](https://github.com/maniator/blipit-legends/commit/5e0d94ec) · DEF-05. Six games supplied 98 moving pickups across the gaps and 10 rebounds in left, center and right. No early hold or gap at the glove. Independent review followed the wall and return on 212 and the spin on 108. Two 30 fps views of 212 show the two plants, shoulder load, elbow drive, release and recovery. Both throwing hands covered across 11,256 sampled poses. All 16 outfield return and pursuit tests passed. The ten browser shards and merged report [passed on 61539e7f](https://github.com/maniator/blipit-legends/actions/runs/50581837194).

[11b93910](https://github.com/maniator/blipit-legends/commit/11b93910) · [90213749](https://github.com/maniator/blipit-legends/commit/90213749) · [Matched running catches](https://github.com/user-attachments/assets/5ce37a3d-2594-4706-a919-aef5328cf226) · First two comparisons, normal and half speed. Independent frame review of the separate yes-272-1 pitch 212 wall pickup saw the glove-side step, rear brace and forward plant at 9.43 s, before release at 9.67 s. Loaded drift fell from 444 and 568 mm to 9.6 and 8.6 mm. Peak 12.73 mm across 20 mirrored turns. Straight returns are unchanged and can still move up to 112 mm. 648 tests passed across 98 field and renderer suites through dcc0616b.

[11b93910](https://github.com/maniator/blipit-legends/commit/11b93910) · The running pose now follows each planted foot on the route clock. 641 tests in 98 suites passed. Independent real-time review of tracking shots saw the one-handed catch at 4.97 s (yes-272-1, 20), low pickup at 8.66 s (212) and high takes at 2.10 and 2.07 s (r8sk73, 140 and 208). Measured drift on the first support fell from 755, 1,080, 772 and 862 mm to 11, 12, 7 and 4 mm. Across 181 routes, 13,631 eligible samples showed opposite arm and leg drive against the torso. The throw after 212 needs more work.

[6f359dc0](https://github.com/maniator/blipit-legends/commit/6f359dc0) · [Live ninth-inning TV excerpt with isolated game sound](https://github.com/user-attachments/assets/8a9d395b-82eb-444c-89f9-d8dc15dd101a) from the same r8sk73 play as the first [matched close-up](https://github.com/user-attachments/assets/084d8a3b-7b35-4caa-bf92-caf126e64152). The PA identifies Lane before the pitch. The flight call precedes the catch and the outcome follows the glove sound. The rear foot still drags on the running approach.

[6f359dc0](https://github.com/maniator/blipit-legends/commit/6f359dc0) · [Three matched close-ups at full and one-third speed](https://github.com/user-attachments/assets/084d8a3b-7b35-4caa-bf92-caf126e64152) use actual r8sk73 plays in the replay renderer with a tracking inspection camera. Independent inspection confirmed a take beside the cap at 208, an over-the-shoulder take at 140, a foot on first at 11 and the transfer at second at 104. The glove follows the final flight tangent and the free hand comes around the thumb. A 10 ms sweep through the tuck against 1,811 skinned vertices found at most 0.16 mm penetration on the two running catches. The rig regression covers both hands on eight plays, including a cutoff and a leap. 632 tests across the model, renderer and characters passed during the revision. TypeScript, lint and the production build passed.

[9730a505](https://github.com/maniator/blipit-legends/commit/9730a505) · The reviewer checked 1,728 catches against glove pockets and found no jump over 1 mm across 8,384 possession boundaries.

[edfeb939](https://github.com/maniator/blipit-legends/commit/edfeb939) · Independent AIR review checked 1,472 trajectories including continuity and possession. Of 1,024 rolling cases 320 rebounded, with at least 22.7 mm between the centre and the front of the pad at the turn. In 56 cases the ball surface overlapped the pad by at most 14.3 mm at impact. No visible pass-through. The nearest pole was 5.56 m away. This evidence covers ball flight and possession. Defensive body motion has separate gates.

[0c69c3da](https://github.com/maniator/blipit-legends/commit/0c69c3da) · [7a04a8d8](https://github.com/maniator/blipit-legends/commit/7a04a8d8) · [057407eb](https://github.com/maniator/blipit-legends/commit/057407eb) · [184aa82d](https://github.com/maniator/blipit-legends/commit/184aa82d) · [Knob and wrist close-ups](broadcast-evidence/handle-release.mp4) at ⅛ speed on 209 and 51 compare 38a99f53 with the working changes committed as 7a04a8d8. All 167 character tests passed. Independent replay cleared the original 34 of 292 drops. Expanded testing found remaining contact in other phases. On deep drive 20 the head turned about 2° across frames 28–29 instead of 131°, but foot sliding remains. No defensive clearance is inferred.

[38a99f53](https://github.com/maniator/blipit-legends/commit/38a99f53) · [5081590c](https://github.com/maniator/blipit-legends/commit/5081590c) · [Infield deliveries and both legs of a double play](broadcast-evidence/infield-comparison.mp4) and [dive, pursuit and carom](broadcast-evidence/outfield-comparison.mp4). The left side uses a7ede169 gameplay and the right uses 38a99f53. Both use identical game-clock seeks at 30 Hz, with isolated player angles and the automatic replay lens. These are visual comparisons without audio. Six-game batting review measured 44–61 mm of rearward hip load and 7.6–16.1° of hip lead. The audit also found 34 wrist overlaps on 292 bat releases.

[3aeee0a5](https://github.com/maniator/blipit-legends/commit/3aeee0a5) · [5aa948e4](https://github.com/maniator/blipit-legends/commit/5aa948e4) · `approach.test.ts`, `pursuitTiming.test.ts`, `baseFootwork.test.ts` and `transfer.test.ts` check the approach, bag, glove and hand on the field clock. Across 98 routes the longest wait inside the last centimeter fell from 1,566 to 114 ms. Independent review of r8sk73 found first-base contact through receipt on 11 and 104. A follow-up fixed the 29° elbow pinch during the 104 relay. Late braking and other close plays still need review.

[154e75a7](https://github.com/maniator/blipit-legends/commit/154e75a7) · [2f4038c4](https://github.com/maniator/blipit-legends/commit/2f4038c4) · [Two outside swings, four views, normal and quarter speed](broadcast-evidence/batting-comparison.mp4). Fixed replay cameras compare the old and revised hitters on r8sk73 pitch 138 and 272 pitch 161. Independent rig checks measured 69 mm from ball center to bat axis at contact, 72.48 mm minimum after separation and at least 27.56 ms from a miss to glove contact. The six games include 163 fouls and 37 popups. See `bat.test.ts`, `grip` and the barrel and trajectory tests. These silent clips isolate two-strike mechanics.

[7d1242d9](https://github.com/maniator/blipit-legends/commit/7d1242d9) · [ca121804](https://github.com/maniator/blipit-legends/commit/ca121804) · [Grip comparison](broadcast-evidence/grip-review.mp4) uses the same seeded pitches, cameras and clocks, isolating shoulder and grip changes. The independent sweep checked all 581 actual swings against helmet and 4,238 face vertices at 3 ms intervals. The new minimum skin gap was 19 mm and maximum in-zone wrist bend 92.41 degrees, down from 123. The 455 contacts and 126 misses stayed correct. All 132 character tests passed.

[02430913](https://github.com/maniator/blipit-legends/commit/02430913) · Six seeded games, mixed handedness, 1 ms sampling from 16 ms before to 38 ms after contact. The closest ball centre to bat axis distance on 455 batted balls was 69.0 mm at the intended impact station. All 126 misses cleared with a 113.1 mm minimum. The sweep previously found overlaps greater than 5 mm on 307 hits. `followThrough.test` separately checks the swing crossing and later mitt arrival. This measures contact geometry only.

[3739c101](https://github.com/maniator/blipit-legends/commit/3739c101) · [4271bbc8](https://github.com/maniator/blipit-legends/commit/4271bbc8) · The outside reach now shifts the shoulder girdle and knees. In two low outside replays the leading knuckle moved from 37 and 15 mm to 64 and 62 mm up the handle. A separate integration sweep found all 126 misses lacked the crossing. The new pitch path and catcher adjustment cleared the bat at 1 ms intervals in all six games sampled, against 42 earlier intersections. The 68 focused checks included both grips, four pitch types and glove reception. Batted contacts and head clearance need further work.

[33d931a5](https://github.com/maniator/blipit-legends/commit/33d931a5) · [bb7d9399](https://github.com/maniator/blipit-legends/commit/bb7d9399) · [d7d68584](https://github.com/maniator/blipit-legends/commit/d7d68584) · [Revised dive](broadcast-evidence/field-live-dive.mp4) in live play 16. At quarter speed in the separate replay, five frames close the final gap to the glove. Live play 11 showed a misplaced throwing hand on pickup, corrected in the later replay. The sidearm release remains stiff. The tracking angle now keeps the center fielder larger while the ball is high.

[c82b7cb4](https://github.com/maniator/blipit-legends/commit/c82b7cb4) · [adf8d18b](https://github.com/maniator/blipit-legends/commit/adf8d18b) · [ef678e2f](https://github.com/maniator/blipit-legends/commit/ef678e2f) · [Swing comparison](broadcast-evidence/swing-angles.mp4). Play 11 in r8sk73, original side view at 7dddca95, then revised side and plate at 1×, close and mound views at ½×. Silent diagnostic cameras. The new bat and box share the measured dirt and line heights. Elbow clearance, grip, matched release, foot plant and reverse seek are among 101 passing checks. The comparison to real footage is qualitative. No external video included.

[7dddca95](https://github.com/maniator/blipit-legends/commit/7dddca95) · [c4a1abc3](https://github.com/maniator/blipit-legends/commit/c4a1abc3) · The before-state matchup and pitch type select a presentation-only crossing shared by pitch, ball flight and grip. Tested 36 pitches with opposite results and 32 rig and trajectory checks. Real-time and slow-motion batting film remains open.

[fafc3fea](https://github.com/maniator/blipit-legends/commit/fafc3fea) · [c562ebd1](https://github.com/maniator/blipit-legends/commit/c562ebd1) · [8dc6fd47](https://github.com/maniator/blipit-legends/commit/8dc6fd47) · [Live wall chase](broadcast-evidence/field-live-wall.mp4) · [Dive](broadcast-evidence/field-live-dive.mp4) · [Running catch](broadcast-evidence/field-live-catch.mp4). Game yes-272-1 at 1×, High, Chrome on RTX 3060, stadium mix without booth. These captures precede the cutoff revision. Independent frame review found a fast dive and a pickup without a gather. Revised outfield return and camera passed 71 checks.

[fd36e41d](https://github.com/maniator/blipit-legends/commit/fd36e41d) · [f1901b17](https://github.com/maniator/blipit-legends/commit/f1901b17) · [First-base stretch](broadcast-evidence/first-stretch.mp4) from yes-272-1 play 11, reverse-angle replay seek at 0.65×. The previous ankle check put both soles on the dirt, inside the pad. The new check samples actual shoe vertices against the 112.5 mm top. 33 contact and movement tests passed. Wall effort and camera tests passed in separate sets of 21 and 19. Full-game film review remains open.

[93bcedb3](https://github.com/maniator/blipit-legends/commit/93bcedb3) · [fdb21998](https://github.com/maniator/blipit-legends/commit/fdb21998) · Outfield wall height, return to a cutoff, reverse angle and double-play coverage. 108 targeted checks and 51 checks after the additional outside path. A staged 4,050-route sweep identified the crossing between pitcher and first baseman.

[a1f1c5e2](https://github.com/maniator/blipit-legends/commit/a1f1c5e2) · [Sliding catch](../src/features/gameplay/broadcast/characters/slidingCatch.ts) · 26 focused tests. Defensive slides and runner slides have independent contact constraints.

[a5c23366](https://github.com/maniator/blipit-legends/commit/a5c23366) · [92bbbafa](https://github.com/maniator/blipit-legends/commit/92bbbafa) · [Pursuit checks](../src/features/gameplay/broadcast/model/pursuit.test.ts) · [Flight and turf](../src/features/gameplay/broadcast/model/fairBall.test.ts) · [GLB reach](../src/features/gameplay/broadcast/characters/defensiveRig.test.ts). Isolated rig passed 79 checks. The integrated working tree passed 130 focused checks after a low rolling pickup miss of up to 73 mm was corrected. Difficult plays still need multi-view review.

[Implementation](../src/features/gameplay/broadcast/characters/poses.ts) · [d653b6fb](https://github.com/maniator/blipit-legends/commit/d653b6fb) · [b240aaa7](https://github.com/maniator/blipit-legends/commit/b240aaa7) · [0a9c35f7](https://github.com/maniator/blipit-legends/commit/0a9c35f7)

- **Automated** — [Motion](../src/features/gameplay/broadcast/model/movement.test.ts), trajectory, turns and skinned character tests
- **Manual** — [Field sequence](broadcast-evidence/field-gameplay.mp4), [scoring](broadcast-evidence/three-run.mp4) and [games A and B](#complete-game-observations). Latest swing and slide need review.

### Record Receive

[7f46dc1f](https://github.com/maniator/blipit-legends/commit/7f46dc1f) · RUN-25. Film on r8sk73, plays 201 and 202, followed each receiver to the end of the play from two sides. The bare wrist released from 1.31 to 1.96 seconds. Across 1,100 late samples including mirrored throws, wrist flex changed by at most 0.49 degrees per 4.33 ms and the ball stayed in the mitt. An apparent overlap at second resolved from the other side.

[6f359dc0](https://github.com/maniator/blipit-legends/commit/6f359dc0) · The catcher rolls the web open on low pitches. A separate 143-take sweep included 13 below 75 cm and the swinging curve at 190. The same socket tracks the ball through closure.

[f3064c2e](https://github.com/maniator/blipit-legends/commit/f3064c2e) · r8sk73 #202 originally hit a right-handed bat and helmet. New release scans over 38 hitters, four hand combinations and two bases cleared all 304 lanes, including 76 extended visor sweeps with at least 37 mm clearance. All 79 pitch returns retained the pocket and throwing hand anchors. Independent review included 87 tests, two 78-frame angles of the throw to third and live consecutive steals #251–252.

[fb4d4211](https://github.com/maniator/blipit-legends/commit/fb4d4211) · [ee20089c](https://github.com/maniator/blipit-legends/commit/ee20089c) · The catcher's mitt and bare hand now meet the same resting targets after a return and before the next pitch. The initial fix suppressed breathing. The pause regression caught that and all 60 focused checks passed after restoring the individual idle clocks. Independent 200 Hz sampling of `r8sk73` 50 and `leftbat27` 102 across six handoffs found no socket jump, with wrist movement below 0.72 mm. The earlier bare hand jumped up to 369 mm. The low curve at 190 arrived at a 643 mm pocket. All 79 non-steal cases followed the received ball through transfer and release. The masked umpire now closes only his right fist on strikes. Full-speed swinging and looking third outs in the TV game showed receipt, signal, return and cut in order at frames 1917/1929/1952/1991 and 6895/6907/6929/6968. The reviewer also compared the corrected strike close-up on pitch 50.

[1437acb1](https://github.com/maniator/blipit-legends/commit/1437acb1) · [61d5c2c3](https://github.com/maniator/blipit-legends/commit/61d5c2c3) · Linux encountered a low backhand curve with an 11.0288 mm miss. The game instance ID varied the test pitch. On a fixed lane the catcher now folds forward, leaving the ball path unchanged. Tested received pitches against the same 8 mm limit on both sides. All 34 focused Windows tests passed, and a separate 6,656-pose check of four builds found no foot drift.

[Implementation](../src/features/gameplay/broadcast/model/battery.ts) · [4a8cef5d](https://github.com/maniator/blipit-legends/commit/4a8cef5d) · [328782f9](https://github.com/maniator/blipit-legends/commit/328782f9)

- **Automated** — [Trajectory](../src/features/gameplay/broadcast/model/trajectory.test.ts) and motion tests
- **Manual** — [Before](broadcast-evidence/receive-before.webm), [day](broadcast-evidence/receive-day.mp4), [night](broadcast-evidence/receive-night.mp4), [contact](broadcast-evidence/mitt-contact.jpg).

### Record Camera

[6f359dc0](https://github.com/maniator/blipit-legends/commit/6f359dc0) · Raising the catch can shift the last frame of the pitching lens. The three replay regressions keep their reported timestamps and also search for the actual cut, check the switch on the next frame and project six more frames.

[6a18902c](https://github.com/maniator/blipit-legends/commit/6a18902c) · A reverse seek into the center-field camera used to restart its minimum hold. The first cut after resuming now kept the ball inside the lens on all 2,436 cases, down from 442 misses. Five production replays covered portrait and landscape, both sides and the sacrifice fly. Three regression cases failed before the patch and 103 tests passed after it. Independent live sweep of 378,334 samples was unchanged.

[5d1cb9df](https://github.com/maniator/blipit-legends/commit/5d1cb9df) · [9730a505](https://github.com/maniator/blipit-legends/commit/9730a505) · [Paired scoring shots with audio](broadcast-evidence/scoring-camera.mp4) show the same saved top-second situation, pitch 59, before and after. Two reducer actions with fixed random states 3 and 4 give a bases-clearing double and grand slam. The 30 Hz test in six viewports went from 57 missed touches of 114 to none, including frames within two metres of home. The reviewer repeated 240 additional home-run touches and 198 held, third-out and tag-up checks. They confirmed all seven crossings in the recording. The final lens separates the second and third scorers as they pass behind the plate. All 12 modes were reached on desktop Chrome. Key, drag, wheel, touch pan, pinch and page scroll worked, and Automatic under reduced motion matched Wide.

[38a99f53](https://github.com/maniator/blipit-legends/commit/38a99f53) · `relayCamera.test.ts` reproduced a 6.94 m live target jump at release. Live and replay now keep the thrower through release, then follow the ball. Four infield plays in both views passed alongside the portrait and seek tests.

[6d4a8ff5](https://github.com/maniator/blipit-legends/commit/6d4a8ff5) · The old cut hid the first 2.65 m of Hunt’s dash from third. The new shot follows the visible squeeze and actual departure. 42 camera checks passed. A 30 Hz replay showed the catch, Hunt over third and the crossing in that order.

[0a7fc814](https://github.com/maniator/blipit-legends/commit/0a7fc814) · An earlier Linux run passed 3,651 of 3,652 tests. After the contact correction one grounder had moved 5.04 m downfield by the follow-through. Use the same optical axis and portrait scale as the camera, then project the ball through the cut on both sides at 1440×847, 360×560 and 320×780. All 44 focused checks passed.

[Implementation](../src/features/gameplay/broadcast/renderer/cameraDirector.ts) · [94f70783](https://github.com/maniator/blipit-legends/commit/94f70783) · [b15dfbbb](https://github.com/maniator/blipit-legends/commit/b15dfbbb) · [328782f9](https://github.com/maniator/blipit-legends/commit/328782f9)

- **Automated** — [Director](../src/features/gameplay/broadcast/renderer/cameraDirector.test.ts) and camera rig tests
- **Manual** — [Earlier game](broadcast-evidence/field-gameplay.mp4). Game B missed the winning runner. Complete angle comparisons pending.

### Record Replay

[eecdcab9](https://github.com/maniator/blipit-legends/commit/eecdcab9) · The prior reverse lens hid the glove on lines to shallow right. Review of the normal-speed recordings confirmed the approach and close on 31 and 166 and the two forces on 104. Two clips lost frames before delivery, outside the reviewed catches. The sample did not include non-popup flyouts to first or third.

[edfeb939](https://github.com/maniator/blipit-legends/commit/edfeb939) · Independent Chrome 158 review included Last and Highlight replay, 20 rapid scrubs with historical scores from 0–3 to 1–3, half speed, pause and restart. A native Document PiP round trip and a Classic interruption both returned to live play. The next pitch advanced once.

[dbb04580](https://github.com/maniator/blipit-legends/commit/dbb04580) · All ten browser tests across desktop and emulated Pixel 7 passed on the Linux build, including the unchanged replay scenario, booth, audio and spoken-name editor. This is browser emulation.

[dbb04580](https://github.com/maniator/blipit-legends/commit/dbb04580) · The original Linux Pixel 7 replay check failed after the opening Classic popout left the previous result on a newly mounted 3D scorebug. A provider test reproduced it, then passed with the entry event excluded from live graphics. The six related suites passed 72 tests. Kept the browser test, timeout and expected current matchup unchanged.

[a1e4cfd4](https://github.com/maniator/blipit-legends/commit/a1e4cfd4) · [Reverse viewpoint](../src/features/gameplay/broadcast/renderer/pursuitShot.test.ts) · 57 checks across five suites, including manual direction and reduced motion.

[Implementation](../src/features/gameplay/broadcast/renderer/replay.ts) · [d014ae06](https://github.com/maniator/blipit-legends/commit/d014ae06) · [6363a340](https://github.com/maniator/blipit-legends/commit/6363a340)

- **Automated** — [Replay](../src/features/gameplay/broadcast/renderer/replay.test.ts), renderer lifecycle
- **Manual** — [Replay demonstration](broadcast-evidence/replay.mp4). Check the new PiP replay label.

### Record Score

[ceb44bbb](https://github.com/maniator/blipit-legends/commit/ceb44bbb) · The independent review recorded 348 graphics across an Instant 12-inning game. Home Player 4 finished 3 for 6 with one homer and four RBI in the 10–9 win. Before pitch 95 the seventh-inning card had him 2 for 3 with three RBI. A separate managed substitution correctly named Davis replacing Zavala. The focused renderer and model retest passed 182 tests across 26 files, including seeded determinism.

[5e20fc48](https://github.com/maniator/blipit-legends/commit/5e20fc48) · [ceb44bbb](https://github.com/maniator/blipit-legends/commit/ceb44bbb) · Independent review passed all 13 AIR requirements. Chrome 158 at 320 × 568, 568 × 320 and 1200 × 850 in both normal and fullscreen changed from 16–23 blocked points per layout to zero. [Long names on a small screen](broadcast-evidence/scoreboard-portrait.jpg) stayed readable. From [Info open on pitch eight](broadcast-evidence/decision-before.jpg), [the decision at pitch nine](broadcast-evidence/decision-arrival.jpg) closed Info, focused Protect and left ten seconds to answer. In the reverse order the countdown held at nine through 2.45 s under Info. Escape restored access and the next tick reached eight. Two browser tests passed in desktop and emulated touch. A second reviewer used keyboard only in 568 × 320 fullscreen. App and e2e type checks, lint and 112 panel and control tests passed.

[edfeb939](https://github.com/maniator/blipit-legends/commit/edfeb939) · A loaded top-second save showed all three runner identities, 37 pitches, the batter, score, 0–0 count and two outs at 320 × 568 and 568 × 320. The reviewer found no board-to-canvas overlap. Expanded Info and the Manager controls need a separate stacking and timing check.

[e93271df](https://github.com/maniator/blipit-legends/commit/e93271df) · A second review of the 58.45 s export confirmed the total of 93 and count of 0–0 after both slides, both PA announcements, a complete tag-up call and the cut between batters. This is a restored game with the automatic camera in Windows Chrome. The walk-off clip remains from 52f5bd4a.

[923842bf](https://github.com/maniator/blipit-legends/commit/923842bf) · The simulator records a separate steal without a charged pitch. The full battery animation is required by the animation specification. After a ruling, compare the pitch totals for the same defensive team and show “Pitch count unchanged” only when both are known and equal. 46 graphics and third-out tests passed. [The revised eighth](broadcast-evidence/hunt-steals-and-tags.mp4) shows the message at 21.6 and 30 s.

[Implementation](../src/features/gameplay/broadcast/ui/Scorebug.tsx) · [dca5b35b](https://github.com/maniator/blipit-legends/commit/dca5b35b) · [0bd32d05](https://github.com/maniator/blipit-legends/commit/0bd32d05)

- **Automated** — [Graphics](../src/features/gameplay/broadcast/model/graphics.test.ts), scorebug and responsive checks
- **Manual** — [Mobile inning](broadcast-evidence/mobile-inning.mp4) and game B. Recheck minimum field and fullscreen.

### Record Tradition

[6068a89b](https://github.com/maniator/blipit-legends/commit/6068a89b) · [998c53fa](https://github.com/maniator/blipit-legends/commit/998c53fa) · Independent AB review passed all 21 rows. The expanded suite checked 144 endings, 77,904 frames and a 0.90 m minimum gap. Posed meshes went from 16 intersecting frames to zero, including the six previously failing doubles and triples. Independent video of [the return to home and greetings](broadcast-evidence/walkoff-greetings.mp4) shows the runners passing at 12.7–14.9 s. Manual Home now cuts to the handshake at 14.95 s before other players leave, then returns at 19.05 s. Free and Overview had automated coverage. All 56 targeted checks passed.

[5d1cb9df](https://github.com/maniator/blipit-legends/commit/5d1cb9df) · A wider 144-case walk-off review reproduced a spacing regression in six cases. In a tied ninth with one out, bases loaded and pitch key 223, a balanced deep fly with RNG state 1 or 2 produced a three-run double or triple. The winning runner passed the next runner only 0.532 m away after the play. Identity and gestures held in the 77,904-frame review. AB-21 reopened pending separation and footage.

[403c88ae](https://github.com/maniator/blipit-legends/commit/403c88ae) · [05fd1c45](https://github.com/maniator/blipit-legends/commit/05fd1c45) · Review of recording K at 1,608–1,628 s found the music, graphic, booth and stretching after top seven. The skip fixture returned to the plate within 0.46 s and 4500 ms playback omitted the extended sequence. Independent review also checked the extra-innings cut after 2–2, Kim crossing before the 3–2 walk-off, Cruz’s 9 IP, 13 K and 2 R and the postgame stop tests. The loaded scoring clip is linked under Changes.

[ee5d3e81](https://github.com/maniator/blipit-legends/commit/ee5d3e81) · [093bc753](https://github.com/maniator/blipit-legends/commit/093bc753) · [Final at-bat with sound and greetings](broadcast-evidence/walkoff-celebration.mp4). Independent viewers saw Kim score standing, Alvarez celebrate at first, the two meet still wearing helmets and the team complete three staggered greetings. The graphic awards Cruz player of the game for nine innings with 13 strikeouts and two runs allowed. Alvarez hit the winning single. A 60 Hz sweep of 71 final plays found a peak of 9.37 m/s and no pair of centres closer than 0.90 m.

[b8c27b38](https://github.com/maniator/blipit-legends/commit/b8c27b38) · Separate palm contact times by pair. Give each player an individual turn, wave, arm pump or nod with planted feet. The paired release test failed on both previous endings. All 43 targeted checks now pass. A new recording exposed the scorer omission tracked in AB-21.

[Implementation](../src/features/gameplay/broadcast/model/transitions.ts) · [85de400b](https://github.com/maniator/blipit-legends/commit/85de400b) · [cbe0fb3c](https://github.com/maniator/blipit-legends/commit/cbe0fb3c) · [8b14b0f0](https://github.com/maniator/blipit-legends/commit/8b14b0f0)

- **Automated** — [Transition tests](../src/features/gameplay/broadcast/model/transitions.test.ts), audio and timing suites
- **Manual** — [Game B](#complete-game-observations) reached stretch, final and postgame. New recordings needed for changes and extra innings.

### Record Park

[1aa30573](https://github.com/maniator/blipit-legends/commit/1aa30573) · [Single surface test](../src/features/gameplay/broadcast/stadium/field.test.ts). Overlapping clay obscured 3,168 of 5,747 interior daylight samples and 1,512 of 2,249 at sunset. Both repeated with zero mismatches after joining the two surfaces.

[Implementation](../src/features/gameplay/broadcast/stadium) · [cded1f16](https://github.com/maniator/blipit-legends/commit/cded1f16) · [94f70783](https://github.com/maniator/blipit-legends/commit/94f70783)

- **Automated** — [Venue tests](../src/features/gameplay/broadcast/stadium) and camera tests
- **Manual** — [Lighting](broadcast-evidence/park-lighting.jpg), [wide view](broadcast-evidence/desktop-high-overview.webp).

### Record Crowd

[Implementation](../src/features/gameplay/broadcast/stadium/spectators) · [7ec4f913](https://github.com/maniator/blipit-legends/commit/7ec4f913) · [cbfc016d](https://github.com/maniator/blipit-legends/commit/cbfc016d) · [1329f5cf](https://github.com/maniator/blipit-legends/commit/1329f5cf)

- **Automated** — [Section tests](../src/features/gameplay/broadcast/stadium/spectators/section.test.ts) and pose tests
- **Manual** — [Game B](#complete-game-observations) confirmed repetitive signs and far-seat issues. Updated gameplay pending.

### Record Knees

[Implementation](../src/features/gameplay/broadcast/stadium/spectators/personBody.ts) · [609de1eb](https://github.com/maniator/blipit-legends/commit/609de1eb)

- **Automated** — 13 geometry, pose and section tests, including [ground contact](../src/features/gameplay/broadcast/stadium/spectators/pose.test.ts)
- **Manual** — [Character trials](#character-trials). CPU diagnostics passed standing soles. Independent animated review pending.

### Record Booth

[b01c5ea6](https://github.com/maniator/blipit-legends/commit/b01c5ea6) · [ad03e0ed](https://github.com/maniator/blipit-legends/commit/ad03e0ed) · MIC-05. Independent review listened to all 1,124.35 seconds of Classic Normal radio on Windows Chrome, seed organ-game-272, including system speech. All 226 outcomes, 218 scoreboard observations and 17 half-inning handoffs matched. The 359 voice starts completed. Moreno’s single at 560.60 seconds brought the score to 2–0. Both [local-voice retests](https://github.com/user-attachments/assets/a3448baa-979b-475e-aa06-5ecc5ca8e666) gave the score once and finished before the foul. Brief pops in the recording obscured no words. Their source is being checked. MIC-18 remains open.

[74bd3bc2](https://github.com/maniator/blipit-legends/commit/74bd3bc2) · [Ninth-inning tie with device audio](https://github.com/user-attachments/assets/90c745bd-9ce3-4af4-8c4e-258696081806) · ku6bz, pitch 230. Independent listening confirmed the direction call in flight, the home-run call after clearance at 17.78 s and the name, run count and 3–3 score through 24.66 s. The next batter waits until 32.28 s. Separate production runs with the lead and analyst individually muted also passed. The change in voice remains audible.

[74bd3bc2](https://github.com/maniator/blipit-legends/commit/74bd3bc2) · Independent playback review found six omissions across 40 scenarios and 24 more across 72 mix combinations. Both sets passed after the fix, plus 36 checks through the game hook. TV and radio cover muted leads, muted analysts, unavailable recordings, skip, faster speeds and walk-offs. 216 voice and commentary tests passed. The next live case is ku6bz pitch 230, a two-run homer from 1–3.

[c3c62aac](https://github.com/maniator/blipit-legends/commit/c3c62aac) · [b01c5ea6](https://github.com/maniator/blipit-legends/commit/b01c5ea6) · [Opening matchup](https://github.com/user-attachments/assets/0487fa0f-25be-4de3-ad11-ac48a20ad06f) and [Lakewood goes up 2–0](https://github.com/user-attachments/assets/a9283f05-79c3-4810-91cb-5765a693597e) · Checked Classic Normal radio with Windows output over 226 pitches of organ-game-272. The prior omissions at 114, 158 and 199 were resolved. A video capture stall and two brief whole-mix losses limit the recording. Delaying synthesis by 2.3 s on pitch 13 reproduced a missing inning reply. Repeating with the recorded strike three restored “Middle of the first. No score.” before the next pitch. 211 tests in 25 suites passed.

[c3c62aac](https://github.com/maniator/blipit-legends/commit/c3c62aac) · The first retest of all 226 pitches found a 340 s inning gap, an unnamed home team, a first visiting pitcher identification in the eighth and two anonymous first-pitch popouts. Radio now supplies the matchup on the opening counts and shortens the inning handoff, including strikeouts that strand runners. Both of the popouts identify the hitter. 199 commentary tests passed across 24 files, plus lint, TypeScript and production build. The next isolated Windows listening pass is independent of these checks.

[eabc2e30](https://github.com/maniator/blipit-legends/commit/eabc2e30) · [a9dbaa93](https://github.com/maniator/blipit-legends/commit/a9dbaa93) · Full Classic Normal radio, alternate pair, organ-game-272, isolated Windows process sound. The two-out single on pitch 114 now names Moreno and calls Lakewood two to nothing from 562.518 to 565.38 s, ahead of the bat at 566.198 s. All 226 effects and 359 voice starts accounted for. The inning and matchup omissions remain open.

[a9dbaa93](https://github.com/maniator/blipit-legends/commit/a9dbaa93) · Independent [3D TV game audio and video](https://github.com/user-attachments/assets/d34d4d4b-1637-4f49-9c29-36e8f1f70964) in Windows Chrome, 271828 after the stretch. The previous cold voice clipped the name. The abbreviated device fallback now finishes Lee Hunt at 33.0 seconds in the full capture. The analyst clears at 58.603 and the full prepared Marcus Rivera PA plays at 58.781–62.906, before the 66.651 catch. 85 tests passed. Delaying device startup by 2,032 ms still fit, a three-second stall canceled and rapid skip plus replay did not restart the introduction. Device durations are estimates.

[eabc2e30](https://github.com/maniator/blipit-legends/commit/eabc2e30) · A late voice skipped the radio score after an eighth-inning sacrifice fly and a fifth-inning single. Short radio calls now carry the score if the recorded handoff cannot play. An independent reviewer heard the 2–2 tie and the 2–0 insurance run in Windows Chrome with synthesis delayed 2.3 s. Both finished once after the update, before the next count. Local `radio-score-replays.mp3` includes the neural comparison and both device fallbacks. The device reads are still audibly synthetic. 152 tests in 11 suites, lint, format and typecheck passed. Longer multi-run calls were condensed after timing comparisons. The full Classic recording predates this change.

[cb6531f6](https://github.com/maniator/blipit-legends/commit/cb6531f6) · Independent Classic tests distinguished a canceled final score from a missing eighth-inning score. The final-call budget only changes on game over. The separate radio fallback at the 2–2 sacrifice fly remains open in MIC-05.

[403c88ae](https://github.com/maniator/blipit-legends/commit/403c88ae) · The [recorded broadcast](broadcast-evidence/loaded-plate.mp4) moves from a grand slam to the number 11, first base introduction of Alex Park at about 25–29 s. This verifies PA placement. The grand-slam call still lacks the requested intensity.

[6bb76b59](https://github.com/maniator/blipit-legends/commit/6bb76b59) · [4bf80107](https://github.com/maniator/blipit-legends/commit/4bf80107) · [f1d68e2f](https://github.com/maniator/blipit-legends/commit/f1d68e2f) · After a recorded homer or walk-off call, a pending local score response may use 300–720 ms of the crowd break if five seconds remain to speak. The usual wait is unchanged. 136 targeted tests passed. Direct browser PCM from both local pairs confirmed the complete words after a catch and a three-run homer. The [earlier live recording](broadcast-evidence/live-long-tv.mp4) demonstrates the original pause.

[6c722aa8](https://github.com/maniator/blipit-legends/commit/6c722aa8) · [Live three-run homer and the next introduction](broadcast-evidence/live-long-tv.mp4). The fullscreen TV recording on 5aa948e4 uses seed yes-272-1, Realistic, a local voice pack and both browser audio buses. The score and batter match. There was a 2.008 s gap between the observation and the call. Keep expressiveness and live timing open.

[0157e1b1](https://github.com/maniator/blipit-legends/commit/0157e1b1) · [093bc753](https://github.com/maniator/blipit-legends/commit/093bc753) · [Restored eighth with the tag-up call](broadcast-evidence/hunt-steals-and-tags.mp4). The two local banks now contain 176 cues each. The new observation takes 1.33 and 1.43 seconds. All first 175 cues in each retain the same offsets and decoded samples. At 0:45 the booth identifies third after the visible break. The sac-fly callback comes after the run, then Tess confirms the tie and the PA introduces Blake.

[94ccbc4f](https://github.com/maniator/blipit-legends/commit/94ccbc4f) · [Tying run and next introduction](broadcast-evidence/eighth-rally.mp4) and [walk-off at 3–2](broadcast-evidence/ninth-winner.mp4). Two independent listeners checked these restored TV sequences. Grant and Tess recall the sacrifice fly only after Rivera earns the credit. The PA introduces Blake after the analyst finishes. In the ninth the booth identifies Kim before the winning hit and waits for his step over home. Both mixes peak near −6.1 dBFS. These excerpts leave the full radio and alternate device reviews open.

[ddb91e06](https://github.com/maniator/blipit-legends/commit/ddb91e06) · After hearing the lead omit a final syllable in the tie call, two reviewers auditioned alternate complete lines. The chosen callback took 3.21 s for the original pair and 3.63 s for the second. Nine focused tests passed. The mixer now has time for the final reply and an already prepared PA.

[41dac811](https://github.com/maniator/blipit-legends/commit/41dac811) · [193cd2b1](https://github.com/maniator/blipit-legends/commit/193cd2b1) · [a8e6a077](https://github.com/maniator/blipit-legends/commit/a8e6a077) · In the restored eighth the booth heard its earlier suggestion pay off. Both listeners heard a missing final word in the lead’s sacrifice fly. The full prepared PA played 60.364–63.969 s with Blake’s number, position and name, followed by the first strike at 67.087. 243 booth and walk-up tests passed. `radio.ts` uses the occupied lead base and roster for a two-out tying situation. 19 context tests passed.

[01fb3114](https://github.com/maniator/blipit-legends/commit/01fb3114) · [bc50c388](https://github.com/maniator/blipit-legends/commit/bc50c388) · [dd6327d7](https://github.com/maniator/blipit-legends/commit/dd6327d7) · `analyst.ts` and `plan.ts` leave space after scoreless halves and vary reports of an unchanged lead. `renderer/liveCalls.ts` checks the break, the grounder through the infield and the runner heading home against visible travel. Heard both breaks on the restored eighth and two observations before the ninth-inning ruling. The winner still needs a stronger crowd and more convincing vocal emphasis.

[8da5498f](https://github.com/maniator/blipit-legends/commit/8da5498f) · [c4d6212b](https://github.com/maniator/blipit-legends/commit/c4d6212b) · [fac33ae8](https://github.com/maniator/blipit-legends/commit/fac33ae8) · A separate reviewer listened to the 36 min 16 s Web Audio recording K, most at 1.5× with key moments at 1×. [Walk-off](broadcast-evidence/live-walkoff.mp4) and [consecutive steals](broadcast-evidence/live-steals.mp4) from seed r8sk73 at Realistic speed. The final 3–2 and hitter were correct. Eight native device speech events are outside the captured mix. The repeat steal prompted the [new linked response](broadcast-evidence/back-to-back.mp4) in N, restored before pitch key 200 and replayed through both steals. Independent review confirmed contact before the scorebug changes on frames 853 and 1114, followed by the fly-ball observation with one out. The earlier score wrap, anticipation, emotional delivery and celebration remain open.

[86deb2b9](https://github.com/maniator/blipit-legends/commit/86deb2b9) · [Wall call](broadcast-evidence/wall-call.mp4) from L on 51b2256f, seed yes-272-1 at Realistic Broadcast with the automatic camera. Two listeners checked the opening, Grant's clearance call at 157.21 s and Tess naming Bryce Long, the three runs and Lakewood’s 3–0 lead at 159.41–164.14 s. Delivery remains restrained. The captured Web Audio mix excludes two operating-system speech lines.

[7ce43ab4](https://github.com/maniator/blipit-legends/commit/7ce43ab4) · J had a correct call at the wall but omitted the scoring detail. The more concise reply uses the existing 9.9 s home-run exchange for a paced field reveal. Two failing tests went green and 88 related tests passed.

[5cd2d4fd](https://github.com/maniator/blipit-legends/commit/5cd2d4fd) · [04b30e1f](https://github.com/maniator/blipit-legends/commit/04b30e1f) · [b2423a0c](https://github.com/maniator/blipit-legends/commit/b2423a0c) · H and I had ten audible introductions, including Romero and Long, with distinct analyst observations on Hayes and Blake. Updated lead changes, scoring-position and consecutive routine count lines use the actual score, runners and matchup. 179 focused checks passed.

[1f10559e](https://github.com/maniator/blipit-legends/commit/1f10559e) · Updated the situational test to use the numeric base occupancy type from the simulation. The preceding Linux production build passed 2,348 gameplay and save tests. Rerun the static type check on this change.

[5cd2d4fd](https://github.com/maniator/blipit-legends/commit/5cd2d4fd) · [04b30e1f](https://github.com/maniator/blipit-legends/commit/04b30e1f) · 38 focused PA and canvas tests and 162 commentary tests. In recording G the wall call matched the scorebug at 152.55 seconds, but the analyst repeated two introductions. Two other PA calls yielded to the booth and never returned. The new handoff reserves four seconds for a name, allows a breath after the booth and expires before the next pitch. Verify by listening.

[Implementation](../src/features/gameplay/broadcast/commentary) · [cbe0fb3c](https://github.com/maniator/blipit-legends/commit/cbe0fb3c) · [c8380236](https://github.com/maniator/blipit-legends/commit/c8380236) · [1b3339d4](https://github.com/maniator/blipit-legends/commit/1b3339d4) · [3bbea5ea](https://github.com/maniator/blipit-legends/commit/3bbea5ea)

- **Automated** — [Commentary tests](../src/features/gameplay/broadcast/commentary) and roster checks
- **Manual** — [Full games](#complete-game-observations), [earlier exchanges](broadcast-evidence/studio-exchanges.mp3). Names and repetition remain open.

### Record Voices

[7f3db94f](https://github.com/maniator/blipit-legends/commit/7f3db94f) · The new Blake groundout rendered in 1.04 seconds on pitch 156. The next Brooks call stayed intact. The alternate read on 16 also retained both local voices. All 222 commentary tests passed.

[416f96b3](https://github.com/maniator/blipit-legends/commit/416f96b3) · 221 commentary and speech tests passed. Independent listening to both local retests found no voice swap on the seventh-inning strikeout or the 2–1 final. The full-game and forced-delay checks remain separate from delivery quality.

[ad03e0ed](https://github.com/maniator/blipit-legends/commit/ad03e0ed) · A repeat 226-delivery game captured 361 turns and 218 matching scoreboard checks. The corrected recorder showed no pops. The in-page ambience remained continuous through the three 31 ms output gaps on native voice changes. Review at 9:19, 13:07 and 18:24 confirmed the score and both speaker swaps.

[b01c5ea6](https://github.com/maniator/blipit-legends/commit/b01c5ea6) · [ad03e0ed](https://github.com/maniator/blipit-legends/commit/ad03e0ed) · [Local booth on the 2–0 single](https://github.com/user-attachments/assets/a3448baa-979b-475e-aa06-5ecc5ca8e666) · The 18:44 Classic Normal radio retest on b01c5ea6 reproduced a device switch at pitch 114. On ad03e0ed, the selected play-by-play take covered the 1.75 s local render. The analyst then named Joel Moreno, the team and score before the next pitch. A separate 3.4 s synthesis delay triggered one device read with all facts intact. 218 voice tests passed across 25 suites.

[ae7557e0](https://github.com/maniator/blipit-legends/commit/ae7557e0) · [2acc99ca](https://github.com/maniator/blipit-legends/commit/2acc99ca) · [Walk-off and replay with sound](https://github.com/user-attachments/assets/d1ec4205-1353-4c36-8af5-6ce77669a9d2) · 30nl0i, pitch 351, bottom 12. Independent review of two production recordings heard the deep drive, one home-run call and one roar. Both scores change from 9–7 to 9–10 within one frame. FINAL waits for the trot. Seeking back restores 9–7 with runners on first and third. The exact crossing falls between capture frames. The 384 renderer cases check that boundary directly. PiP coverage used the rendering interface.

[ae7557e0](https://github.com/maniator/blipit-legends/commit/ae7557e0) · [2acc99ca](https://github.com/maniator/blipit-legends/commit/2acc99ca) · On an independent walk-off fixture, TV showed 2–5 while the line score stayed at 2–1 for 15 s. Seeking into the trot kept replay and PiP at 2–1. All four reproductions now pass. The stadium, floating picture and replay share one immutable score frame. The line score uses the official hit and runs without releasing prompts or FINAL. Twelve further manager and timing checks passed. A separate camera sweep found 20 of 24 Fast cuts missed clearance at 30 fps. Sampling the crossed wall on the first result frame passed 192 of 192 camera checks and 384 of 384 renderer checks at 15–60 fps with graphics and actor loading mocked. 158 focused repository tests across 8 suites, lint, TypeScript and the production build passed.

[fe89f37e](https://github.com/maniator/blipit-legends/commit/fe89f37e) · After 24 auditions, appended two local live calls per pairing. The two existing MP3s grew by 24,000 and 25,920 bytes. Earlier cues remain sample-identical. All 247 targeted tests passed, including mute, interruption, cue windows, fallback and timing. Review the actual game independently of the edited auditions.

[e42b7b02](https://github.com/maniator/blipit-legends/commit/e42b7b02) · The voice worker returned clean float takes with peaks above one. `neural.ts` now allows the existing peak and RMS adjustment in `voiceBank.ts` to handle those samples. `exchange.ts` lets the selected booth cover an intentional pass while preparing the batter detail. All 195 speech tests passed. Chrome 158 routed eight previously missed turns to Web Audio in an isolated local worker test using 1,450 ms routine reveals. That run included the actual Romero intentional pass, separate from the whole-game listening pass.

[b2423a0c](https://github.com/maniator/blipit-legends/commit/b2423a0c) · Independent listening compared two sets of alternate neural calls for both pairings. The clearest second-set home run takes were still restrained and other takes introduced extra syllables. Kept existing banks pending a stronger, intelligible performance.

[a6003324](https://github.com/maniator/blipit-legends/commit/a6003324) · [8bb92ca6](https://github.com/maniator/blipit-legends/commit/8bb92ca6) · In the repeat TV recording Grant and the audience reacted to visible wall clearance at 152.404 s, Tess finished the 3–0 score at 159.642 s and the old scorebug persisted until 168.17 s. The subsequent overlay and PiP correction passed 76 checks. Verify against the combined recording.

[c13a0543](https://github.com/maniator/blipit-legends/commit/c13a0543) · [5c3a3fca](https://github.com/maniator/blipit-legends/commit/5c3a3fca) · [a6003324](https://github.com/maniator/blipit-legends/commit/a6003324) · Cue selection now includes counted runs, tying runners, pressure and visible flight direction. Review of the first 317 s in 3D found the call after the trot rather than at clearance. New draw callback and crowd timing passed 90 checks including skip, pause and replay. Full listening still open.

[2e1e1efd](https://github.com/maniator/blipit-legends/commit/2e1e1efd) · [Directed performance samples](broadcast-evidence/directed-calls.mp3) · 59 tests, 519 cue boundaries and 57 auditioned cuts across three banks. Walk-off gaps measured 477, 464 and 489 ms. Some neural reactions remain less emphatic than Studio. Separate live-game review required.

[Voice comparison and WASM trials](broadcast-voice-comparison.md)

[Implementation](../src/features/gameplay/broadcast/commentary/pack) · [438521b9](https://github.com/maniator/blipit-legends/commit/438521b9) · [9be813d8](https://github.com/maniator/blipit-legends/commit/9be813d8) · [3bbea5ea](https://github.com/maniator/blipit-legends/commit/3bbea5ea)

- **Automated** — [Worker and pack tests](../src/features/gameplay/broadcast/commentary/pack) and [latency](broadcast-neural-voices.md#measured-comparison)
- **Manual** — [Actor samples](broadcast-evidence/neural-voice-check.mp3), [games A–D](#complete-game-observations). Big calls still lack emphasis.

### Record Audio

[eabc2e30](https://github.com/maniator/blipit-legends/commit/eabc2e30) · [870bfebe](https://github.com/maniator/blipit-legends/commit/870bfebe) · [7c2723f7](https://github.com/maniator/blipit-legends/commit/7c2723f7) · Independent review of Windows game-process stereo at 48 kHz covered all 1,137.28 seconds of Classic Normal radio (organ-game-272, 226 pitches) and 2,194.64 seconds of Realistic 3D TV (r8sk73). The listener heard the device and local voices, no clipped peaks, overlapping turns or distracting gaps in the stadium bed. The 318.15-second recapture of the finish peaked at −5.84 dBFS. A click at 2,120.384 seconds in the original process recording was absent from the source buses and repeat. Windows clock shifts shortened several recorded words. 204 radio checks passed after correcting the delayed score test. Voice quality and PA completion are separate gates.

[870bfebe](https://github.com/maniator/blipit-legends/commit/870bfebe) · The radio score moved into the lead call. CI caught an outdated team pronunciation assertion on the analyst turn. The new assertion checks the spoken team override in the scoring call. All 204 commentary checks passed locally. The first full TV capture reached the walk-off but had two multi-second gaps in the ninth, so it does not verify continuous video.

[dc3d16ba](https://github.com/maniator/blipit-legends/commit/dc3d16ba) · Isolated Windows process capture on Classic radio with seed `organ-game-272` included all 41 Windows voice turns. Across 1,137.28 seconds no clipped samples or overlapping turns were measured. Peak was −3.89 dBFS and the bed continued between voices. The reviewer heard four brief compressed syllables near capture clock corrections. Local `radio28/synced.mp4` retains the end card. The missing 2–0 score was separately reproduced and retested.

[00120943](https://github.com/maniator/blipit-legends/commit/00120943) · [5d1cb9df](https://github.com/maniator/blipit-legends/commit/5d1cb9df) · [cb6531f6](https://github.com/maniator/blipit-legends/commit/cb6531f6) · Independent review included 169 mixer, visibility, PiP and playback checks, 18 stereo orientations, [steals](broadcast-evidence/steal-calls.mp4) and [the winning run](broadcast-evidence/walkoff-celebration.mp4). Hidden playback suspended without stale cues. The same live context continued in native Chrome Document PiP and stopped on return to a hidden tab. One 48 kHz park mix stopped its beds at 20.131 s, analyst at 26.171 s and cheer at 29.481 s. A restore at 229 did not replay them. In Classic Slow, one-out sacrifice flies in the eighth with r8sk73 at pitch 203 and hdmahe at 245 tied it 2–2 or made it 6–2. After the score was visible, the tie was 2.24 dB stronger in the first 800 ms and 4.93 dB stronger in the next 800 ms. Both TV calls were audible. Radio sometimes lost the second line on device fallback. Windows Chrome separately canceled a final score at the old speech deadline. After 58 checks, real Zira completed both bank combinations in 5.735 and 5.720 s, and a 12th-inning 10–9 homer call in 4.269 s. Mute and Home canceled within 46 ms. Native voice end callbacks verify completion separately from Web Audio.

[00120943](https://github.com/maniator/blipit-legends/commit/00120943) · [5d1cb9df](https://github.com/maniator/blipit-legends/commit/5d1cb9df) · Independent listening heard the corrected footfalls after the fly, single and double in the 102.54 s TV run. A separate 93 s stereo recording contained 4,464,000 frames at 48 kHz, peaked at −12.315 dBFS and matched the pan direction on all 18 off-center cues. No channel errors. Two organ replies were still faint under the booth, so the optional inning summary now yields to an audible answer. Muting the crowd preserves the wrap. The two new tests failed before the change and 87 checks passed afterward. Whole-game mix review continues.

[184aa82d](https://github.com/maniator/blipit-legends/commit/184aa82d) · Independent full listens included the 368.57 s Classic organ game at Normal and the 2,175.86 s recording K, reviewed at 1.5× with normal-speed checks. The visitor gasp repeated at 164.12, 169.32 and 172.80 s in Classic. On K the booth exceeded the entire stadium by 26–30 dB at three clap beats near 474 s. The isolated stadium and combined game mix differed audibly. These remain open findings.

[70e40070](https://github.com/maniator/blipit-legends/commit/70e40070) · [52f5bd4a](https://github.com/maniator/blipit-legends/commit/52f5bd4a) · [093bc753](https://github.com/maniator/blipit-legends/commit/093bc753) · A transient pause while the final play entered the queue stopped and restarted both loops. Five regression cases failed before the fix. 99 focused tests now pass. In the [corrected ninth](broadcast-evidence/walkoff-celebration.mp4), both loops start once and end together nine seconds after the ruling. A separate listener heard no seam. The short cheer and organ resolve after the 3–2 call.

[37b4959f](https://github.com/maniator/blipit-legends/commit/37b4959f) · In the 3D broadcast, a close late game and a sprint down the third-base line initiate an uncertain swell based only on current position and heading. The 129 focused checks include cancellation and Classic. In a restored ninth the isolated stadium bus during the last 200 ms rose from −39.6 to −32 dBFS. The cheer followed the step over home.

[04eba796](https://github.com/maniator/blipit-legends/commit/04eba796) · The shared `homeCelebration` rule uses only the observed score. The 89 mixer, Classic and renderer tests cover late ties, leads, insurance runs and the final crowd, plus cancellation. After the voice routing change the 0-for-3 Alvarez line is audible on the local Web Audio mix in the restored ninth.

[42af9c03](https://github.com/maniator/blipit-legends/commit/42af9c03) · [52bf524a](https://github.com/maniator/blipit-legends/commit/52bf524a) · [76248ba7](https://github.com/maniator/blipit-legends/commit/76248ba7) · [Both live calls on the steals](broadcast-evidence/steal-calls.mp4) and [the winning run and score](broadcast-evidence/walkoff-calls.mp4) from restored r8sk73. Two listeners heard clean cleat attacks and a sustained walk-off response beneath the final score. The four suites passed 88 tests including Classic, forced settlement, pause and mute. The two Web Audio mixes peaked at −6.16 and −6.06 dBFS. The speaker and system TTS path is separate.

[Stadium hook tests](../src/features/gameplay/hooks/useStadiumAudio.test.tsx) cover lifecycle and late mounts.

[Implementation](../src/features/gameplay/broadcast/audio) · [ce365f53](https://github.com/maniator/blipit-legends/commit/ce365f53) · [d1564f69](https://github.com/maniator/blipit-legends/commit/d1564f69) · [8b14b0f0](https://github.com/maniator/blipit-legends/commit/8b14b0f0)

- **Automated** — [Mixer tests](../src/features/gameplay/broadcast/audio/index.test.ts) and stadium hooks
- **Manual** — [Classic radio](broadcast-evidence/classic-radio.mp3), [3D gameplay](broadcast-evidence/studio-gameplay.mp4), [full games](#complete-game-observations).

### Record Render

[cb3d62d5](https://github.com/maniator/blipit-legends/commit/cb3d62d5) · [Reproduction and comparisons](broadcast-crowd-comparison.md) · repeated four renderer variants on D3D11. Native reduced the pitching view from 3,452,249 to 621,074 triangles and 191 to 122 calls. The isolated build and type checks passed, plus 680 broadcast tests in 101 files.

[2f4060dd](https://github.com/maniator/blipit-legends/commit/2f4060dd) · Chrome 158 headless, D3D11 RTX 3060, 1280×800 Auto, warmed TV audio, Realistic, r8sk73. 296 events, 2–3 final, 130,136 frames over 2,170.418 seconds, 59.96 FPS mean, 32.65 FPS 1% low, GPU 3D average 17.17%, next frame p95 19.4 ms across 146 UI toggles. Diagnostic only, before the new crowd and PiP.

[Implementation](../src/features/gameplay/broadcast/renderer) · [6d40021e](https://github.com/maniator/blipit-legends/commit/6d40021e) · [b5dc48de](https://github.com/maniator/blipit-legends/commit/b5dc48de) · [37872ef4](https://github.com/maniator/blipit-legends/commit/37872ef4)

- **Automated** — [Quality](../src/features/gameplay/broadcast/renderer/quality.test.ts) and renderer lifecycle tests
- **Manual** — [Desktop hardware](broadcast-qa.md#hardware-and-transport-checkpoint) and [architecture](architecture.md). Remeasure latest code.

### Record Offline

[Implementation](../src/features/gameplay/broadcast/cache) · [29fbfe3a](https://github.com/maniator/blipit-legends/commit/29fbfe3a) · [6dcf67b1](https://github.com/maniator/blipit-legends/commit/6dcf67b1)

- **Automated** — [Corruption and recovery tests](../src/features/gameplay/broadcast/cache)
- **Manual** — [Installed desktop](broadcast-evidence/installed.jpg), [speech cache](broadcast-neural-voices.md). Repeat after new builds.

### Record Mobile

[Implementation](../src/features/gameplay/components) · [a1934faa](https://github.com/maniator/blipit-legends/commit/a1934faa) · [2fa255b8](https://github.com/maniator/blipit-legends/commit/2fa255b8) · [4e46ed6f](https://github.com/maniator/blipit-legends/commit/4e46ed6f) · [47e4146e](https://github.com/maniator/blipit-legends/commit/47e4146e)

- **Automated** — [Layout](../e2e/tests/layout.spec.ts) and [touch tests](../e2e/tests/touch-targets.spec.ts). Touch failures under repair.
- **Manual** — [Phone comparison](broadcast-evidence/mobile-before-after.jpg) and [league](broadcast-evidence/league-webkit.jpg). Emulation only.

### Record Stats

[802b58b3](https://github.com/maniator/blipit-legends/commit/802b58b3) · Independent Career Stats checks covered the empty team list, a team with no games, and a complete-game pitcher with zero saves. 45 unique desktop checks including four Linux snapshots, plus eight emulated Pixel 7 and iPhone 15 checks, passed without retries. No snapshot rewrites.

[Implementation](../src/features/careerStats) · [47e4146e](https://github.com/maniator/blipit-legends/commit/47e4146e)

- **Automated** — [Career bugs](../e2e/tests/qa-bugs.spec.ts) and [team summary](../e2e/tests/team-summary.spec.ts). 2 of 28 desktop layout and history cases failed.
- **Manual** — Reproduced no-history expectation mismatch. Investigate intermittent navigation failures.

### Record Checks

[38a99f53](https://github.com/maniator/blipit-legends/commit/38a99f53) · All 587 model, character and renderer tests passed in a clean archive of the commit with two workers. One full-game test exceeded five seconds in a concurrent recording run. The same test with the same limit passed in 3.43 s on a separate run.

[923842bf](https://github.com/maniator/blipit-legends/commit/923842bf) · [e93271df](https://github.com/maniator/blipit-legends/commit/e93271df) · [3d2d7981](https://github.com/maniator/blipit-legends/commit/3d2d7981) · [c1ea5ac8](https://github.com/maniator/blipit-legends/commit/c1ea5ac8) · Linux production build, types, cycles, lint, formatting and 3,728 tests across 308 files passed on 923842bf. Coverage measured 93.42% statements, 92.50% branches and 92.72% functions. The revised eighth-inning recording received a second independent timing and listening review. Against the same build the revised tests passed 18 desktop and Pixel 7 browser cases including sound, fallbacks, replay and offline plus six manager cases. Types, formatting and lint passed on the two updated specs. Remote CI and lint passed on 923842bf. The three Chromium job failures there shared a stale console assertion. See MGR-20.

[923842bf](https://github.com/maniator/blipit-legends/commit/923842bf) · The Linux production build passed all 3,728 tests in 308 files. Coverage reached 93.42% statements, 92.50% branches and 92.72% functions. Both type checks, circular dependencies, lint and formatting passed. GitHub CI and lint also passed at this source revision.

[2e24c9b4](https://github.com/maniator/blipit-legends/commit/2e24c9b4) · [61d5c2c3](https://github.com/maniator/blipit-legends/commit/61d5c2c3) · Linux production build and all 3,701 tests across 306 files passed, with 93.36% statements, 92.52% branches and 92.65% functions. Both type checks and cycles passed. The added catcher lane assertions passed on Linux and Windows. Independent review also reran 95 targeted tests.

[17de5c0e](https://github.com/maniator/blipit-legends/commit/17de5c0e) · The Linux build passed 3,672 tests across 304 files with 93.28% statement, 92.44% branch and 92.59% function coverage. Both typechecks, cycle detection, lint and formatting passed. This run did not execute browser journeys.

[3739c101](https://github.com/maniator/blipit-legends/commit/3739c101) · [4271bbc8](https://github.com/maniator/blipit-legends/commit/4271bbc8) · A Linux coverage run found an outside-corner hand separation and several 5 s timeouts during concurrent captures. Stopped that run. The hand error is fixed, the timed-out cases passed in focused groups and the fresh coverage run has a bounded worker heap and 20 s per test.

[55b76eb2](https://github.com/maniator/blipit-legends/commit/55b76eb2) · The first cf424e04 Linux archive passed build, both type checks, lint and formatting but reported nine dependency cycles. Moved PA playback outside roster lookup and moved shared definitions into the existing type and geometry modules. Recheck on Linux Node 24 found zero cycles in 806 files. TypeScript and 29 targeted tests passed.

[b59f551d](https://github.com/maniator/blipit-legends/commit/b59f551d) · Linux archive ef678e2f with the two test updates passed 2,130 gameplay tests in 201 files. The dropped bat stays on the ground at the box while the hitter runs. The component harness stubs the delayed pregame call. Integrated rerun pending.

[7af4ffbb](https://github.com/maniator/blipit-legends/commit/7af4ffbb) · [8cbc76a2](https://github.com/maniator/blipit-legends/commit/8cbc76a2) · A Linux build and typecheck plus 2,123 passing gameplay tests in 200 files on 7af4ffbb. On that production build 11 layout and Help and save-target tests passed across desktop and emulated touch devices with the revised Playwright tests.

[a6003324](https://github.com/maniator/blipit-legends/commit/a6003324) · A separate Git archive built in Linux with a successful TypeScript check and all 995 broadcast, gameplay hook and utility tests passing. This run precedes the latest throw to third and does not cover the repository-wide browser suite.

[a900be1a](https://github.com/maniator/blipit-legends/commit/a900be1a) · Linux production build plus type check after the literal-union correction. 722 tests passed in 112 broadcast suites at two workers. One initial timeout at three workers in slidingCatch. Earlier cb3d62d5 passed 11 desktop browser checks.

[Implementation](../e2e/tests) · [13d58029](https://github.com/maniator/blipit-legends/commit/13d58029) · [2ec8fb86](https://github.com/maniator/blipit-legends/commit/2ec8fb86)

- **Automated** — [Earlier workflow](https://github.com/maniator/blipit-legends/actions/runs/50357645490) passed three WebGL shards, Chromium shard 2 and league. The other five failed.
- **Manual** — Inspect snapshot changes and all final runs. No waiver for unstable tests.

## Complete game observations

The full-length recordings are local review material. Published extracts are linked in the records above. Independent visual and listening passes found the following issues. Each result applies to the recorded build.

- **A** — 3D, sunset, high quality, 2–1, revision 58685946. Native Windows speech was outside the Web Audio recording.
- **B** — 3D Radio, 44eb0746, seed r8sk73. The reviewers followed 73 plate appearances and 18 half-innings to a two-out 3–2 walk-off. The camera missed the winning runner. The native final call was interrupted. Behind the plate, knees overlapped, fans repeated sign designs and raised elbows intruded into neighboring seats.
- **C** — Classic TV, 9be813d8, seed v91bq, alternate booth. Fifteen Web Audio lines ended early.
- **D** — Same Classic case at 3bbea5ea. The reviewer heard all 315 Web Audio takes, including the complete 6–4 finish. One Windows speech interruption remained in the log. The go-ahead triple at 713.5 seconds sounded questioning, and the home runs lacked energy. This is a timing improvement with open performance work.

## Character trials

The direct mesh probe at 609de1eb sampled 48 styles at two resolutions. The pre-fix standing sole gap reached 154 mm for a child at nominal scale. The corrected standing sample measured 0 mm at every sampled age, with no forward toe overhang. Small seated children can have naturally hanging feet. The remote crowd still uses a distinct mesh.

Blender 5.2.4 produced an MPFB2 game rig with 53 bones and 26,756 body triangles and a CharMorph gaming rig with 159 bones and 34,576 triangles. The selected CharMorph database identifies its sample as AGPL3. No experimental character files ship. Independent Three.js retargeting on the game athlete measured median planted-foot slip at 15 mm/s for the game run and 615 mm/s for the full Quaternius sprint. Retaining the game leg solver while mixing upper-body tracks kept 15 mm/s. Visual and hardware comparisons remain open.

## Historical handoff

GitHub and `git ls-remote` both reported `a0d4339c` against `72cb44eb`. The branch contained 20 commits and 201 changed files. The preview responded with HTTP 200. The prior owner requested a handoff and the PR body records a single integration writer. There were no observed intervening pushes. The application built with Node 24.13 and Yarn 4.13 using the unchanged lockfile.

- **Blocking, §§30–32.** The [preview recording](broadcast-evidence/receive-before.webm) shows the ball hanging outside the catcher’s left hand while both hands drop. The same play occurred locally using the same seed. Windows Chrome reported an RTX 3060 through ANGLE D3D11. The rig probe measured up to 0.98 m between the mitt and a ball and 1.30 m at release. The old trajectory used fixed world positions with an unrelated blocking pose.
- **Blocking, §§17, 20, 24, 30.** [Chromium shard 2](https://github.com/maniator/blipit-legends/actions/runs/50279405369/job/155081909984) failed full-game parity, preference remount and held-log checks. Cold offline also retried. Reproducing both broadcast specs in Playwright 1.58.2 Noble, two workers, desktop, yielded 8 passes and 2 failures. Classic finished 2–1. The other game fell back to Classic Fast in the eighth after selecting Instant in Broadcast. The pause check saw an extra ball. The camera check passed here, so CI confirmation is still required.
- **High, §§7, 22.** [Unresolved chunk import review](https://github.com/maniator/blipit-legends/pull/272#discussion_r4976382498). The old fallback promises retry even when the document retains a failed import.
- **Blocking, §§21, 23, 31, 33.** Chromium touch emulation found a 61 px Classic field at 320 × 568, zero height at 568 × 320, and a 147 px overlay on a 298 px Broadcast field. Both the document and the game constrain scrolling.
- **High, §§14–16.** Only the canvas owns a stadium mixer. Reaction cues can precede their result. Glove and bat samples contain leading silence. There is no voice listening sign-off.

## Working method

The repository provides BMAD core and BMM, custom baseball and project overrides, 43 skill directories, and operational E2E, CI and production-site instructions. The latter targets production, which this branch review does not modify. Codex read the filesystem workflows and ran the repository’s configuration and customization resolvers. The implementation uses Quick Dev investigation, test-first changes, review and revalidation against the supplied specification. The owner's request to execute all work and push milestones governs interactive checkpoints. No separate Copilot runtime is claimed.

The lead owns product scope, architecture, scheduler, cache, replay, stadium integration, validation and Git history. Three parallel Codex specialists own 3D contact and rigging, audio and dialogue, and responsive design and accessibility. The initial code review and Party Mode discussion combined independent Buck, Mary and Sally assessments. Buck requires visible receipt, recoil and transfer from both sides. Mary requires transient alignment and a measured local speech option. Sally requires normal scrolling and controls reachable through rotation, keyboard and fullscreen. These are open acceptance conditions. Independent adversarial and final acceptance rounds remain outstanding.
