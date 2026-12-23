### Fixed

- **`wa serve` and `wa watch` save what arrives while they stop** (cli-core 3.23.0). It was dropped.
- **Two copies of one chat are merged without losing the later edit** when WhatsApp moves a chat from a phone number to
  its new id (cli-core 3.23.0), and the merged chat no longer counts as complete with history missing.
- **An old copy of a message that WhatsApp sends again no longer undoes an edit or brings a deleted message back**
  (cli-core 3.22.15), and a deletion that arrives before its message is kept (cli-core 3.23.0).
- **`wa serve` no longer counts as running after a crash or a reboot** when its process number went to another program
  (Linux, cli-core 3.23.0). It refused to start, and `wa server stop` refused too.
- **`wa server stop` no longer answers `stopped: true` while `serve` still runs** (cli-core 3.23.0).
- **A send stopped while `serve` was making it is an unknown outcome, not `cancelled`** (cli-core 3.23.0).
- **`wa messages sync` no longer records history as held when saving it failed** (cli-core 3.23.0). The lost page was
  never asked for again.
- **Your own reaction and a group's new title are in the local copy at once** (cli-core 3.23.0).
- **`wa bot watch` keeps receipts, reactions and votes on the message**, and no longer confirms an update that it could
  not save (cli-core 3.23.0).
- **A deleted message leaves nothing it said in the local copy**: its quote, file names, links and reactions stayed
  (cli-core 3.23.0).
- **A schedule's run ends when its command ends, and one that could not start says why** (cli-core 3.23.0).
- **`wa store reset`, `restore` and `recover` no longer lose data** when they are stopped half-way or another program
  writes at the same moment (cli-core 3.23.0).
- **A WhatsApp outage is reported as one**, not as a locked keyring (cli-base 3.9.0).
- **Deleting a message works on Node 26.14** (cli-core 3.22.15).
- **A `wa` schedule's timer finds Node under mise or nvm** (cli-core 3.22.14).
- **`wa search all` finds a document edited after the period it records, and shows every row of that period**
  (cli-core 3.22.13, 3.22.14).
