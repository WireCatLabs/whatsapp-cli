### Fixed

- **The agent skill starts a question with `wcat search all`** and falls back to wa's own search when wcat is not
  installed; wa stays the tool to sync, read around a message and send. `SKILL.md` is 5.6 KB (was 8.2 KB). `wa --help`
  suggests `search all … --compact` and `messages sync`, and `wa setup --help` is shorter.
