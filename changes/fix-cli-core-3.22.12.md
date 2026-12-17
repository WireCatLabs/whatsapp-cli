### Added

- **`wa search all` reranks its first 50 messages when the reranker model is on disk** (cli-core 3.22.4). The mMARCO
  cross-encoder reads the question with each of the first message hits, and the merge with notes keeps its order. On
  19 real questions where it changed the page, an agent's answer was right by both judges in 35 of 38 sessions with it
  and in 14 of 21 without. It adds about 0.2-0.3 s to a one-shot search. `--no-rerank` keeps the old order for one
  search, `search_reranker: off` for good. While the model is missing, the order stays as before and stderr names the
  download command. `wa models download <embedding model>` also fetches the reranker (`mmarco`, 136 MB).

### Fixed

- **`wa serve` runs when setup turned changes off** (cli-core 3.22.11). After setup was answered "no" to changes
  (`writes.all off`), or with `writes off` for one tool, `wa serve` exited 5 with `permission.ceiling`, so a server set
  up read-only never kept new messages. serve only listens and keeps what arrives on this computer, so it now runs. An
  automatic reply is still sent only while `replies.send` is `allow`, and `deny messages` still stops serve.
- **`wa serve` uses less memory after a large import** (cli-core 3.22.12). serve's first upkeep after new kind rules
  or a large import worked out every person in the store at once and kept that high mark while it ran: on a synthetic
  store of 131,000 people serve grew from 139 MB to 506 MB. It now works through 5,000 people at a time, and the same
  store lifts it to 284 MB. The pass takes a few seconds longer.
- **`wa serve` waits for a locked keyring instead of exiting** (cli-core 3.22.8, 3.22.9). Right after a reboot, or with
  the keyring locked, serve exited and its unit restarted it until the start limit. Now it stays up, logs once that it
  waits, looks again after 30 s, doubling to 5 min, keeps one failed run for the whole wait, and connects by itself
  once the keyring is unlocked. `wa server status` shows `waiting` meanwhile. Started with no session bus (from cron
  or ssh with no `DBUS_SESSION_BUS_ADDRESS` and no `$XDG_RUNTIME_DIR/bus`), serve ends at once with
  `serve.no-session-bus` and names the missing variable.
- **`wa search all` shows the answer that comes a few messages after a hit** (cli-core 3.22.10). `later` now reads the
  next 5 messages of the chat under each of the page's first 20 hits, so an answer that follows the question without
  its words is on the first page. A page is about 2.5 times as many tokens.
- **A cold `wa search all` reads far less and ends sooner** (cli-core 3.22.3 to 3.22.8, 3.22.12). Every search by
  meaning asks the int8 vector index first; your own messages are found through an index instead of every message
  row; several steps no longer read rows they never keep; a document's newer copy is found by reading the titles once.
  On a 9.7 GB store three cold questions went from 13.7-19.6 s to 10.1-16.7 s, with the same output. A private chat
  named in the question is found across every account `search all` reads. No store migration.
- **The LanceDB vector backend reads less and keeps one version of its folder** (cli-core 3.22.6), with
  `vector_backend lancedb`.
