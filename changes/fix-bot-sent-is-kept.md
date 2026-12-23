### Changed — may break callers

- **`bot messages send` takes one file at a time, and no text with a sound file.** wa sent these as several messages: when
  a later one was refused, nothing said that the first had gone, and sending again doubled it.

### Fixed

- **A file the bot sent is kept as a file.** `bot messages list --offline` showed it as an empty message.
- **A template the bot sent is kept, by its name,** and the journal holds its message id.
- **A bot send that Meta answers without a message id is reported as unknown.** A template was reported as sent.
