# Pre-v2 Backlog

Tracks all items that must ship before League v2 work begins.

---

## Background

League v1 shipped with two open work streams now gating v2. **Block A** — the Game Session
Refactor — is done as far as it is needed now, in a smaller form (see below). **Block B**
closes the three items explicitly deferred from League v1 (D-01 autogen dedup, D-02 hub
discoverability, D-03 roster lock UI). Both blocks must be merged and CI-green before any v2
feature work begins.

---

## Block A — Game Session Refactor

> **Status, 2026-12-22:** the plan below was built once, in
> [#270](https://github.com/maniator/blipit-legends/pull/270), and went stale while the game around
> it changed. The parts worth keeping are built again on today's code. The original plan stays in
> `docs/game-session-refactor/` and `_bmad-output/planning-artifacts/game-session-refactor/` for
> reference; don't implement it as written.

| Part of the plan                    | What became of it                                                                                           |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| S1, a page for league games         | Built: `/game/league/:seasonGameId` (`docs/architecture.md`, "League games")                                |
| S1, a page for exhibition games     | Dropped. `/game` stays the address of exhibition games and saves                                            |
| S2 and S3, `GameSessionContext`     | Waits for Manager Mode and saved games on the new engine, which change the same files, then looked at again |
| Locking the managed team            | Dropped. Switching teams in a league game is part of Manager Mode                                           |
| One unfinished game per league game | Part of the new engine's saved games. Today only the last league game played is kept                        |

---

## Block B — League v1 Deferred Items

> **Status, 2026-12-21:** none of the three is built. They are now story 19.2 in
> `_bmad-output/planning-artifacts/epics.md`, and wait for the new league requirements to be
> approved ([#341](https://github.com/maniator/blipit-legends/pull/341)). Block A is story 22.4.

Three items explicitly deferred from League v1. D-01 is fully spec'd with six party-mode
amendments. D-02 and D-03 are short polish items. All three are pre-v2 prerequisites.

| ID   | Title                                                                      | Status             | Winston CR                   | Implementation Prompt                                                                 |
| ---- | -------------------------------------------------------------------------- | ------------------ | ---------------------------- | ------------------------------------------------------------------------------------- |
| D-01 | Autogen team deduplication (fingerprint match + lock guard + schema index) | Ready to implement | **Required** (schema change) | `_bmad-output/planning-artifacts/league-v2-prep/01-d01-autogen-dedup-prompt.md`       |
| D-02 | SeasonTeamPage "View teams" discoverability from LeaguesHubPage            | Ready to implement | Not required                 | `_bmad-output/planning-artifacts/league-v2-prep/02-d02-hub-discoverability-prompt.md` |
| D-03 | Roster-edit lock UI indicator in ManageTeamsScreen                         | Ready to implement | Not required                 | `_bmad-output/planning-artifacts/league-v2-prep/03-d03-roster-lock-ui-prompt.md`      |

**Canonical spec:** All three items are specified in `docs/league-v1-followup/08-deferred-to-v2.md`.
D-01 includes six post-party-mode amendments (lock guard, compound index with `autogen.version`,
cross-season stat attribution decision, `resolveAutogenTeams` return type, 8 unit test cases, and
mode-switch notification clarification). The D-01 implementation prompt embeds these amendments
directly so the implementing agent needs no other file.

---

## Completion Criteria

- [ ] Block A: the league game page is merged to `master` with green CI on all Playwright projects
- [ ] Block B: D-01 merged — no duplicate team names on second-season autogen, no RxDB DB6 error on upgrade
- [ ] Block B: D-02 merged — "View teams" from LeaguesHubPage navigates to correct target
- [ ] Block B: D-03 merged — locked team rows show 🔒; unlocked rows unchanged
- [ ] Block B: D-01 Winston CR APPROVE received before merge

Once all items above are ✅, v2 feature planning may begin.

---

> For League v2 feature planning artifacts, see `_bmad-output/planning-artifacts/` (TBD — created when v2 scope is finalized).
