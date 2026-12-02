### Fixed

- **Times show in your own time zone, with the offset.** Text lines printed stored times in UTC with no mark, so a
  message sent at 00:30 in Madrid read as the day before. They now show `2026-01-15 00:30 +01:00`, and a `--compact`
  row prints the whole date with its year (`2026-06-10 14:33 +02:00`, was `06-10 12:33`). A `--json` answer keeps
  every UTC field and adds `<field>_local` beside it, with the zone in `meta.timezone`. Built on @wirecat/cli-core
  3.9.0 and @wirecat/cli-base 3.2.0 (were 3.6.0 and 3.1.4).
- **`wa --help` is shorter and points agents to the skill first**, and `wa commands` prints an index of its groups
  when the full list is too long. `wa skill show follow-ups-agenda` and `follow-ups-tasks` print the two parts of
  the follow-ups skill, and `wa mentions rebuild` takes `tracker-key`.
