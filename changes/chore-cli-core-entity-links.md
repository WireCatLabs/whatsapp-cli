### Added

- **`wa contacts list kind:`** (cli-core 3.20.6): what a contact is, `person`, `bot`, `service` or `organization`;
  `-kind:person` lists all the others.

### Fixed

- **cli-core 3.20.9** (from 3.20.2).
  - Contacts never list the owner as a contact of their own.
  - `search all`'s person lane no longer takes a bot, a service account or an organization for the person a question
    names, and its contacts lookup no longer reads every chat for each contact.
  - Fewer "database is locked" waits on a slow disk, and working out people's kinds no longer holds the write lock
    for seconds.
  - A person's past names no longer include an empty one.
  - The shared store moves to version 92: every other WireCat CLI that opens it needs a version that speaks it
    (`<cli> upgrade`).
