### Added

- **`store compact` gives the store's free pages back and puts its pages in order** (cli-core 3.22.2, cli-base
  3.8.2). It copies the store without its free pages, checks the copy and swaps it in; `--dry-run` says what it would
  give back, `--keep-copy` keeps the old file. A running `serve` compacts the store itself between 2:00 and 5:00 local
  time, at most once a week; the shared setting `store_compact` (`weekly` or `off`) turns that off.

### Fixed

- **A `serve` unit survives a Node or package-manager upgrade.** The systemd unit now starts the installer's program
  link on PATH, which every upgrade rewrites, instead of a versioned Node or package folder that the next upgrade
  removes. A unit left naming a folder that is gone is pointed at the install running now by the next `wa` command of
  a global install, which says so on stderr; the unit then runs the new program at its next restart.
