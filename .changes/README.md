# Change notes

A change to what players get comes with one file here, named after its branch (`claude/new-scorebug` becomes `claude-new-scorebug.md`). It never edits the version.

```
---
level: minor
---

- League games can be simulated one at a time.
```

Would a player notice anything different?

| Level   | When                                                             |
| ------- | ---------------------------------------------------------------- |
| `major` | Old saves stop working, or a milestone the owner names           |
| `minor` | Something new to use or see                                      |
| `patch` | A fix, even one that a player notices                            |
| `none`  | Nothing a player could notice, such as moved code. Needs no line |

- Each line is one bullet, one sentence or two, and ends with a period. Players read it in the changelog and with the release, so use plain words and no code talk.
- Documents, tests and checks alone need no note.
- A batch pull request holds many changes. Each brings its own file, named after the change (`claude-new-scorebug.md`), so that nothing gets lost and one change can be taken out again with its note. The check only sees whether the batch has any note, so whoever adds a change to a batch looks for its file.
- A note that is on `master` belongs to the pull request that brought it. A later pull request from the same branch adds `<branch>-2.md`.

`yarn release:check` tells whether your branch needs a note. How a release is made: "Versioning" in [CONTRIBUTING.md](../CONTRIBUTING.md#versioning).
