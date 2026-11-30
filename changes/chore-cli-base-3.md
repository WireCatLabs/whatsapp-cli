### Added

- **`search all --quick`** finds words and word starts only, for typing as you go: no meaning, no typo fixes, and it
  writes nothing. Built on @wirecat/cli-core 3.6.0 and @wirecat/cli-base 3.1.4 (were 3.4.1 and 2.1.0).

### Fixed

- **A search never writes to the local store**, so a store this CLI may not write is searched too. A command that
  writes indexes what it stored when it closes the store.
- **The release checks keep passing after 2026-12-11.** cli-base 2.x's audit named shared differences due on
  2026-11-27, which cli-base 3.1.4 has reviewed.
