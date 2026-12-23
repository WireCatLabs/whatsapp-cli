### Fixed

- **`bot templates list` reaches the templates after the first 100.** It named `--page 2`, which it does not have. Now the
  answer holds a cursor, and `--cursor` goes on from there. `--limit` sets the size of a page.
- **`bot media download` takes the message's id,** as `bot watch --jsonl` prints it. It asked for a media id that no
  command showed. A media id still works.
