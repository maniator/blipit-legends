# 3D Broadcast — Requirements Tracker

The single acceptance checklist for the original specification and its follow-ups. Status is one of: Not Started, In Progress, Implemented, Verified, Blocked, Accepted. "Verified" needs evidence named in the last column; only the owner can mark something Accepted.

| ID      | P   | Requirement                                                                     | Workstream | Status      | Evidence                                          |
| ------- | --- | ------------------------------------------------------------------------------- | ---------- | ----------- | ------------------------------------------------- |
| SIM-1   | P0  | Typed play events; no parsing of play-by-play text                              | Core       | Verified    | `playEvents.test.ts` (12 full games)              |
| SIM-2   | P0  | Same seed and commands give the same game in every mode                         | Core       | In Progress |                                                   |
| SIM-3   | P0  | Saves unchanged and compatible                                                  | Core       | In Progress |                                                   |
| TIME-1  | P0  | Realistic Broadcast pacing; next pitch waits for the play                       | Core       | Not Started |                                                   |
| TIME-2  | P0  | No early reveal in scorebug, log, stats, booth or crowd                         | Core       | Not Started |                                                   |
| TIME-3  | P0  | Pause, skip, replay, speed and view changes without desync                      | Core       | Not Started |                                                   |
| TIME-4  | P0  | Bounded queues at fast speeds                                                   | Core       | Not Started |                                                   |
| TIME-5  | P1  | Separate speed preferences for Classic and 3D                                   | Core       | Not Started |                                                   |
| MGR-1   | P0  | Every manager decision usable in 3D and fullscreen; never skipped while hidden  | UI         | Not Started |                                                   |
| MGR-2   | P1  | Substitutions, bullpen and shifts shown and mentioned                           | Core/Booth | Not Started |                                                   |
| BUG-1   | P0  | Persistent scorebug with score, count, outs, bases, runners, matchup, pitches   | UI         | Not Started |                                                   |
| BUG-2   | P1  | Contextual graphics from real game data only                                    | UI         | Not Started |                                                   |
| CHAR-1  | P0  | Anatomical players, natural joints, uniforms, names and numbers                 | Characters | Not Started |                                                   |
| CHAR-2  | P0  | Bat, glove, mitt, helmet, mask attached correctly                               | Characters | Not Started |                                                   |
| CHAR-3  | P1  | Diverse spectators with varied, unsynchronized behavior                         | Stadium    | Not Started |                                                   |
| ANIM-1  | P0  | Pitching: windup, stretch, release from the hand, follow-through                | Motion     | Not Started |                                                   |
| ANIM-2  | P0  | Batting: stance, load, swing, contact, follow-through, both sides               | Motion     | Not Started |                                                   |
| ANIM-3  | P0  | Fielders move to intercept; routine and difficult plays differ                  | Core       | Not Started |                                                   |
| ANIM-4  | P0  | Steal shows lead, break, throw, slide and tag in order                          | Core       | Not Started |                                                   |
| ANIM-5  | P1  | Batters, fielders and pitchers walk on and off; nobody teleports                | Core       | Not Started |                                                   |
| ANIM-6  | P0  | No foot skating; ball truly meets hand, bat and glove                           | Motion     | Not Started |                                                   |
| PARK-1  | P0  | Detailed original ballpark; day, sunset and night                               | Stadium    | Not Started |                                                   |
| CAM-1   | P0  | Automatic director, manual cameras, free view, touch, reduced motion            | Core       | Not Started |                                                   |
| CAM-2   | P1  | Replays that never touch the simulation                                         | Core       | Not Started |                                                   |
| VOICE-1 | P0  | Two natural American voices, at least one male, running locally                 | Booth      | Not Started |                                                   |
| VOICE-2 | P0  | Commentary uses only real game facts and varies over a game                     | Booth      | Not Started |                                                   |
| VOICE-3 | P1  | Radio and television styles; clearly labeled fallback voice                     | Booth      | Not Started |                                                   |
| AUD-1   | P0  | Crowd, effects, umpire and PA with separate volumes, ducking and mute           | Audio      | Not Started |                                                   |
| ORG-1   | P1  | Ballpark organ: varied, situational, home-park identity, seventh-inning stretch | Audio      | Not Started |                                                   |
| ORG-2   | P1  | Separate music volume; Classic, 3D and offline                                  | Audio      | Not Started |                                                   |
| CER-1   | P1  | Pregame, half-inning breaks, stretch, postgame                                  | Core       | Not Started |                                                   |
| PERF-1  | P0  | Classic downloads and starts nothing 3D                                         | Core       | Not Started |                                                   |
| PERF-2  | P1  | Quality presets, adaptive resolution, context-loss recovery, hidden-tab pause   | Core       | Not Started |                                                   |
| PERF-3  | P1  | 60 FPS desktop and 30 FPS mobile on real hardware                               | QA         | Blocked     | No GPU or physical phone in the build environment |
| PWA-1   | P1  | Assets cached for offline use; Classic when they are missing                    | Core       | Not Started |                                                   |
| PIP-1   | P2  | Picture-in-Picture within platform limits                                       | UI         | Not Started |                                                   |
| MOB-1   | P0  | Phone, tablet, portrait, landscape, safe areas, page scroll intact              | UI         | Not Started |                                                   |
| MOB-2   | P0  | Whole-app mobile review                                                         | UI         | Not Started |                                                   |
| A11Y-1  | P0  | Keyboard, screen reader, contrast, reduced motion                               | UI         | Not Started |                                                   |
| QA-1    | P0  | Complete games at every speed, managed and unmanaged                            | QA         | Not Started |                                                   |
| QA-2    | P0  | Recordings and independent reviews, including BMAD Party Mode                   | QA         | Not Started |                                                   |
