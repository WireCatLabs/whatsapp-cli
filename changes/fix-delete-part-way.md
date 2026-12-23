### Fixed

- **`messages delete` that stops part way takes the messages already deleted out of the local copy.** Their text stayed in
  search and in `--offline` reads. `--json` now also names them in `error.details.deleted`.
