### Fixed

- **The agent skill no longer claims every WhatsApp question.** Its description keeps syncing, sending, changing
  and linking for wa, and says to find or read what was said with `wcat search all` first, even when the question
  names WhatsApp; wa's own search and reads are the fallback when wcat is not installed.
- **wa moves to cli-core 3.10.1 and cli-base 3.2.3**, which stops the crash when two cli-base copies share one npm
  tree.
