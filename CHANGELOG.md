# Changelog

Notable changes to `@wirecat/whatsapp-cli`. One section per version, newest first; versions follow
[semantic versioning](https://semver.org), so before `1.0.0` the command interface may still change.

## 0.60.2 — 17.12.2026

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

## 0.60.1 — 14.12.2026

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

## 0.60.0 — 13.12.2026

### Added

- **`--credential-storage` works on every command** (cli-core 3.21.6, cli-base 3.7.1), before or after the
  profile. `file` keeps sign-ins in the private file only, for a computer with no keyring such as a headless board
  reached over SSH. `keyring` keeps them in the keyring only: a locked keyring stops the command with an error that
  asks to unlock it, and nothing is written to the file. Left out, the keyring is tried first with the file behind
  it, as before. `WIRECAT_CREDENTIAL_STORAGE=file` or `=keyring` says the same for every WireCat CLI on the
  computer, and the option wins over the variable.
- **`search all` shows 20 hits in rank order** (cli-core 3.21.4), finds a sentence with no question word, and finds
  a word written in the other alphabet.

### Changed — may break callers

- **`search all` names only the coverage that can change its answer** (cli-core 3.21.0). A `missing` entry beside
  hits is given only for an account the hits come from or one `--source` names, and a chat synced only in part gets
  the gap `part`, not `before`. A script that read every `missing` entry sees fewer; `meta.accounts` still names every
  account searched.
- **A locked or unreachable keyring is its own error, never "not signed in"** (cli-core 3.22.0, cli-base 3.8.0). The
  command fails with `provider_unavailable` and reason `credentials.unreachable` (exit 12) and asks to unlock the
  keyring. It was `configuration_error` with `keyring.unreachable` (exit 3). Watch for: a script that matched the old
  reason or exit 3 must match the new ones.

### Fixed

- **The WhatsApp engine is built with Go 1.26.12 and `golang.org/x/net` 0.64.0**, which fix the network
  vulnerability [GO-2026-7052](https://pkg.go.dev/vuln/GO-2026-7052) in the HTTP code the engine uses.
- **Search by meaning reads about a quarter of the bytes** (cli-core 3.21.1, store version 95). The store's
  migration is one way: on the first writable open the new index fills a few seconds per run while search keeps
  working. Other WireCat CLIs that open the same store need a version that knows store version 95 (`<cli> upgrade`).
- **A schedule keeps the credential storage it was made with.** `schedule command` saves
  `WIRECAT_CREDENTIAL_STORAGE` (from the variable or `--credential-storage`), so the timer's run uses the same store
  as the command that made it.

## 0.59.1 — 10.12.2026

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

## 0.59.0 — 09.12.2026

### Changed — may break callers

- **`mcp add` installs a profile that may write without `--allow-writes`** (cli-core 3.20.0). It no longer refuses
  such a profile: it installs the server and says on stderr how many tools may write and how to turn writes off
  (`wa config set writes off`). `--allow-writes` is still accepted and does nothing. A script that counted on the
  refusal checks `potential_writes` in the answer instead.
- **A command refused over MCP by a permission level answers as the terminal does** (cli-core 3.20.2). The error
  carries the reason `permission.level` and `details.permission`, the key that refused it, so an agent can name the
  setting. It answered `access.denied` with no details.

### Fixed

- **A busy computer no longer drops a lane of `search all`, and `search all` no longer runs past its deadline**
  (cli-core 3.20.1 and 3.20.2). Each word lane gets the smaller of 60 s and the time left before the command's
  deadline. A lane with no time left is not read and is named in `# missing`.
- **`conversations rebuild` no longer reads every message on each run** to find the few without a vector (cli-core
  3.20.1). A run reads only new messages and messages with edited text. Once a day it checks every message, so a
  renamed chat or sender is embedded again within a day.
- **Saving vectors no longer holds the store's write lock for seconds** (cli-core 3.20.0), so another command waiting
  for the store gets in while `conversations rebuild` embeds.

## 0.58.0 — 08.12.2026

### Changed — may break callers

- **Rename `WA_*` to `WCWA_*`.** From this release wa reads only the `WCWA_` names (`WCWA_PROFILE`,
  `WCWA_CONFIG_DIR`, `WCWA_STATE_DIR`, `WCWA_CACHE_DIR`, `WCWA_ENGINE`, `WCWA_ENGINE_LOG`, `WCWA_TIMEOUT`,
  `WCWA_READ_ONLY`, `WCWA_NO_UPDATE_CHECK`, `WCWA_REQUESTS_PER_MINUTE`, `WCWA_MODELS_*`, `WCWA_EMBEDDING_*`); the old
  `WA_*` names do nothing. Rename them in your shell profile, scripts, cron jobs and systemd units. Schedules saved
  before keep running. If you installed the background service with `server install`, run it again, and restart a
  running `serve` or `mcp serve`.
- **The terminal checks the profile's permission levels before every command, as MCP does** (cli-core 3.19.0). `deny`
  on a command's key, and `readonly` on a change in WhatsApp, now stop the command in a terminal too, and the `store.*`
  keys bind the terminal. Over MCP, `messages download` without `output_dir` saves to `~/Downloads` and answers with
  absolute paths, and `mcp serve --http` refuses to start beside a running `serve`, naming `server stop`.

## 0.57.0 — 08.12.2026

### Changed — may break callers

- **`readonly` now stops only a change on WhatsApp, and `wa_read` runs what changes only this computer** (cli-core
  3.18.0). `messages download`, `attachments download`, `store backup`, exports, tags, tasks, saved searches, contact
  notes and the conversation index run under a `readonly` profile, and over MCP through `wa_read`. Before, an agent
  could not download a message's files where `messages` was `readonly`, though the same download ran in a terminal.
  `wa_write` refuses these commands and names `wa_read`. Sends, edits, deletes, reactions, marking read and other
  changes on WhatsApp stay refused, and so do the store commands that delete or replace local data. The README, the
  skill and the MCP, permissions and browser setup pages say so. Built on @wirecat/cli-core 3.18.0 (was 3.17.5).

## 0.56.1 — 08.12.2026

### Fixed

- **embeddinggemma-gpu is the default search model.** After `models download embeddinggemma-gpu`, a store moves to it
  one part per sync, and wa no longer adds vectors of the old model to a store that wcat already moved. From
  cli-core 3.17.4.

## 0.56.0 — 08.12.2026

### Added

- **Write switches.** `wa config set writes off` stops wa's writes, `wa config set writes.all off` stops every
  WireCat tool's. Both cap every profile, for the owner, scripts and agents alike, and need no profile. Turning one
  on works only at a terminal or from WireCat Desktop. A write they refuse names the line that turns them back on.
  `config show` lists both under `store_settings`.
- **`wa mcp add hermes`** adds a profile's local MCP server to Hermes Agent, as `mcp add codex` and
  `mcp add claude-code` do for theirs.

### Changed — may break callers

- **A refused write names its fix.** A permission level, a write switch and the read-only lock refuse with the
  reasons `permission.level`, `permission.ceiling` and `access.denied`. The message holds the line the owner runs,
  with the real profile, and says an agent shows it and does not run it. A caller that matched the old refusal text
  sees new words before `to allow it:`; the line after it is unchanged.
- **A next step that syncs history the store does not hold now waits for the owner.** A `messages sync` suggested
  after a read is no longer `safe_to_auto_execute`: an agent asks the owner first. A sync that goes on with work the
  owner already started stays safe, under the new id `messages.sync-again`.

### Fixed

- **Mentions are linked again on Node 22.16.** Saving a chat's messages failed there with "column index out of range"
  while it linked their mentions. Built on @wirecat/cli-core 3.17.3 (was 3.17.1).
- **No console windows flash on Windows.** wa starts its WhatsApp engine with a hidden window, and so does every
  program cli-core starts (PowerShell for schedules and notifications, the model processes, ffmpeg, a background
  server, a schedule's command). Started from WireCat Desktop, each of them opened a console window for a moment. A
  schedule's Task Scheduler task now starts node hidden too. Built on @wirecat/cli-core 3.17.1 and
  @wirecat/cli-base 3.3.1 (were 3.12.0 and 3.2.5).

## 0.55.2 — 04.12.2026

### Fixed

- **wa moves to cli-core 3.12.0 and cli-base 3.2.5.** The store moves to version 89, which adds notifications, so
  `wa` keeps reading a store that another WireCat tool on 3.12.0 has already moved. A sync run by WireCat Desktop
  prints its progress, which Desktop shows.

## 0.55.1 — 03.12.2026

### Added

- **`search all --quick`** finds words and word starts only, for typing as you go: no meaning, no typo fixes, and it
  writes nothing. Built on @wirecat/cli-core 3.6.0 and @wirecat/cli-base 3.1.4 (were 3.4.1 and 2.1.0).

### Fixed

- **Times show in your own time zone, with the offset.** Text lines printed stored times in UTC with no mark, so a
  message sent at 00:30 in Madrid read as the day before. They now show `2026-01-15 00:30 +01:00`, and a `--compact`
  row prints the whole date with its year (`2026-06-10 14:33 +02:00`, was `06-10 12:33`). A `--json` answer keeps
  every UTC field and adds `<field>_local` beside it, with the zone in `meta.timezone`. Built on @wirecat/cli-core
  3.9.0 and @wirecat/cli-base 3.2.0 (were 3.6.0 and 3.1.4).
- **`wa --help` is shorter and points agents to the skill first**, and `wa commands` prints an index of its groups
  when the full list is too long. `wa skill show follow-ups-agenda` and `follow-ups-tasks` print the two parts of
  the follow-ups skill, and `wa mentions rebuild` takes `tracker-key`.
- **A search never writes to the local store**, so a store this CLI may not write is searched too. A command that
  writes indexes what it stored when it closes the store.
- **The release checks keep passing after 2026-12-11.** cli-base 2.x's audit named shared differences due on
  2026-11-27, which cli-base 3.1.4 has reviewed.
- **The agent skill starts a question with `wcat search all`** and falls back to wa's own search when wcat is not
  installed; wa stays the tool to sync, read around a message and send. `SKILL.md` is 5.6 KB (was 8.2 KB). `wa --help`
  suggests `search all … --compact` and `messages sync`, and `wa setup --help` is shorter.
- **The agent skill no longer claims every WhatsApp question.** Its description keeps syncing, sending, changing
  and linking for wa, and says to find or read what was said with `wcat search all` first, even when the question
  names WhatsApp; wa's own search and reads are the fallback when wcat is not installed.
- **wa moves to cli-core 3.10.1 and cli-base 3.2.3**, which stops the crash when two cli-base copies share one npm
  tree.

## 0.55.0 — 30.11.2026

### Fixed

- **wa is built on cli-core 3.4.1** (was 3.4.0). Nothing changes for a wa user: 3.4.1 stops messenger server
  searches and meetings reads from writing to the store, and wa has neither. Details in
  [cli-core's changelog](https://github.com/WireCatLabs/cli-core/blob/main/CHANGELOG.md).

## 0.54.0 — 29.11.2026

### Security

- **Search by meaning no longer lets ONNX Runtime report to Microsoft** (cli-core 3.4.0, was 3.3.0). Microsoft's ONNX
  Runtime runs the meaning models once `wa models download` placed it. Its usage telemetry is on by default: on Linux
  and macOS it kept a device id and an event queue in `~/.cache/Microsoft/DeveloperTools/.onnxruntime/` (macOS:
  `~/Library/Application Support/Microsoft/DeveloperTools/.onnxruntime/`) and sent usage events to Microsoft. wa now
  turns it off before the runtime loads. A folder written before this release stays until you delete it. Measured
  before and after in
  [cli-testing](https://github.com/WireCatLabs/cli-testing/blob/main/performance/search/onnx-telemetry/README.md).

## 0.53.0 — 29.11.2026

### Fixed

- **A contacts or people search of one or two letters finds names** (cli-core 3.3.0, was 3.2.0). Before, such a
  query was refused. Now it matches the start of any word of a name or an alias, in any case: `ан` finds `Анна` and
  `Иван Андреев`, not `Светлана`. Three letters or more still match anywhere.
- **A bot's message is never a question waiting for your answer.** `review --unanswered`, the task rules and chat
  stats now skip messages from bots, also when they read them from the store. Tasks opened for a bot's message before
  stay open; close them by hand.
- **wa's MCP server and help name only wa.** The instructions an agent gets start a text search with
  `search messages` and no longer send it to `search all`, to wcat's mail search or to `wcat facts add`.
- **`search all` reads less of a large store**, so a warm search is a little faster. Results are the same. Details in
  [cli-core's changelog](https://github.com/WireCatLabs/cli-core/blob/main/CHANGELOG.md).
- **The agent skill now starts only for requests about WhatsApp**: a named WhatsApp chat, person or group, a message
  there, a reply to draft or send, syncing a chat or linking WhatsApp. A question that names no channel goes to
  WireCat's search across all sources. The skill now starts a search with `search messages`, WhatsApp's own messages,
  instead of `search all`, which adds notes.

## 0.52.0 — 29.11.2026

### Added

- **An agent gets shorter answers from wa over MCP** (cli-core 3.2.0, was 3.0.0). `wa_tools_search` returns at most 5
  commands, full arguments only for the first two and no answer schema (the exact name with `schema: true` gives it).
  `availability` shows only on a command that is refused or asks first. A listing with no query names the upkeep
  commands and `api *` once per group. Records an agent reads over MCP leave out empty fields (`null`, `[]`, `{}`).
  The terminal, `--json` and `--full` are unchanged. Details in
  [cli-core's changelog](https://github.com/WireCatLabs/cli-core/blob/main/CHANGELOG.md).

## 0.51.0 — 29.11.2026

### Fixed

- **The bot guide names the receiver's new port.** `wa <profile> bot watch --public-url` listens on `127.0.0.1:9466`
  since cli-core 3.0.0 (was `8766`, now MAX's MCP port). [The bot guide](docs/bot.md) and
  [the remote guide](docs/remote.md) said `8766`. The remote guide's example of a second MCP server now uses
  `8768`, wa's own MCP port, so it no longer clashes with MAX.
- **A global install runs no install script, so pnpm and npm have nothing to ask you to approve.** wa's postinstall
  is gone. It installed the agent skill only when `WA_INSTALL_AGENT` asked, and repaired PATH on Windows.
  `wa skill install --for all` or `wa personal setup` puts the skill in place, and the Windows installer still sets up
  PATH. `WA_INSTALL_AGENT` no longer does anything.
- **pnpm is the first install command in the docs**, `pnpm add -g @wirecat/whatsapp-cli`, with npm as the
  alternative. pnpm shares one copy of each package between all WireCat tools.

## 0.50.0 — 29.11.2026

### Added

- **WireCat Desktop reads what it needs for wa from wa itself.** The manifest (`wa --wcat-describe`) now names the
  MCP server's port (8768) and the two ways to sign in (QR code and phone number). Desktop's own list stays only as a
  fallback. From cli-base 1.2.0 (was 1.0.0).

### Changed — may break callers

- **`wa <profile> account sessions` is now `wa <profile> account devices`, with no alias.** `account sessions list`
  is now `account devices list`, and `account sessions end --others` is now `account devices end --others`. The
  permission key `account.sessions.end` is now `account.devices.end`: a profile that saved the old key is refused
  with a message that names the new one.

### Fixed

- whatsapp-cli's package is smaller: it no longer carries its own copy of cli-core. Built on @wirecat/cli-core 3.0.0
  and @wirecat/cli-base 2.1.0. Needed for the WireCat store version 79 (memo became wcat).

## 0.49.0 — 27.11.2026

### Changed — may break callers

- **wa builds on cli-core 2.0.0.** The store moves to version 78 on its first open, and tools on cli-core 1.x refuse
  the migrated store. Upgrade every installed WireCat CLI to its cli-core 2.0 release before you run this version.
  The migration writes a rollback copy first.
- **An AI agent is named `agent:<id>`, and a sender bot `bot:<id>`.** In the store's JSON output an agent's type is
  `agent`, not `bot` (`author`, `created_by`, `confirmed_by`, `decided_by`). The old `sender-bot:<id>` still reads as
  `bot:<id>`. WhatsApp bots and the `bot` commands are unchanged.

## 0.48.0 — 26.11.2026

### Added

- **`wa <profile> session status` says whether the profile is logged in, and as whom**, from this computer alone.
  `--check` asks the messenger whether the session still works, and leaves the phone number out (`account show`
  has it). From cli-core 1.3.0 (was 1.0.0).

### Changed — may break callers

- **`wa session list` lists the profiles on this computer, and `wa account list` is gone** (WC-ACCT-12, WC-CMD-8).
  It answers the same rows, takes the same query (`profile:`, `current:`) and needs no profile. There is no alias:
  a script that runs `wa account list` must say `wa session list`. `account show`, `account update`,
  `account sessions` and the rest of `account` stay.
- **The store moves to version 77** on its first open (cli-core 1.1.0 and 1.2.0). Like every store migration it only
  goes forward.

## 0.47.0 — 25.11.2026

### Changed — may break callers

- **wa builds on cli-core 1.0.0 and cli-base 1.0.0.** The store moves to version 73 on its first open: an id is never
  handed out twice, and only tools on cli-core 1.0 open the store after that. Upgrade every installed WireCat CLI
  before you run this version. The migration writes a rollback copy first and refuses to run without one.
- **An MCP call that names a refused place answers `permission_error`**, not `validation_error`. Before any MCP call
  runs, each option and argument that takes a local file or folder is checked by its real path: a call cannot name a
  credential folder, a folder of a WireCat tool or the message store. A shell run is unchanged.
- **`schedule exec` is no longer offered over MCP.** It runs only a schedule file in the tool's own schedules folder.
  An agent runs a saved schedule with `schedule run <name>`.

## 0.46.0 — 21.11.2026

### Added

- **`wa server status` says when the store was last current (`current_at` in `--json`).** WhatsApp has no full sync:
  new messages reach the store only while `wa <profile> serve` runs. `serve` now writes the time when it connects,
  every minute while it runs and as it stops, and keeps it after it stops. So WireCat Desktop can show how fresh a
  WhatsApp account's messages are once `serve` is off, and the text answer says "The store was current at …".

### Changed — may break callers

- **Built on cli-core 0.715.0** (was 0.681.0) and cli-base 0.125.1 (was 0.106.0). The shared store moves to version
  71, so upgrade the other WireCat CLIs that share it too. WhatsApp has no scheduled messages, so wa still has no
  `messages scheduled` commands. A CRM's client files get their own limits (`crm.<provider>:<account>.files.*` in
  `wa config set`), and `wa --wcat-describe` now tells WireCat Desktop how to remove an account. See the
  [cli-core changelog](https://github.com/WireCatLabs/cli-core/blob/main/CHANGELOG.md).
- **The MCP Registry entry asks which profiles to serve.** It started `mcp serve --profiles all`, so a client that
  installed the server from the registry reached every account on the computer without the owner choosing. Now
  `--profiles` is a required argument with the example `personal`: the client asks for one profile, a
  comma-separated list or `all`. Why: a CLI never picks an account for the owner
  ([WC-MCP-9](https://github.com/WireCatLabs/cli-base/blob/main/docs/standards/mcp.md#wc-mcp-9--a-server-serves-the-profiles-it-is-told-with-one-connection-for-each)). Watch for: a client set up from the old entry keeps `--profiles all` until it is set up again; a
  server added by hand or with `mcp config` does not change.

### Fixed

- **Node 24.22 (SQLite 3.54) no longer breaks the store.** Profiles and account groups saved on it are read whole
  again, and a search of about 53 words or more answers `query.too-large` instead of a raw SQLite error.

## 0.45.0 — 16.11.2026

### Changed — may break callers

- **The agent skill is shorter.** `SKILL.md` keeps what an agent needs on every turn (the profile rule, answering
  from the chats, the limits on sending, output and exit codes) in about 8 KB instead of 29 KB, and links the rest in
  `skills/whatsapp-cli/references/`: search, history, sending, the connection, groups, the local store, commands and
  setup. No rule was dropped. An agent that reads the skill pays about 5,000 fewer tokens on every turn.

### Fixed

- **`wa skill install` installs the skill's `references/` beside `SKILL.md`,** in `~/.claude/skills/whatsapp-cli/`
  and `~/.agents/skills/whatsapp-cli/`, and `wa skill show <name>` prints one of them (`wa skill show sending`).
  Before, only `SKILL.md` was installed, and its links to the references led nowhere. wa builds on cli-core 0.681.0
  and cli-base 0.106.0.

## 0.44.0 — 16.11.2026

### Changed — may break callers

- **Built on cli-core 0.674.0** (was 0.665.0) and cli-base 0.103.0 (was 0.101.0). The shared store moves to version
  67, so upgrade the other WireCat CLIs that share it too. A command run without a profile it needs now carries the
  reason `profile.missing`. See the
  [cli-core changelog](https://github.com/WireCatLabs/cli-core/blob/main/CHANGELOG.md).
- **The engine is built with golang.org/x/sys 0.50.0 and modernc.org/sqlite 1.62.0** (were 0.49.0 and 1.61.1), and
  its third-party notices name them.

## 0.43.0 — 15.11.2026

### Changed — may break callers

- **An agent can no longer delete a chat or clear its history over MCP** (cli-core 0.664.0; built on 0.665.0, was
  0.662.0). Over MCP an `ask` level went ahead without a question, so an agent could remove a whole chat from your
  WhatsApp account without asking. `chats delete` and `chats clear` now stay on the command line, where `ask` still asks
  first.
- **`store clear --allow-dangerous` is yours alone** (cli-core 0.663.0). Its MCP tool no longer takes
  `allow_dangerous`: an agent previews with `dry_run`, and you run the command in a terminal.
- **Lists without `--limit` show the configured `defaults.limit`** (20 unless set), so `metadata sync` and
  `tags rebuild` drop from 50 to 20 (cli-core 0.663.0).
- **`models chats show|set allowed|ask|denied`** decides whether chat text may go to a model outside this computer
  (cli-core 0.664.0). Under `denied`, `conversations embed` and `conversations links rebuild --analyze` with such a
  model refuse even with `--yes`. Only you can make it less strict.

### Fixed

- **Every time flag reads one grammar** (cli-core 0.663.0): ISO with or without seconds and zone, a date alone,
  `today`, `yesterday`, `30m`, `2h`, `7d`.
- **`tasks scan`, `conversations embed` and `conversations links rebuild` take `yes` over MCP** (cli-core 0.663.0
  and 0.664.0), so an agent is no longer stuck at a preview.
- **`search conversations` answers a long question on a large store**: when the word half runs out of time, the
  meaning half still answers (cli-core 0.664.0).

## 0.42.0 — 14.11.2026

### Changed — may break callers

- **A `readonly` level no longer stops a sync** (cli-core 0.662.0, was 0.659.0). Commands that only fetch from
  WhatsApp into the local store (`sync`, `messages sync`, `contacts sync`, `metadata sync`, `store gaps repair`,
  `--sync-first`) run at `readonly`; `deny` still refuses them. Commands that write the owner's files or call another
  service stay blocked by `readonly`. A profile that used `readonly` to stop syncing sets the key to `deny`.
- **Dates in list queries read the computer's zone** (cli-core 0.661.0). `today` and a bare date in `tasks list`,
  `chats list` and the other list queries started in UTC and now start at local midnight, as search does.
- **The MCP tool `messages_photo` takes `attachment`, from 1** (cli-core 0.661.0), as `attachments_show` does. It
  took `index` from 0.

## 0.41.0 — 14.11.2026

### Changed — may break callers

- **Deleting messages no longer asks, and enabled reply rules send** (cli-core 0.659.0, was 0.656.0). `messages delete`
  go ahead without a question or `--allow-dangerous`; a profile that wants the question
  sets `messages.delete: ask`. `replies.send` is now `allow`, so `serve` sends the replies of the rules you turned on;
  a new rule still starts off, and `replies.send: deny` stops every automatic reply. See the
  [cli-core changelog](https://github.com/WireCatLabs/cli-core/blob/main/CHANGELOG.md).

### Fixed

- **A shared config with a small slip is mended when it is read.** `~/.config/WireCat/config.json` with a
  byte-order mark, a comment, a trailing comma or a missing comma between two lines is fixed in place, the old file
  kept beside it as `config.json.bak-<time>`. Other damage names its line, column and the likely fix.

## 0.40.0 — 13.11.2026

### Added

- **The first screen lists `pbx`**, the Asterisk tool, under "Works with" (cli-core 0.651.0).
- **`contracts/wirecat.json` lists the hosts cli-core reaches in any tool**: npm for `upgrade`, the model downloads
  and the hosts they redirect to (cli-base 0.99.0). WireCat Desktop shows them beside wa's own.
- **`wa guide`**: short scenarios (catch up, find what was said, an agent that cannot send), and a "What you can do"
  block on the first help screen, as tg and max have. The repeated "Getting started" and "For agents" sections are
  gone.

### Changed — may break callers

- **Built on cli-core 0.656.0** (was 0.651.0). See the
  [cli-core changelog](https://github.com/WireCatLabs/cli-core/blob/main/CHANGELOG.md).

### Fixed

- **The pages said linking stops after 45 seconds of quiet.** It stops when the phone says its history is complete,
  or after 5 minutes with nothing new ([sessions](docs/sessions.md)).
- **A shared config that cannot be read no longer makes this tool read-only.** A WireCat config
  (`~/.config/WireCat/config.json`) with a byte-order mark, broken JSON, a folder in its place or an older `setup`
  shape capped every profile at read-only, and an MCP server hid `messages sync`. Now only the owner's own "read only"
  answer limits a tool, and even then `messages sync` is offered over MCP: it only reads the messenger into the local
  store (cli-core 0.656.0).

### Security

- **A run with moved folders never unlinks a device at WhatsApp.** `session end` there deletes only the run's own
  device keys and says to remove the device on the phone. With only `WA_CONFIG_DIR` or `WA_CACHE_DIR` set (or
  another `HOME` beside your own state folder), the run reads your real linked device: `session end` then answers
  `ended: false` and says why, and `account remove` refuses (`device.owners`) and deletes nothing
  ([sessions](docs/sessions.md)).
- **A Cloud API media download reaches only the host Meta named for it**, redirects included. 0.39.0 held it to
  `graph.facebook.com`, so a media address on any other host was refused. A fetch handed in passes the host check too.
  `contracts/wirecat.json` lists wa's hosts for WireCat Desktop, and the package ships it.

## 0.39.0 — 13.11.2026

### Changed — may break callers

- **Built on cli-core 0.648.0 and cli-base 0.98.0** (was 0.641.0 and 0.93.0). The store stays at version 66. Details in
  [cli-core's changelog](https://github.com/WireCatLabs/cli-core/blob/main/CHANGELOG.md).
- **Local only keeps every model call on this computer.** With the switch on (`memo models local-only set on`), wa's
  model calls, remote embeddings and OpenAI transcription refuse any address that is not this computer before anything
  is sent (`local-only.refused`).
- **Plain http goes only to this computer, for every model call.** Enrichment, search harder, linking, reply drafts,
  attachment OCR and remote embeddings refuse an `http://` address on another machine (`model.address-refused`); use
  https, or run the model on this computer.
- **Voice messages are heard by the downloaded model first.** `auto` uses the local speech model when it is downloaded
  and asks the messenger only when it is not, and never under local only.
- **A mistyped profile is `not_found` (reason `profile.unknown`) with the profiles on this computer**, not a request to
  link a device; a profile with a linked device counts as one here. The link hint stays in the message for a profile
  that is new on purpose.
- **`stats tasks show` has no `--chat`: name the chat in the query**, `stats tasks show -- chat:"Project room"`.
- **`store reset` is no longer offered over MCP**: it needs `--yes`, which an MCP call cannot pass.
- **The Cloud API bot reaches only `graph.facebook.com`.** Its requests go through the host check every other request
  passes.

## 0.38.0 — 11.11.2026

### Added

- **Part of a name in `from:` and `chat:`, from `@wirecat/cli-core` 0.640.0.** An unquoted value with `*` or `?` is a
  pattern over names: `from:Ana*` finds «Ana» and «Ana Lopez», `chat:*club*` every chat with it in the name. A
  pattern that fits nobody fails with the nearest names; one that fits more than 50 is refused as `query.too-large`.
- **A part inside a word in message text, from `@wirecat/cli-core` 0.641.0.** `*contract*` finds «Contract»,
  «contracts» and «subcontractor», also on a large store, and inside `AND`, `OR` and `NOT`. The part needs three
  letters in a row.
- **`participants_count` in queries, from `@wirecat/cli-core` 0.638.0.** `participants_count<10` matches messages in
  chats of fewer than ten people, as WhatsApp last reported the size.
- **A run's log keeps the progress of `messages sync`** as `sync.progress` events, so `runs show` tells how far it got
  and when.

### Changed — may break callers

- **`wa` asks WhatsApp at most 20 times a minute per profile, 10 at once** (was 60 a minute, 20 at once). Every request
  counts, across every process of the profile and `serve`: sends, edits, reactions, contact syncs and requests for
  older history. A script that sends more than 10 messages in a row now waits about 3 seconds before each of the
  rest. `requests_per_minute` or `WA_REQUESTS_PER_MINUTE` changes it ([the pace](docs/limits.md#the-pace)).
- **Built on cli-core 0.641.0** (was 0.633.0). The store moves to version 66 on first open. What changed in between is
  in [cli-core's changelog](https://github.com/WireCatLabs/cli-core/blob/main/CHANGELOG.md).
- **`contacts unlink` needs `--from person:<uid>` or `--from person:me`**, the person the account leaves. Without it
  the command is refused, and the error names who holds the account and the `--from` to run it again with.
- **`--pause` of `messages download --all`, `attachments download` and `store gaps repair` is 5 seconds by default**
  (was 2), the same pause as `messages sync`, so these commands take about twice as long.
- **`*part*` in message text matches as typed, apart from case and ё/е.** It no longer finds «café» for `*cafe*`.
  Write the letter as the text has it, or search the whole word, which still ignores accents.

### Fixed

- **Older history comes from the phone more slowly.** `messages sync <chat>` asks for a page 5 to 10 seconds apart
  instead of 2 to 4, as WhatsApp may ban a number that reads fast ([limits](docs/limits.md#no-bulk-reads)).
- **A clock set back no longer stops `wa` for hours.** A computer that started with its clock ahead refused every
  request to WhatsApp until the corrected clock caught up; the wait is now corrected by the size of the step.
- **The engine is built with Go 1.26.11**, which fixes GO-2026-6859 in Go's `net/http`. The engine reaches it through
  whatsmeow's connection and media requests. Nothing changes in how `wa` behaves.

## 0.37.0 — 10.11.2026

### Added

- **`muted:` in search and stats, from `@wirecat/cli-core` 0.633.0.** `muted:false` leaves out the chats you muted, so
  `stats messages show -- 'date>=30d muted:false'` counts only what the sync still reads. `stats messages responses`
  and `stats messages waiting` take it too.
- **`store import`, from `@wirecat/cli-core` 0.633.0.** Loads made-up chats, people and messages from a file marked synthetic into a test store, such as Desktop's sandbox; it refuses the owner's real store.

### Changed — may break callers

- **Built on cli-core 0.624.0** (was 0.618.0). The store moves to version 61 on first open (people ties, additive).
  What changed in between is in [cli-core's changelog](https://github.com/WireCatLabs/cli-core/blob/main/CHANGELOG.md).
- **`search messages --timeout 30s` may search for up to about 29 seconds.** It stopped at 2 seconds whatever time the
  run was given, so a valid query over a large store failed in WireCat Desktop. Without `--timeout` it stays 2 seconds,
  for agents and MCP too.
- **`schedule pause <name>` and `schedule resume <name>`** take a schedule off its timer and keep it; `schedule run`
  still runs it. `--at` repeats: `--at 08:30 --at 18:00` runs twice a day.

## 0.36.0 — 09.11.2026

### Added

- **A pull request adds its changelog entries as a fragment, `changes/<branch>.md`.** Open pull requests no longer
  conflict under `## Unreleased`. `pnpm docs:check` checks each fragment, and `bin/release` collects them into the
  version's section. An entry under `## Unreleased` still works during the move.

### Fixed

- **`wa serve` exits when the build it runs is out of date, so its service starts the new one.** Every minute it
  checks whether the shared store moved to a format this build can no longer write, or whether a newer wa is
  installed. If so it logs `serve.outdated` and exits with code 3, and the systemd unit (`Restart=on-failure`)
  starts the installed version. Before, a serve ran on 0.30.0 for a day after 0.33.0 was installed and stored nothing.
- **After `wa store recover run`, the store marks what it held from a day before the last deep check that passed as
  not fetched.** WhatsApp cannot be asked for its chats, so only what the phone pushes while `wa serve` runs comes
  back. From cli-core 0.618.0 (was 0.616.0).

## 0.35.0 — 09.11.2026

### Added

- **`wa account remove --keep-data|--delete-data` unlinks a profile and forgets it on this computer.** It removes the
  device on WhatsApp's side, then deletes the profile's device keys and folder and what cli-core keeps for it.
  `--keep-data` leaves the messages in the store, still searchable; `--delete-data` deletes them. Other profiles stay.
  A profile whose device WhatsApp already dropped is forgotten all the same. A bot profile's Business API token stays:
  it is a separate account. While `wa serve` holds the profile the command refuses, like `session end`.
  A run with moved folders only deletes its own keys and does not unlink anything.

## 0.34.0 — 08.11.2026

### Added

- **`contacts add` and `contacts rename` save a person in your WhatsApp contacts.** `add` uses the name WhatsApp
  shows for them, `rename` the name you give. It is a WhatsApp contact name: it shows on every device of the account,
  and nothing is sent to the person. For someone saved in the phone's Contacts app, the phone keeps showing that
  app's name. wa refuses the account's own number. `contacts remove` and `import` stay refused.

## 0.33.0 — 08.11.2026

### Fixed

- **`session start` waits until the phone says its history sync is done.** It used to stop after 45 seconds without a
  push, so a large account that paused longer was cut off while the phone was still linking, and the phone ended with
  "couldn't link device" although wa had reported success. wa now ends the wait on the phone's own completion signal.
  Only when the phone never sends it, wa gives up after five minutes of quiet, says so in a `waiting` progress line and
  asks you to keep WhatsApp open on the phone until it finishes.
- **The guide says a photo and a video group as one album only with text.** Without a caption, a phone may show them
  as two messages; with one, they were seen as one album on a phone.

## 0.32.0 — 08.11.2026

### Changed — may break callers

- **`--offline` on a command that needs the network is refused with `offline.refused`, exit code 5**, before the
  command runs. `upgrade`, `topics`, `chats inspect` and `chats send-as` used to answer `validation_error`, exit code 2.
- **`contacts context` reads only accounts of the asked account's scope.** A personal account no longer shows a
  linked person's messages from work accounts, and a work account none from personal ones.

### Fixed

- **wa opens the store again after another WireCat CLI upgraded it.** A CLI on a newer cli-core moves the shared
  store to version 56 or later, which a wa from before this version refuses. Updated cli-core to 0.608.0.

## 0.31.0 — 08.11.2026

### Added

- **`wa session start phone --json --answer-stdin` asks for the phone number on stdin.** It prints the question as
  a `{"event":"needs","field":"phone",…}` line on stderr and reads the answer, one line, from stdin, so an app such as
  WireCat Desktop can link by pairing code in its own window. Without the flag, a phone link still needs a terminal.
- **Each QR code's `{"event":"qr"}` line says when it expires** (`expires_at`, an ISO time), so a window can count
  down and wait for the next code. It used to be `null`.

### Changed — may break callers

- **With `--json`, `session start` and `setup` tell the pairing code and the history wait as JSON lines.** The pairing code is
  `{"event":"pairing_code",…}` instead of the `pairing code: …` note, and the wait for the phone's history is
  `{"event":"progress","step":"history"}`, then `"step":"waiting"` when it is slow, instead of the two notes. A
  caller that read those notes reads the events instead; the terminal output without `--json` is unchanged.

### Fixed

- Updated cli-core to 0.604.0.

## 0.30.0 — 07.11.2026

### Fixed

- **Opening the store no longer drops SQLite's file locks.** It used to open the file with truncate, which released the
  POSIX locks other processes held, so two writers could overlap (cli-core 0.599.0).

## 0.29.0 — 05.11.2026

### Added

- **`wa config migrate` writes each setting the file lacks into `defaults` at its default, and every write wa makes
  to the file adds them too.** You then find and edit `limit`, `sends_per_hour`, `record` and the rest in
  `config.json` without the docs. Your values, their order and keys wa does not know stay; `config unset` does not
  put back what it removed, and a plain read never rewrites the file. `wa config show` gives each setting's default
  and what it does (cli-core 0.563.0).
- **From cli-core 0.563.0:** `config repair` mends the settings file's JSON syntax; `stats messages responses` and
  `stats messages waiting`; `tasks status`, `tasks review` and `tasks acknowledge`; `tasks add --open-new`.
- **From cli-core 0.564.0–0.567.0:** `store chats status` counts the chats the archive holds back to the first
  message, in part, or not at all; `stats tasks show` takes a query and counts the tasks opened and closed
  in a period (`-- created>=30d`); `has:transcript` finds voice messages that have a transcription.
- **`wa bot list` needs no profile word** (`wa <profile> bot list` still works; cli-core 0.567.0).

### Changed — may break callers

- **A new error code, `conflict` (exit 15), is in `wa commands --json` and the MCP tools' error schema**
  (cli-base 0.77.1). It means a write was refused because what it changes moved on since it was read. A change to a
  task that someone else changed since you read it now fails with it, not `configuration_error`, exit 3; the reason
  stays `task.stale` (cli-core 0.567.0).
- **`search all` ranks every source as one list, searches mail by meaning too, and finds records for a question
  typed as a sentence** (cli-core 0.564.0). Before, each source's hits took turns, and a question found only records
  that held every one of its words.

### Fixed

- **`wa account list` no longer shows a bot as a personal account that is not signed in.** A name that only the bot
  side uses (`config set --bot …`, `bot auth set`) is left out; a name that is your account and a bot too says
  `bot: true`. `wa mcp serve --profiles all` leaves bots out the same way (cli-core 0.567.0).
- **`wa <profile> config set --bot phone_number_id 100000000000001` works as `docs/bot.md` shows.** The id was read
  as a number and refused; it is now kept as the digits typed (cli-core 0.567.0).

## 0.28.0 — 03.11.2026

### Added

- **`wcat wa` runs the tool, and `wcat --help` lists it.** The package installs `wcat-wa` beside `wa`, and
  `wcat-wa --wcat-describe` prints the tool's name, version and description for `wcat`.

## 0.27.0 — 02.11.2026

### Added

- **`messages sync` keeps to the history limits too** (cli-core 0.551.0): a one-to-one chat is asked back at most
  `history_dialog_days`, a group `history_group_days`, and a group above `history_group_members_max` people is not
  asked; `--full-history` lifts it for one chat, and the answer says what it left out (`limited`).
- **`--compact`: one line per item** for an agent, from the same answer `--json` prints: `#<id> · time · sender ·
  text`, with paging and next steps as `#` lines; about half the bytes of the JSON (cli-core 0.550.0).
- **`server install` enables the service**, so `serve` starts at every login and after a reboot. A service an older
  `wa` installed is not enabled until you run `wa <profile> server install` again; `server status` says
  `starts_at_login` (cli-core 0.552.0).
- **`messages list` reads a window with a start and an end**: `'date>=2026-10-01 date<2026-10-20'`. A start reads
  forward, oldest first, and stops at the end; an end alone reads back from it, as before (cli-core 0.547.0).

### Changed — may break callers

- **whatsapp-cli requires cli-base 0.75.0** (cli-core 0.551.0).
- **A search that runs out of time stops at its time limit and says it was the time, not the query.** It fails with
  `timeout` and reason `query.time-limit` in about 2 s. On a large store it used to run past 90 s, past `--timeout`, or
  fail with `validation_error` / `query.too-large`, as if the query were wrong. The query was valid: add `chat:` or
  `date:` to search less of the store. A script that changed the query on `query.too-large` should treat
  `query.time-limit` as "narrow it", not "fix it" (cli-core 0.552.0).
- **`server install` fails where the service manager does not answer** (`systemctl --user`, or `launchctl` on
  macOS), after it wrote the unit. On macOS, `server stop` only unloads the agent: it starts again at the next login;
  `server uninstall` stops that (cli-core 0.552.0).
- **Since 0.26.0, a chat given as `<kind>:<text>` is read as a reference** (cli-core 0.546.0, noted here after the
  release): `chat:whatsapp/…` and `msg:whatsapp/…`, as other WireCat tools print them, work wherever a chat or a
  message is named. A chat whose title looks like `note:plan` is no longer found by that title; give its id or a part
  of the title. A reference to another account or messenger is refused and names the profile or the tool that opens
  it.
- **Since 0.26.0, an option after `--` is read as the option** (cli-core 0.546.0, noted here after the release):
  `messages sync -- <chat> --json` answers in JSON. Commands that take free text, such as `messages send` and
  `messages edit`, keep every word after `--` as text.

### Fixed

- **`messages delete` with no message id refuses with `validation_error`** before it connects. An empty id used to
  reach WhatsApp as a deletion of nothing and answer success (cli-core 0.551.0).
- **A sync whose reader goes away finishes its work.** When the program reading its output (the desktop app, a
  pipe) closed early, a long `messages sync` ended with `write EPIPE`; it now finishes and its run record says how
  (cli-core 0.552.0).
- **`--brief` now shortens a `search messages` hit** to its reference, chat, time, sender, excerpt and score
  (cli-core 0.550.0).
- **`messages list`**: a start such as `date>=2026-10-01` keeps a message sent at exactly that moment, and the
  `page.next` command of an answer runs as written (cli-core 0.547.0).
- **An MCP call whose answer names a step only you can take** no longer fails as a bug; the step is kept
  (cli-core 0.551.0).

### Security

- **Since 0.25.0, an agent can no longer loosen permissions** (cli-core 0.544.0, noted here after the release).
  `wa <profile> config set|unset permissions…` run by an agent, over MCP or in its own shell (Hermes, OpenClaw,
  Claude Code and others that mark it with `AI_AGENT`, `CLAUDECODE` or `OPENCLAW_SHELL=exec`), may only lower a level,
  never raise it. So the read-only the desktop app sets holds, even when a chat message talks the agent into running
  `config set`. Loosen permissions in your own terminal. Since the same release, the first run of a new version also
  refreshes a stale `SKILL.md` an older one installed (`WA_NO_SKILL_REFRESH=1` turns it off).

## 0.26.0 — 02.11.2026

### Fixed

- **A link's "History: … kept" counts only what reached the store** (cli-core 0.546.0). 0.25.0 already counted that
  way; the cli-core that tells it which batches were saved is now in.
- **`wa upgrade` no longer restarts `serve` into a version without its engine.** Right after a release the package
  manager can install the CLI and skip the engine package without a word; the restarted `serve` then stopped with
  "the WhatsApp engine is not installed". It now checks the engine first, restarts nothing when it is missing, and says
  to run `wa upgrade` again.

## 0.25.0 — 02.11.2026

### Added

- **History limits by chat kind** (cli-core 0.545.0). The history the phone pushes is kept for 3 years in one-to-one
  chats (`history_dialog_days`), 1 year in groups of more than 2 people (`history_group_days`), and not at all in a
  group above 50 people (`history_group_members_max`). What was left out is recorded per chat: `store status` lists
  it, and `search messages`, `search all` and `messages list --offline` answer `meta.complete: false` with a
  `history_limits` entry and the step that fetches it. `messages sync <chat> --full-history` keeps one chat whole.
  Live messages and what is already stored are never dropped.

### Changed — may break callers

- **Linking asks the phone for the longest history setting, 3 years by default**, instead of 10.

### Fixed

- **A link counts only what reached the store**: "History: N chats, M messages kept" no longer counts messages a
  store that could not write never kept.

## 0.24.0 — 02.11.2026

### Changed — may break callers

- **whatsapp-cli requires cli-base 0.73.0** (cli-core 0.543.0).

### Fixed

- **Mail sync no longer loads every stored email of an account each round**, which slowed every command sharing the
  store (cli-core 0.541.0).
- **History the phone sends after linking is kept until the local store has it.** A link while the store could not be
  written (a damaged file) marked every history part done, deleted it from WhatsApp's server, and reported the
  messages kept. Now a part counts as done only once cli-core has stored it; until then it stays in the device file
  and on WhatsApp's server, and the next `serve` hands it on again.

## 0.23.0 — 01.11.2026

### Added

- **A message hit names its files**: `search messages` and `search all` hits carry `attachments` (position, kind,
  name, size) (cli-core 0.532.0).
- **`messages download --offline`** copies the files this computer already holds and never connects; `--attachment
  <n>` picks one. `messages download` also takes a `msg:` locator in place of chat and id (cli-core 0.532.0).
- **`messages link` lists a message's files** (`files`); WhatsApp gives no file its own link, so each `url` is null
  with reason `unsupported_provider` (cli-core 0.532.0).
- **`doctor` says when the phone was last online, and warns from 12 days.** WhatsApp unlinks a device whose phone
  stays away about two weeks. The engine notes the phone's own read receipts and file answers in a stamp beside the
  keys; `doctor` answers `whatsapp.phone: { last_seen, days_away, warning? }`.

### Changed — may break callers

- **whatsapp-cli requires cli-base 0.71.0** (cli-core 0.529.0).

### Fixed

- **A `serve` unit survives the next `wa upgrade` with pnpm** (cli-core 0.534.0). `server install` wrote a versioned
  folder of pnpm's store that the upgrade removes; it now writes the link pnpm repoints. Run `wa <profile> server
  install` once after this upgrade.
- **A broken settings sync mends itself.** When WhatsApp's synced settings (mutes, archives, pins, labels, the
  address book) fail to apply, the engine runs a full sync of that collection, and if that fails too, asks the phone
  to rebuild it, at most every 48 hours. Before, the collection stayed stale until the device was linked again.
- **A message this device could not decrypt is asked of the phone.** If the sender does not resend it within 5
  seconds, the engine asks the owner's phone for it (whatsmeow's `AutomaticMessageRerequestFromPhone`), and the
  answer is stored like any message. Before, such a message was lost.
- **WhatsApp's refusal of a message to a new contact says so, and until when.** Send code 463 answers
  `permission_error` with reason `account.reachout-restricted` and, when WhatsApp announced the restriction, its end
  (`until`); codes 421 and 479 answer `message.rejected`. Both used to be a bare "WhatsApp refused the request".
- **A message sent from a one-shot command can be sent again when the recipient's phone asks for it.** The engine
  keeps a copy of each sent message in the device file for 7 days (whatsmeow's `UseRetryMessageStore`); before, only a
  running process could answer such a request, and the message stayed unreadable for that recipient.

## 0.22.0 — 01.11.2026

### Added

- **`doctor` counts the engine's warnings of the last day under `provider_log`** (cli-core 0.528.0). They are always
  kept now, phone numbers masked, in a private per-profile file of at most 1 MB with one older file; `decrypt` counts
  messages that could not be read. `WA_ENGINE_LOG` now only moves the file.

### Fixed

- **History the phone sends after linking is no longer lost to a command that does not save it.** The phone sends
  its history in parts, for minutes. A send, a download or `messages sync` connected in that time downloaded a part,
  dropped it and told WhatsApp it had arrived. Now every announced part is written to the device file before it is
  acknowledged, and only `serve` or a link downloads it; a part another command heard waits until `serve` connects.
  A part that cannot be written is left unacknowledged, so WhatsApp sends it again.
- **A fresh link no longer loses the phone's history announcements to a busy device file.** Two messages decrypted
  at once failed with `database is locked`, and the phone did not send them again. They now wait for each other.
- **Linking asks the phone for up to ten years of history.** Without a limit the phone's full sync covers one year;
  older chats held only their latest message, and `messages sync` could not count back past that year. A profile
  linked before keeps its one year until it is linked again.
- **`messages sync` on a chat with nothing stored says when to try again**: once `serve` has saved its next message.
  Its progress says how far back it got as a date, and a chat synced back to its first message no longer reads as
  "held from <date> only" (cli-core 0.517.0).
- **`conversations list` and `conversations show` no longer read a failing store as "nothing stored"**, and the
  `search messages` help no longer points mail searches at `wa` (cli-core 0.526.0).
- **The docs say to keep `serve` running after linking**, and on Linux to enable its unit at login: `server install`
  writes it but does not enable it ([after linking](docs/installation.md#after-linking-keep-serve-running)).

## 0.21.0 — 31.10.2026

### Added

- **A recorded run lists each request under its operation (cli-core 0.467.0).** Every request to the
  WhatsApp engine, and every Graph API call and media download of `wa <profile> bot`, is a `wire` line in the run's
  `events.jsonl` with its duration, outcome and error code. Engine lines keep a message's id, never a chat's id, a
  phone number or text; Graph lines keep the path with ids as `:id`, never the address as sent or its query.
- **`search messages` says how many messages match in all: `page.total`** (cli-core 0.501.0). `--json` adds
  `page.total: { value, relation }`, shaped as Elasticsearch's `hits.total`: `eq` is the exact count, `gte` a lower
  bound (counting stops at 10,000). The terminal adds `showing 1–20 of 144` under the hits.
- **`search messages --discover` shows follow-ups**, later messages that may cancel or change a hit, and no longer
  fails on a question with a time or a ratio ("until 22:00?") (cli-core 0.492.0, 0.496.0).
- **`messages list --offline`, `search messages` and `search all` say when the store holds a chat only in part**,
  with the `messages sync` step that would fill it (cli-core 0.493.0).

### Changed — may break callers

- **`search messages --discover` searches by meaning when the query uses `-`, `NOT`, `OR`, groups, phrases or
  `exact:`** (cli-core 0.506.0). Such a query ran strict search alone. Now its words still match the whole query
  (`discovery.method: "lexical-strict"`), and messages near in meaning to its wanted words join them. Every hit found
  by meaning, and every reply and follow-up added, matches every field of the query and every excluded word.

- **whatsapp-cli requires cli-base 0.67.0** (cli-core 0.501.0).
- **`search messages`, `search all` and `messages list --offline` answer `meta.complete: false`** when a chat they
  read is held only in part, with `missing` and `next` naming it (cli-core 0.493.0). A script that read
  `meta.complete` as "every source answered" now also sees the archive's gaps.
- **An unknown `transcribeWith` in a profile refuses to transcribe** with `validation_error`, naming the four values;
  any value other than `local` used to mean asking the messenger first (cli-core 0.499.0).

### Fixed

- **`search messages --discover` with a narrow filter (`chat:`, `date:`) ranks that filter's own messages by
  meaning** when it holds at most 100,000 messages, instead of the 100 nearest overall, so it fills its page
  (cli-core 0.506.0).
- **`search messages --discover` works on a read-only store** (cli-core 0.506.0).
- **A long rebuild in one process no longer makes another process's write fail with "database is locked"**
  (cli-core 0.506.0).

### Security

- **A run with moved folders no longer copies the owner's sign-in into the keyring when it refreshes a token**
  (cli-core 0.494.0).

## 0.20.0 — 31.10.2026

### Changed — may break callers

- **Notes, documents and contact notes are found by any part of a word, in any letter case.** `search notes 'bud'`
  finds «Budget», and a Cyrillic word matches whatever its case; the title is searched too, not only the text, and
  results come back in milliseconds. A search of one or two characters is refused with "search needs at least three
  characters", as message search already does; an empty one still filters nothing. The first run after the upgrade
  moves your local store to a new format (version 40); notes stored before it are indexed in batches by
  `search notes` or `store migrate`, and until then they are matched as before. Nothing is fetched from WhatsApp. Run
  every WireCat command line tool on this version the same day: an older one does not index new notes in a store
  already at version 40. cli-core 0.490.0.

### Fixed

- **A budgeted mail sync finishes locating a large folder** in the shared store (`memo`, `mail`). cli-core 0.491.0.

## 0.19.0 — 30.10.2026

### Fixed

- **`tags list name:` ignores case in any alphabet, not only Latin.** `tags list 'name:*ТАРТ*'` now finds a chat or
  contact called «Тартус»; before, only A–Z folded, so a Cyrillic, Greek or accented name missed unless the case
  matched. The first run after the upgrade moves your local store to a new format (version 38) and fills the folded
  copies of chat titles and contact names; nothing is fetched from WhatsApp. cli-core 0.484.0.

### Changed — may break callers

- **The first screen (`--help`) lists `gcal` under "Works with"**, beside `drive`. cli-core 0.482.0.

## 0.18.0 — 30.10.2026

### Added

- **`messages transcribe` hears an audio file someone sent, not only a voice note.** An iPhone recording reaches
  WhatsApp as an `audio/mp4` file; it is now transcribed by the local model. MP3, FLAC and Ogg Vorbis need nothing
  extra; AAC/M4A needs `ffmpeg` on the machine, and without it the command says so. Audio longer than an hour is
  refused. cli-core 0.481.0.

## 0.17.0 — 29.10.2026

### Added

- **A shared contact card shows its name and phone**, online and from the store: in JSON the attachment has `contact`
  (`name`, `first_name`, `last_name`, `phone`). The vCard itself is still never printed. Needs cli-core 0.477.0.
- **`reactions list <chat> <message>`** shows who reacted to a message, newest first, and takes `reaction:🔥` and
  `--limit`/`--cursor`. WhatsApp has no request for it, so the list is what the local store received (the history push,
  `serve` and `watch`), not a live answer: a reaction sent with `reactions add`, or one that arrived while nothing
  listened, is missing. Each person is listed once, with their newest reaction; one taken back is left out. A channel
  refuses it (`reactions.broadcast`). Needs cli-core 0.480.0.

### Changed — may break callers

- **`contacts info` is `contacts show`**, which takes `--offline` to answer from the store alone. `--show-phone` is gone,
  so a script that passes it fails as an unknown option; drop it. `--hide-phone` is the opt-in that leaves a number out
  (WhatsApp gives none for the account or a person, so it changes nothing here). The MCP tool `contacts info` is gone
  and a saved permission `contacts.info` is refused with the `config unset` that removes it; `contacts.show` covers it.

## 0.16.0 — 29.10.2026

### Changed — may break callers

- **The agent skill is listed on ClawHub as `wirecat-whatsapp`.** Install it with
  `openclaw skills install @wirecat/wirecat-whatsapp`. The `whatsapp-cli` listing is no longer updated.
  `wa skill install` still writes `skills/whatsapp-cli/`.

## 0.15.0 — 29.10.2026

### Changed — may break callers

- **`wa mcp serve` with no profile is refused; name what it serves.** Run `wa <profile> mcp serve` for one profile,
  `wa mcp serve --profiles work,personal` for a list, or `wa mcp serve --profiles all` for every profile. With none it
  exits `2` with `validation_error` and lists the profiles. The same holds for `--http`, `mcp revoke`,
  `mcp server start|stop|status` and `mcp config`. An app entry that runs `wa mcp serve` with no profile stops
  working: print it again with `wa mcp config --profiles all`, or `wa <profile> mcp config`. The MCP Registry entry
  now runs `wa mcp serve --profiles all` (cli-core 0.470.0).
- **cli-core 0.473.0.** Every message `wa` prints says whether you sent it (`sender_is_me`). A failed run's record
  keeps the network's error code (`runs show`, `error.cause_code`). `--offline --transcribe` lists the voice messages
  it could not transcribe under `missing`, with the command that does.

## 0.14.0 — 29.10.2026

### Changed — may break callers

- **cli-core 0.469.0 and cli-base 0.65.0.** cli-core 0.469 accepts only cli-base 0.65, so both pins move together.
  cli-base 0.65 knows the verbs `serve` and `revoke`, so their lint overrides are gone, and its `cli-dev bundle` finds
  a server started with a flag before `mcp serve`. From cli-core 0.467 every run is recorded by default, successes
  too, and says who asked for it (`via`); `record: false` now keeps failures. From cli-core 0.468, an MCP server offers
  a command that only fetches into the store through its read tool.
- **The MCP server is `wa <profile> mcp serve`; `wa <profile> mcp` alone prints help.** Browser logins are
  forgotten with `wa <profile> mcp revoke` instead of `mcp --revoke`, and `wa mcp serve` with no profile serves every
  profile. A bot's server is `wa <name> bot mcp serve`. An app entry that runs `wa personal mcp` must change to
  `wa personal mcp serve`: run `wa personal mcp add <app>` or `wa personal mcp config` again. `mcp server start`,
  the entries `mcp config` prints and the MCP Registry entry already run the new command (cli-core 0.463.0).
- **`wa skill show|status|install --json` print `{ item, meta }`.** The skill's fields moved under `item`; the
  Windows installer reads them from there (cli-core 0.462.0).
- **`wa account list` says whether each profile is signed in on this computer** (`signed_in`), and search hits of
  every kind name the fields an agent must read as data (`untrusted`). A caller that checks them against an older,
  strict copy of the schema refuses the new field (cli-core 0.464.0 and 0.466.0).

### Added

- **`wa <profile> mcp server status` says what each logged-in browser app last did** (cli-core 0.454.0).
- **`wa upgrade` restarts the browser MCP server that `wa mcp server start` launched** on the same port, address and
  limits (`mcp_servers`, old → new version); one started by hand is left running and named. Agent sessions over
  stdio still on the old version are listed (`stale_sessions`): restart them from your agent app. This works from the
  next upgrade on (cli-core 0.464.0).

### Fixed

- **`wa` starts in about half the time: the package runs from a bundle.** A command loaded about a thousand module
  files before doing any work; it now loads a few dozen that hold the same code, built by cli-base's
  `cli-dev bundle`. Warm `wa messages list --help` went from 416 to 200 ms, `wa --version` from 39 to 18 ms. Output is
  unchanged; the WhatsApp engine is still found in its platform package. A running `wa serve` or `wa mcp serve` loads
  all of its code soon after it starts, so upgrading `wa` in place does not break it. The package is larger: 2.7 MB
  to download instead of 0.3 MB.
- **`wa mcp serve` with no profile marks the profiles that are not signed in.** It listed every profile, so an app
  could pick one with no linked device and fail. Each profile is now labelled (`default — not signed in`) in the
  app's menu and in the description, and a call for one that is not signed in answers how to sign it in:
  `wa <profile> setup`, or from WireCat Desktop.
- **The login page of the browser MCP server says each code works for one login.** After an app logs in, a new code
  appears in WireCat Desktop and in `wa mcp server status` (cli-core 0.466.0).

## 0.13.0 — 27.10.2026

### Added

- **`wa mcp` with no profile serves every profile, on stdio and with `--http` (cli-core 0.450.0).** An AI app needs one
  connector for WhatsApp, not one per profile. Each tool takes a required `profile` (every profile here, no default)
  and the agent is told to ask when you did not name the account; the call runs in that profile's own
  `wa <profile> mcp`, so its permissions apply as before. WhatsApp allows one connection per account: run
  `wa <profile> serve` while another `wa` process may hold it. `--public-url` takes a path, `https://<name>.ts.net/wa`.
- **An unlinked profile's error also offers WireCat Desktop.** `is not linked to WhatsApp` now says: run `wa <profile>
  setup` in a terminal, or link from WireCat Desktop (Tools → WhatsApp → Manage). The skill no longer says `chats
  delete|clear` are left out of MCP: at level `ask` MCP runs them.
- **`wa skill install --for hermes` gives Hermes Agent the skill, and `wa skill status` says what Hermes reads (cli-base 0.59.0).** It adds `~/.agents/skills` to Hermes's `skills.external_dirs` through `hermes config set`, keeping the folders already listed, or copies the file into Hermes's home when that fails. With no Hermes installed it fails with `not_found` and writes nothing. A bare `wa skill install` and `--for all` still write only the Claude Code and `~/.agents/skills` copies. `skill status --json` gains `hermes` beside `targets`.
- **A run started by OpenClaw or Hermes Agent names that agent (cli-core 0.437.0).** `runs show` gives `agent` as `openclaw` for a command OpenClaw's agent ran, with `from_chat: true` when a chat message started it; a Hermes run carries its session, so a task claim from Hermes is held per session.
- **The `whatsapp-cli` skill tells OpenClaw and ClawHub that it needs `wa`, and how to install it** (`metadata.openclaw`: `requires.bins` and the npm package `@wirecat/whatsapp-cli`). With `wa` missing from PATH, OpenClaw marks the skill not ready and offers to install the package. Claude Code and Codex ignore the block.
- **`wa <profile> mcp server start|stop|status` runs the HTTP MCP server in the background (cli-core 0.445.0).** `start` takes `--public-url`, `--port` and `--permission` as `mcp --http` does and returns once the server listens; `status` gives the port, the address, the one-time login code and the apps that logged in; `stop` ends only the server it started.

### Changed — may break callers

- **wa needs cli-base 0.63.0 (cli-core 0.452.0).** Nothing wa uses changed in it.

- **A run record keeps the command line as typed (cli-core 0.439.0 to 0.447.0).** `runs show` and `run.json` carry `argv`, the words after `wa`, with secrets `[redacted]` (a secret-named option, a password in a URL, a known token format, a random-looking string) and a phone number never kept. `wa <profile> config set record_input false` keeps `[redacted]` in place of every typed value that may be text. Recorded events still hold ids, never a chat's title or a message's text.

### Fixed

- **Search by meaning and `--discover` run on the native ONNX Runtime on Windows too (cli-core 0.451.0).** After
  `wa <profile> models download`, text models and the reranker use the native library on Windows x64 and arm64, as
  they already did on Linux and macOS: 2–3× faster than WebAssembly. The download takes `onnxruntime.dll` from the
  `onnxruntime-node` npm package (113.5 MB, once, checked by sha256). Picture models (CLIP, SigLIP2) use the native
  library as well, wherever it is installed. Results are the same.
- **Every command spends less time getting ready (cli-base 0.62.0, cli-core 0.449.0).** The check of shared commands now
  describes each command once, not again for every group above it. It was about 60% of each command's setup; in tg a
  warm `run(["--version"])` went from 49 to 29 ms. It catches the same changes as before.

- **Search by meaning and `search messages --discover`'s reranker run 2–3× faster on Linux and Apple-silicon Macs after the next `wa models download` (cli-core 0.448.0).** The download installs a native ONNX Runtime, and the models run on it; without it they run as before. The reranker now reads only the start of the message a hit replies to (cli-core 0.447.0).

## 0.12.0 — 26.10.2026

### Added

- **`search messages --discover` reranks its first 50 hits once a reranker is downloaded (cli-core 0.435.0).** A local model reads the question with each hit, and its score is mixed with discovery's own; the hits after the first 50 keep their order. The default is mMARCO (136 MB, `wa models download mmarco`); the profile setting `search_reranker` picks `bge-reranker-v2-m3` (588 MB) or `off`. Each reranked hit has `discovery.reranker_score`; `score` stays discovery's. Without the model, discovery keeps its order and says `not reranked: …` (in `--json` and MCP: `missing` and `next`). A search never downloads a model and never sends text anywhere; `--exact`, `--newest` and strict queries are untouched.
- **`search all` finds messages by meaning too, once e5-small is downloaded and messages have their vectors (cli-core 0.435.0).** The meaning hits are merged with the word hits into one messages list; each item's `foundBy` says which search found it. A query with NOT, or with a filter under OR or in a group, stays words only. Without the model or the vectors, `search all` reads words as before and says why. `--exact` and `--backend server` stay words only.

### Changed — may break callers

- **The shared store moves to version 34 (cli-core 0.434.0).** Search by meaning ranks through a vector index kept in the store, built on the first open by this version. Once this version opens the store, a CLI on cli-core 0.433.0 or older refuses it and asks to be upgraded, so upgrade every WireCat CLI that shares the store together. When the index's SQLite extension is missing or does not load, opening the store fails with `store.vector-extension-missing` or `store.vector-extension-failed`: reinstall wa. `store check` reports `vector_indexes` and fails when an index is out of step.
- **`wa upgrade --help` shows only `wa upgrade --check` as its example (cli-core 0.433.0).** The bare `wa upgrade` example is gone: copied and run, it upgraded.
- **Analysis through Anthropic sends the key as `Authorization: Bearer` (cli-core 0.433.0).** It used to send `X-Api-Key`. A gateway at a custom `models.<purpose>.base_url` that reads `X-Api-Key` must read `Authorization` instead.

### Fixed

- **A stored vector goes once no text in the store uses it (cli-core 0.435.0).** An image whose picture changed and a purged chat (`store clear --left`, a chat merged into another) left vectors behind, and no longer do. `store rebuild` drops the ones older versions left (`unused_vectors_dropped`), and `store check` counts them (`vectors.unused`).
- **`conversations embeddings clear --chat` drops the chat's message vectors too (cli-core 0.435.0)**, not only its conversations'.

## 0.11.0 — 25.10.2026

### Changed — may break callers

- **A failed `bot` command's run names the Cloud API call that failed.** `runs show` and `runs list` give its `error.http` the `method` and `endpoint_template` beside the status — `{ "method": "POST", "endpoint_template": "/v23.0/:id/messages", "status": 400 }` — where before they had only the status. Every id in the path is written `:id`, so the phone number id, the business account id and a media id never reach a run or a trace. Bot requests in `--trace` and in a recorded run carry the same two fields, and a pretty trace line shows them after the operation's name. A script that parses `--trace` text sees that extra column.

### Added

- **`store reset --dry-run` lists what a reset would empty and deletes nothing** (cli-core 0.429.0): the store's files and bytes, every data table with its rows, whether a backup comes first, and whether a serve or another process has the file open.
- **`search messages --discover` also finds messages close in meaning** once e5-small is downloaded and `conversations rebuild` has given messages their own vectors (cli-core 0.432.0). Each hit's `discovery.found_by` says which search found it. Until then discovery searches by words as before and says why. Nothing is downloaded and no text leaves the computer.

### Fixed

- **A bare `--version` answers before the program loads**: the bin starts through `@wirecat/cli-core/cli/start` (cli-core 0.429.0).

## 0.10.0 — 25.10.2026

### Changed — may break callers

- **Each command is checked under its own permission key (cli-core 0.421.0).** `chats unmute` is checked only as `chats.unmute`, so a level saved on `chats.mute` no longer applies to it. `messages sync` is checked as `messages.sync`; a level on `messages` still applies. A saved permission key that no command checks now stops every command, bot ones included, with the `config unset` that removes it.
- **`doctor --json` reports the config file's problems as `config.issues` (cli-core 0.423.0).** `config.error` is gone. Each issue has a `kind` (`invalid_json`, `unknown_setting`, `unknown_permission`, `missing_setting` or `invalid_value`), the `file`, the `profile` and `key` where they apply, `line` and `column` for invalid JSON, a sentence that says what the value has to be (never the value), and `fix`, the `config unset` command that removes it. `doctor` lists every problem in the file, still exits 0, and still answers when the JSON is broken. A profile lock, a flag or an environment variable the settings refuse is reported in `settings.error`.
- **`default_profile`, `analysis_provider`, `analysis_model` and `analysis_base_url` are unknown settings, and `WA_ANALYSIS_PROVIDER`, `WA_ANALYSIS_MODEL` and `WA_ANALYSIS_BASE_URL` are not read.** A file that has one is refused like any unknown setting, with the `config unset` that removes it. Analysis is set with `models.analysis.provider`, `models.analysis.model` and `models.analysis.base_url` (`WA_MODELS_ANALYSIS_*`); `--model` and `--base-url` of `conversations links rebuild` override those.
- **A command refused for a problem in the config file names the first problem and the command that removes it**, and says how many more `doctor` lists. `config show`, `set` and `unset` run on such a file, and `config unset` removes a setting no schema knows. An unknown permission key in any section of the file is refused, not only in the sections the command reads.
- **`config set` saves `config.json` readable by you only (`0600`) (cli-core 0.428.0, cli-base 0.57.0).** It used to rewrite the file as `0644`. Anything that reads the config as another user — a system-wide service, a container under another uid — can no longer read it after the next save; run it as the owner, or give it its own config.
- **A run record names how it was started and why it failed (cli-core 0.425.0).** `run.json`, `runs list`, `runs show` and `search runs` gain `cli_command` (the whole command, `wa messages list`), `argv` with every value that may be content written `[redacted]`, `agent` (the coding agent and its session, where it gives one) and, for a failed run, `error`. A run with no profile named leaves `profile` out instead of recording `default` (cli-core 0.424.0).
- **The first screen says zm and drive are "searchable with your other WireCat data"** (cli-core 0.426.0).

### Added

- **`wa skill status` and `wa skill show --for claude|agents`** (cli-base 0.56.0, through cli-core 0.427.0). `skill status` says, for Claude Code and for `~/.agents`, whether the installed SKILL.md matches this version; `skill show --for` prints the copy installed there.
- **`wa store tables list` lists every table of the local archive** with its kind and rows; `--full` adds each table's size (cli-core 0.427.0). `store info` also says which tools opened the store, its journal mode, pages, migrations and last backup, and counts by provider, chat kind, account, year and attachment kind.

### Fixed

- **A crash in the middle of a command is reported like any other failure.** It used to print Node's stack trace; now it prints the `internal_error` failure (`command.crashed`) — one line at a terminal, the JSON error object otherwise — and still exits 1. A stack trace tells a script nothing it can act on, and can carry text that should not reach the screen. A script that read the stack trace on stderr reads the error object instead.

### Security

- **`doctor` reports a `config.json` or config folder that other users can read, with the `chmod` that fixes it (cli-core 0.428.0).** `files.problems` lists the config file (wants `0600`) and its folder (wants `0700`), also when `WA_CONFIG_DIR` names the folder, and stderr prints `to make it private: chmod 600 '<path>'`. `files` is in the answer also with no profile named and when the settings are refused. Nothing is changed on disk; Windows is not checked.

## 0.9.0 — 25.10.2026

### Added

- `wa --help` names `wa account list`, which lists your profiles and their logged-in accounts.

### Changed — may break callers

- **The shared store moves to version 33 (cli-core 0.420.0).** Once this version opens the store, a CLI on an older cli-core refuses it and asks to be upgraded, so upgrade every WireCat CLI that shares the store together.

## 0.8.0 — 24.10.2026

### Added

- The owner-run `bin/live-oneshot-drop` can send its two test messages automatically with
  `--sender-profile`, using two explicitly confirmed accounts owned by the same person.

- **Session and setup receipts declare their actual provider schemas.** The complete contract audit checks them alongside shared entities.

- Preview a group or channel invite with `chats inspect` without joining it.
- `account sessions list` shows linked device ids and marks this device. Names and last-active times are unavailable.
- `chats folders list` and `show` read custom WhatsApp Lists and their chats from synced label state.
- Incoming community announcement comments are decrypted into their post's stored thread; `messages comments`
  reads the comments this device has received. Channels have no comments, and comment sending stays unavailable.

### Changed — may break callers

- The one-shot regression checks the receiver's store before restarting `serve`; delivery only after restart
  is inconclusive. Lost messages and inconclusive checks now return nonzero.

- **Template lists use a query instead of a name flag.** Replace `bot templates list --name hello_world` with
  `bot templates list name:hello_world`. Meta applies the name predicate before paging; unsupported query fields
  are refused before a request. The retired flag has no compatibility alias.

- **Shared CLI contracts require explicit provider overrides.** Discovery includes the inherited definitions, schemas, reasons and exact deliberate differences. Contact activity filters with `scope:` and `at:`, and diagnostic run searches with `started_at:`. Unknown roster and webhook type lists are omitted instead of `null`.

### Fixed

- Permission-denied commands stay discoverable in CLI and MCP with current availability and reasons. Calls still enforce permissions; a listed command grants no execution access.
- The owner-run one-shot regression can pause and restore a persistent systemd user service, including one
  that selects its profile through its environment instead of a command argument.

- Full settings sync recovers stars and deletions as history updates, instead of presenting them as new live events.
- The installation guide explains how to allow the optional agent-skill hook with npm's scoped `--allow-scripts` flag.

## 0.7.0 — 24.10.2026

### Added

- The first command at a terminal asks once for your languages, other WireCat tools to install, and whether
  commands and agents may only read. Pipes, agents and noninteractive runs skip the questions.
- Preview a group or channel invite with `chats inspect` without joining it.
- `account sessions list` shows linked device ids and marks this device. Names and last-active times are unavailable.
- `chats folders list` and `show` read custom WhatsApp Lists and their chats from synced label state.
- Incoming community announcement comments are decrypted into their post's stored thread; `messages comments`
  reads the comments this device has received. Channels have no comments, and comment sending stays unavailable.

### Changed — may break callers

- **Live JSON output uses item and end records.** `watch --jsonl` wraps each message or event in
  `{ "type": "item", "data": … }`, uses snake_case fields and finishes with a `type: "end"` record.
  Update scripts that consumed bare messages or events.
- **Diagnostic search is `search runs`.** Replace `runs search` and its filter flags with query terms such as
  `status:failed`, `error_code:timeout`, `operation:messages.download` and `profile:work`.
- **Duplicate-task lists require `tasks duplicates list`.** The bare group shows help.
- **MCP exposes more writes through permission keys.** Commands that change future permissions or automation
  require `mcp.authority: allow`; raw Cloud API calls require `bot.api: allow`. Both default to `deny` over MCP.
  Store maintenance and other writes follow their command permissions.
- **Shared commands use canonical names without compatibility aliases.** Use `contacts info|events|aliases`,
  `chats links`, `metadata show|sync`, `tasks update`, `commands info`, `mcp add|check` and
  `doctor reports show|create`. Models use `models list`, `models download` and `models keys`.

### Fixed

- Commands to end other sessions or remove contacts are hidden from help, discovery and MCP because a linked
  WhatsApp device cannot perform them.
- **The agent skill describes explicit read receipts correctly.** Reading changes no read state;
  `chats mark-read` clears the unread mark and sends the receipt. The top help points to linking examples
  without promising Windows instructions that setup help does not contain.
- Full settings sync recovers stars and deletions as history updates, instead of presenting them as new live events.
- The installation guide explains how to allow the optional agent-skill hook with npm's scoped `--allow-scripts` flag.

## 0.6.0 — 24.10.2026

### Added

- **`wa <profile> bot`: a WhatsApp Business number on Meta's Cloud API.** A bot profile keeps an access token in the
  system keychain (`bot auth set`) and the number's ids as settings (`config set --bot phone_number_id …`). `bot me`
  names the number; `bot api <operation>` runs any of 63 Cloud API operations generated from Meta's OpenAPI file, and
  asks before the ones that cannot be undone, such as `register-phone-number`. It never links a device or starts the
  engine. What to watch for: never register a number whose WhatsApp you use on a phone — that deletes its account.
- **A bot sends text, replies, files and templates.** `bot messages send` writes to a phone number in digits or to
  `user:<id>`; a file goes up once and is sent by its media id. `bot templates list` and `bot templates send <chat>
  <name> [language]` cover the approved messages, the only kind WhatsApp delivers more than 24 hours after a person
  wrote. `bot media download <id> --output <file>` saves a received file. WhatsApp has no silent message, edit or
  delete for a bot, so those are refused.
- **A bot receives messages by webhook: `bot watch --public-url <tunnel address>`.** Meta never lets a client poll,
  so `wa` listens on `127.0.0.1:8766` behind your tunnel, answers Meta's subscription check with the verify token,
  refuses any delivery not signed with your app secret, and acknowledges a delivery only once it is in the local
  store. Keep both with `bot auth set --secret app-secret` and `--secret verify-token`. `bot webhooks set <url>`
  points this number's webhook at the address. Delivery receipts arrive too. With the store holding a person's last
  message, a free-form send more than 24 hours later is refused before it leaves.
- **`bot mcp` serves the bot's commands to an agent**, as tg and max do, and [docs/bot.md](docs/bot.md) walks through
  Meta's test-number setup, the tunnel and each command.
- **Verified media backups.** `attachments download <dir>` archives available files across chats with size and
  SHA-256 manifests; `attachments check <dir>` verifies them offline. `attachments jobs` manages opt-in Linux
  daily timers. Completed copies survive interrupted runs and message-store deletion; interrupted files restart.
  `attachments move <dir> <archive-dir> --before-time <time>` moves older images into another verified archive,
  retaining relocation records so checks follow the copies and later downloads do not duplicate them.
- Saved voice-note transcripts match word forms and spellings that speech recognition may have garbled.
  `text:` searches written text only; `exact:` disables expansion for that word.
- **cli-core 0.394.0.** Store and statistics commands gain examples, and `contacts prepare` gives a cited brief before a conversation.
- **Upgrades are checked against saved state from version 0.2.0.** Offline validation uses a synthetic
  profile to check that configuration, stored messages and the device database location survive an upgrade.
- **Pull requests cannot grow the command-lint baseline.** New violations must be fixed or carry a dated,
  reasoned override, so adding a feature cannot silently weaken the existing checks.

### Changed — may break callers

- **Shared flags use one meaning.** Analysis uses `--analysis-provider`, vectors `--embedding-provider`, consent removal `--consent-provider`, tag ownership `--claim` and stored-answer removal `--answer-model`. Contact notes read `--text-file`; group message lifetime is `--disappear-after`. Catch-up views use query terms such as `inbox kind:group`. Old CLI flags remain hidden aliases for one compatibility release and cannot be combined with their replacements; saved MCP requests must use canonical arguments.
- MCP message deletion takes `message`, chat export takes `chat`, and duplicate-task operations take `task`
  and, for a pair, `other_task`. Update saved MCP requests using `messages`, `chats` or `dup`.
  CLI positional arguments keep their order.
- Command discovery (`commands` and `commands schema`) rejects `--jsonl`; use `--json` for its single document.
- **Read commands no longer send read receipts.** `messages list`, `inbox` and `review` drop `--mark-read` and
  `--no-mark-read`; remove `catch_up_marks_read` from configuration and use `chats mark-read` explicitly.
- **Misspelled permission keys now stop the command.** Correct or unset keys such as `messages.sedn` before running.
- **A mistyped profile lists the real profiles.** An unlinked profile's login hint now points to `setup`.
- **Setup returns suggested commands in `item.commands` and login details in `item.session`.** Update scripts
  that read `item.next` or `item.device`; `next` is reserved for structured continuation steps.

### Fixed

- cli-core 0.399.0 supplies the shared flag migration, additional help examples, offline review and the updated MCP server dependency. The command-lint baseline drops from 52 entries to 38; guides, skill and the generated reference use the released flags.
- Message-search commands no longer list or delete saved meeting searches.
- Command corrections preserve the chosen profile; help shows concise descriptions and concrete examples.
- **More useful command discovery.** cli-core 0.396.0 adds shared examples, concise skill summaries and profile-preserving corrections for joined command paths; cli-base 0.50.2 recognizes the approved messenger vocabulary and flag roles. Command discovery uses `--json` and refuses `--jsonl`.
- **Input errors name the selected command's flags.** WhatsApp adapters report domain fields for unsupported invite-link filtering, conflicting name fields and privacy refusals; cli-core formats those fields at the CLI boundary.
- **CI scans the checked history.** An unrelated fetched branch no longer fails a clean pull request's secret check; findings in the checked commit or any ancestor still block it.
- **A ban's end is shown in the local time zone and names that zone.** Stored timestamps remain UTC.
- **Unexpected engine failures use the provider error code.** Known validation and messenger errors keep their codes.
- **Agents are no longer offered channel comments, which WhatsApp cannot read** (cli-core 0.393.0). A direct call
  fails before connecting. Commands also show more concrete examples in their help.

### Security

- **The engine uses the patched Go certificate verification library.** Release and monthly checks now
  audit reachable Go vulnerabilities, and dependency updates cover the engine's Go module.
- **Local releases run engine tests, the coverage floor and security checks before publishing.** The npm token
  is supplied only to publishing, and publishing skips lifecycle scripts because validation already built the package.

## 0.4.0 — 22.10.2026

### Changed — may break callers

- **A call with no `outcome` may have ended.** Before, a call message with no `outcome` in `provider_metadata` was
  always still ringing. Now a call that ends for a reason `wa` does not know is kept as "Voice call" with no
  `outcome`, so it does not pass as missed or answered. A script that reads a missing `outcome` as "ringing" should
  read the text as well: a ringing call's text starts with "Incoming".

### Fixed

- **A call answered or declined on your phone is stored as answered or declined, not missed.** While `serve` or
  `watch` runs, WhatsApp tells a linked device only that the call was taken or turned down on another device, and
  `wa` read every such end as missed. Now a call you answer on the phone is "Voice call" with `outcome: answered`,
  one you decline is "Declined voice call", and one that rang out or that the caller hung up before you answered is
  "Missed voice call", as the phone shows it. An answered call taken on the phone has no `duration`: this device does
  not hear when it ends, and `wa` no longer stores `0` for it. A call that rang while `serve` was not running, and
  whose end the reconnect does not bring, is stored as missed instead of staying "Incoming voice call".

## 0.3.0 — 22.10.2026

### Added

- **Date filters say how they read the date** (cli-core 0.384.0). The JSON answer of a command with a date filter,
  such as `contacts context`, `contacts timeline`, `messages sync`, `chats moderate` and `store export`, gives
  `meta.window` with the `since` and `until` it used, in UTC, and `meta.timezone` when a date you typed had no zone
  and was read in the local one.
- **cli-core 0.382.0.** The first run opens the local store as version 28, which adds columns and removes
  nothing.
- **Your messages show whether they were delivered and read.** In a one-to-one chat, a message you sent carries
  `delivery`: `delivered` once it reached the other person's phone, `read` once they opened it. It comes from
  WhatsApp's receipts, which `serve`, `watch` and any other command keep, and from the history push. It only moves
  forward. A group's messages have none. `watch --events` prints each receipt. Needs cli-core 0.382.0 (store version
  27). The engine speaks protocol 44.
- **A chat's mute, archive and unread mark from the phone are kept** (cli-core 0.382.0). While `serve` or `watch`
  runs, and from the history push, the local store saves whether a chat is archived, muted and until when, and
  marked unread. So `inbox` and `review` over the store leave out muted and archived chats, and `inbox` lists a chat
  you marked unread. A chat read on the phone loses its unread mark, and the store now counts each new message from
  someone else after that read, so `inbox` shows a chat again once a new message arrives. `chats show` shows
  `muted_until` and `marked_unread`. What to watch for: a read on the phone resets the chat's last-message time to the
  newest message the phone read. Engine wire change: `mutedUntil` and `markedUnread` on a chat. Engine protocol 45.
- **Calls to you are kept as messages, so `inbox` and `review` show who called.** While `serve` or `watch` runs, a
  call becomes a message in the caller's chat: "Incoming voice call" as it rings, then "Missed voice call", "Declined
  voice call" or "Voice call" when it ends. It carries `"action": "call"` in `provider_metadata`, as tg marks its calls,
  so chat stats do not count it as something said. A group call is kept as it rings. `wa` never answers or declines a
  call. The engine speaks protocol 42.

### Fixed

- **A store the pre-rename `cli-messaging` wrote is refused again, and left untouched** (cli-core 0.385.0). Since
  cli-core 0.382.0 such a file was opened and failed with `internal_error`; it now fails with `configuration_error`.
- **`chats list` shows the groups you are in.** WhatsApp has no chat list, so the store knew only the groups a
  history push or a message had named, and `chats list kind:group` could come back empty. Every connection now saves
  the groups you are in, with their names and member counts; run `serve` (or any command that connects) once for
  them to appear.
- **A chat is found by a name copied with its emoji, by part of its name and whatever the case.** "Семья❤️" copied
  from WhatsApp carries an invisible mark after the heart, and was refused as "no chat by that name or id" while
  "Семья❤" worked. Names now match without that mark, ignoring case, and by part of the name, as `wa` already finds
  a person (cli-core 0.381.0). A name that matches several chats is refused as before; the refusal now reads "N chats
  match that name". What to watch for: a part of a name that used to be refused may now name a chat, when exactly
  one chat matches it.
- **Reactions that other people send are stored** (cli-core 0.381.0). `serve` and `watch` keep each
  person's newest reaction, live and from the history push, and `watch --events` passes each one on as a
  `person_reaction` event. A message then shows its reaction counts and your own reaction, from the phone, in
  `reactions`. A reaction taken back is dropped, and an older history push no longer undoes a newer change. What to
  watch for: a reaction you send with `reactions add` still goes to WhatsApp only, not to the store. Engine wire
  change: a `reaction` event and a history push's `reactions`. Engine protocol 43.
- **`stats chats retention` and `chats stats show` read `--since-time`/`--until-time` in their `--timezone`**, and a
  date alone in retention's `--until-time` covers that whole local day (cli-core 0.380.0). `stats charts`, `contacts
  timeline` and the MCP `stats` tool name the zone in `meta.timezone` and give the UTC window in `meta.window`.
- **A chat you read on the phone stops counting as unread.** While `serve` or `watch` runs, reading a chat on the
  phone sets its unread count in the local store to 0, so `inbox` no longer shows it. Before, the count stayed until
  the next history push. What to watch for: new messages do not raise a stored count, here or in any other chat, so
  until the next history push `inbox` finds them only with `--new`. Archiving, muting, pinning, marking a chat unread,
  deleting or clearing a chat on the phone are not saved yet, so `inbox` still lists an archived or muted chat.
  `watch --events` prints none of these changes, as in `tg`.
- **The ban error says its end time is in UTC.** "the ban ends 2026-10-21T14:03:00.000Z" now ends in "UTC", so it is
  not read as local time. `standing.until` is unchanged.

### Changed — may break callers

- **A typed date or time is read in your zone, and a date alone covers your whole local day** (cli-core 0.379.0).
  `--since-time 2026-10-01` used to start at UTC midnight; it now starts at local midnight, and `--until-time` with a
  date alone ends at the end of that local day. A time without an offset, such as `chats mute --until
  2026-10-09T09:00`, is read in the command's `--timezone` where it has one, else in the computer's zone. A value
  with `Z` or an offset means what it says, as before. What to watch for: a script that passed a date alone and
  expected the UTC day now gets the local one; pass `2026-10-01T00:00:00Z` to keep the old window. Stored and printed times stay
  UTC.

## 0.2.0 — 21.10.2026

### Changed — may break callers

- **`--qr-file` is gone: without a terminal, `session start` and `setup` print the QR code as text** for an agent to
  paste into the chat, instead of a PNG the person opens in an image viewer. The text is plain half blocks, no
  colours, about 73 columns wide. Each code is followed by a note telling an agent to paste it, and with `--json` it is
  also one stderr line, `{"event":"qr","qr":{"text","expires_at","scan"}}`. A QR link no longer needs a terminal; a
  pairing-code link (`phone`) still does, and without one says that it asks questions. A script that passed
  `--qr-file` now fails with an unknown option. In a terminal the code is drawn as before, as in tg and max.
- **A one-to-one chat typed by its phone number is addressed by its LID**, the id WhatsApp files that chat under,
  when WhatsApp has already given it. WhatsApp answers a send by the number with the LID, so a later
  `messages delete`, `messages star`, `reactions add` or `polls vote` by the number could miss the message: the
  deleted text stayed searchable, the star was lost, and the vote made a second chat. Every command that names a chat now looks the
  number up in the LIDs this device knows; nothing is asked of WhatsApp and nothing is recorded. A number with no
  known LID, a group, a LID or a channel is used as typed. An `--offline` command reads the store by the id as typed,
  and finds a chat that moved from that number to its LID once the store recorded the move (see Added).
  Engine wire change: a `canonicalChat` request. Engine protocol 38. Two things the owner may notice:
  - A recipient list entry added by the phone number stops matching once that number has a LID, and a send to it
    is refused with exit 7. The refusal names the id to allow: run `recipients add` with it, or with the number
    again, which now saves the LID. An entry added by the number moves to the LID by itself at the next `serve` or
    `watch` start, when this device already knows the number's LID, whether or not the store holds a chat under it
    (cli-core 0.356.0). The number is not asked of WhatsApp and is not recorded. Engine wire change: `recipients` on
    the `storedChats` request. Engine protocol 40.
  - A chat the store already holds under the phone number, such as one wa 0.1.0 saved, moves to its LID on the spot
    (cli-core 0.356.0): the first command that names it by the number, a send, `delete`, `star` or reaction
    included, moves the stored chat, its messages and its recipient-list entry to the LID, then acts on the LID
    chat. An `--offline` command moves nothing; it finds such a chat by the number once the store recorded the move.
- **`wa --help` and a bare `wa` show a short first screen** instead of every command and option: what `wa` is for,
  the usage line, the other WireCat tools it works with, and where to start. `wa --help-all` prints the old help and `wa help options` the
  options of every command. Each command's own `--help` now ends with what it returns, the commands that usually
  come next, and an example. A bare `wa commands` prints a text list by section, also when piped; a script that read
  its JSON must pass `--json` (cli-core 0.344.0).
- **`chats mark-read` takes a mark-unread off, and needs WhatsApp's settings keys for it.** It sent a read receipt
  only, which leaves a chat marked unread on the phone, and in your own chat it sent nothing at all. It now first
  marks the chat read on your devices, up to `--until-id` or the newest message the store holds, then sends the
  receipt as before. The same goes for `--mark-read` on `messages list`, `inbox` and `review`, one more write per
  chat. Right after linking, before WhatsApp has sent the settings keys, these now fail with
  `settings.keys-missing` (safe to retry) and send no receipt, where they used to send it; keep `serve` running a few
  minutes and run them again. Engine protocol 34.
- **The MCP server's `wa_read` and `wa_write` take each command's own arguments, in snake_case.** `search messages`
  takes `query` (not `text`) and no `ast`; `polls create` takes `question`; `wa_tools_search` shows each command's
  fields. The agent is offered every command the profile's permissions allow, including some it was not offered
  before; marking read, `--as-owner` and `--allow-any-file` stay off MCP. An agent's runs are named `mcp <command>`
  in run history and the send journal. `conversations rebuild` replaces the agent-only `conversations_refresh`.
- **A global `npm install` no longer writes the agent skill into `~/.claude/skills` and `~/.agents/skills` on its
  own.** npm hides what an install script prints, so the files appeared without a word. `wa personal setup` still
  offers the skill, and `wa skill install` installs it; set `WA_INSTALL_AGENT` (`all`, `claude`, `codex`, `cursor` or
  `gemini`) to have the install do it as before. The Windows installer is unchanged: it says what it installs.
- **`session start phone` and `setup --method phone` refuse a number without `+` and the country code** (exit 2,
  `input.invalid`). WhatsApp reads the first digits of the number as the country code, so a number typed the way it
  is dialled at home asked for a pairing code on someone else's account. Nothing reaches WhatsApp until the number
  starts with `+`.
- **`messages delete` without `--for-everyone` deletes the message for you only, where it used to be refused** (exit
  2). `wa` asks WhatsApp to take the messages from this account's devices, to leave them with the
  others in the chat, and to keep the photos and files the phone saved from them. Each message must be in the local
  store, since WhatsApp names it by its sender and the time it was sent; one the store lacks is exit 6 and nothing is
  deleted. A device without WhatsApp's settings keys yet answers `settings.keys-missing`, as `chats mute` does. An
  agent's `messages delete` over MCP, which was refused too, now does the same, for the owner only; deleting for
  everyone stays the owner's `--for-everyone`. A deletion asks first by default, and over MCP that level lets the
  agent's call through, so at the default an agent can now delete the owner's copy. To keep agents from it, set
  `permissions.messages.delete` to `readonly` or `deny`: the MCP server then does not offer the command, and an
  agent's call is refused with `permission_error` (`access.denied`), as the owner's own `messages delete` at those
  levels is, with exit 5. A delete
  of several messages that fails partway, with or without `--for-everyone`, now names the ones already deleted and
  is not marked safe to retry: delete only the rest. A message you delete for yourself on the phone leaves the
  local store the same way while `serve` or `watch` runs. Checked live on the phone for your own message in your
  own chat; a message in a group or in a one-to-one chat with someone else, and a delete made on the phone, are not
  checked yet.
- **`messages download` asks your phone for a file WhatsApp no longer keeps**, as WhatsApp's apps do, instead of
  answering `not_found` (exit 6) at once. It waits up to 20 seconds for the phone to upload it again and fetches the
  new copy. A phone that does not answer ends the download with `timeout` (exit 9); exit 6 now means the phone no
  longer has the file either. A script that read exit 6 as "expired" must also expect exit 9, and give a slow phone a
  longer `--timeout`. A new copy that then fails to download is `provider_error` (exit 11, `media.retry-failed`),
  whatever the first failure's code was; when the phone answered an error but still gave a path, it is the phone's
  answer instead (see Fixed). The store keeps the new copy's address, so a later download or forward
  uses it and does not ask the phone again (see Fixed).
  **Known limitation: a file WhatsApp no longer keeps does not download yet.** On the phones tried, the phone answers
  that it uploaded the file again, but it encrypts the new copy with a new key that it does not send to linked
  devices, so `wa` cannot read it. The download then ends with `media.retry-failed` ("the phone uploaded this file
  again, but the new copy did not download") and saves nothing, rather than a broken file. A file WhatsApp still
  keeps downloads as before. For an old file, open it on the phone, or ask the sender to send it again.
- **`messages forward` sends a stored place or contact card, where it used to refuse it.** The store now keeps a
  place's coordinates, name and address, and a contact card itself, next to a file's keys, where no answer shows
  them. A place or card stored before this, a live location and several cards in one message are still refused.
- **A person's chat moves to their LID when WhatsApp gives them one.** WhatsApp names a one-to-one chat by the
  person's phone number until it gives them a LID, its private id for a person. `serve` and `watch` now move the
  stored chat and its messages to the LID, so `messages list` and `search` show one chat, and no chat is left under
  the phone-number id (`…@s.whatsapp.net`). A script that saved that id must take the new one from `chats list`. The
  move is repeated at each start for 30 days, so one that came while only a one-shot command ran still lands. A
  send typed to the old id stores a chat under it again, which a later repeat of the move merges. The merged chat
  keeps the stricter privacy of its two forms: hidden from search if either was, personal if they disagree, and a
  scope pinned on either stays pinned (cli-core 0.353.0). A chat stored under a phone number by wa 0.1.0 moves too:
  `serve` and `watch` hand the stored chat ids to the engine as they start, and one whose LID WhatsApp already gave
  moves at once (cli-core 0.350.0, `storedChats`). If that fails, `wa` says so once on stderr (`stored_chats_failed`
  in the run record) and goes on. Engine wire change: a `storedChats` request. Engine protocol 37.
- **`serve` asks WhatsApp for the LID of a chat still in phone form**, so that chat moves too. It asks a minute after
  history stops coming or `serve` or `watch` starts, for chats the account already has only: five people per
  request, one request every 10 seconds, at most 20 people per run, and each person at most once a week. The owner's
  own `lookup` keeps its own pace. If WhatsApp asks to slow down, the lookups stop for a week and the next write is
  refused with `account.rate-limited`, which holds the profile's writes for 15 minutes, also when `serve` restarts
  meanwhile. Not yet run against WhatsApp.
- **A command cut off by a dropped or ended connection no longer answers `network_error`** (exit 10), which invited
  a retry and a double send. A send, edit, reaction, group change or other write whose request left before the
  network dropped, and could not be sent again, now answers `outcome_unknown`: exit 14, `retry.safe: false`, also
  when WhatsApp handed the login to another connection meanwhile, since the write may have gone through. Check the
  chat before you send again. Otherwise, a command relayed through `serve` while another process took the login over
  now answers `device.replaced`, and after a ban or a logout `account.banned` or `device.logged-out`. A script that
  retried on `network_error` must not retry these.
- **`chats rules set` refuses a `newAccount` rule** with `validation_error` (exit 2) and saves nothing: WhatsApp does
  not say when an account was made, so the rule was saved and could never match. A script that sets one must drop it.
- **A send that waits on another `wa` process exits 9, not 1** (cli-core 0.338.0): when another process on the
  profile is sending or clearing the pace for longer than the 5 s wait, a send or `flood clear` answers `timeout`,
  since nothing was sent and a retry is safe. A change to the recipient list held elsewhere for 5 s is
  refused with exit 9 and the list stays as it was; two changes at once no longer undo each other.
- **`wa upgrade --offline` exits 2** instead of asking npm anyway.
- **`WA_READ_ONLY` refuses more, always with exit 5 and "this process is read-only (WA_READ_ONLY)"** (cli-core
  0.328.0 to 0.337.0). An agent that did any of these under the lock must do it in a process without
  it. Newly refused:
  - `session start`, `session end` and `setup`, before they act ("it cannot log in or out"); `session start` and
    `setup` on a profile linked before used to go ahead;
  - the message store: `store reset`, `restore`, `clear`, `migrate`, `repair`, `decrypt` and `copies delete`
    (`--dry-run` still previews);
  - what the owner saved: `searches create|delete|clear`, `contacts alias set|rm`, `contacts notes
    add|edit|remove` and `tags remove`;
  - other local writes: `tags add`, `tags auto`, `mentions confirm|reject`, `contacts link|unlink`, `attachments text
    set`, `chats tracking add|remove`, `conversations links add|clear`, `conversations consents revoke` and `tasks
    reject`; `tasks close` only suggests the close;
  - and their MCP tools.

  `messages delete` under the lock exits 5, not 7 ("asks before it acts"). `wa upgrade --check` now runs under the
  lock; `wa upgrade` without it is still refused.
- **`conversations embed` and `conversations build` count as writes to an outside service, and `search
  conversations` as a read from one** (cli-core 0.334.0, 0.336.0): a failed run is not marked safe to
  retry, and under `WA_READ_ONLY` each refuses before it sends chat text or the query to a remote provider; a local
  model still works. They always run in the calling process, never through `serve`. Their help now says "Changes
  something in WhatsApp", which here means the outside provider.
- **A ban or rate limit holds every write, for as long as it lasts** (cli-core 0.334.0): while WhatsApp has the
  account banned or rate-limited, a reaction, `chats mark-read` and a group title change are refused with exit `5`
  too, not only sends and edits. Reads still work; `inbox` and `review` with `--mark-read` still show what they read
  and warn that nothing was marked read. A temporary ban WhatsApp dates holds writes until its end, the error says
  when, and `standing.until` is that time. A ban with no end has `standing.state` `banned`, not `frozen`, and
  `until: null` in `doctor --json`, `flood clear --json` and `server status --json`, where it held for a year
  before; `wa <profile> flood clear` or a `doctor --online` that connects lifts it.
- **`serve` banned by WhatsApp is not restarted by its unit** (exit 5 joins exit 4 in the unit's no-restart list):
  a restart 30 s later connected again during the ban. `wa <profile> server status` says it stopped and will not
  restart; start it again with `wa <profile> server start` once the ban ends.
- **An older client's `session end` relayed into `serve` is refused** with `permission_error`, exit
  `5`, `sent: false`, naming `server stop`; it was `provider_unavailable`, exit `12`, `device.in-use`. `serve`'s
  connection and the keys stay as they were.
- **Ctrl+C or `--timeout` during the history wait after linking ends the wait, not the command**: `session start`
  keeps what arrived, counts it and exits 0. It exited 130 or 9, though the device was linked. `setup` goes on to
  its account, chat and agent steps, which get a deadline of their own (cli-core 0.334.0); a
  Ctrl+C after the wait ends setup (130). With `--timeout`, the link and the wait share that one deadline, and the
  steps after it get that long again.
- **`chats list` and `chats show` answer from the local store and never connect** (cli-core 0.328.0), so they run
  here while `serve` runs. `recipients add` runs through `serve` instead of being refused with exit 12.
- **A link without a terminal waits 5 minutes by default, not 30 seconds** (cli-core 0.328.0), so an agent's
  `session start` is not cut off before the code is scanned. `--timeout` still decides when given.
- **A command path given as one argument fails** (cli-core 0.328.0): `wa 'chats list'` printed the root help and
  exited 0; it now fails with `validation_error`.
- **`wa mcp` offers only what `wa` has** (cli-core 0.328.0, 0.335.0): `chats link create`, which failed, is gone,
  and a command that refuses `--offline` no longer has an `offline` input; an agent that passes one gets
  `validation_error`. `metadata get` and `metadata refresh`, which failed too, now work (see Added).
- **`chats events` answers from the local store** (cli-core 0.336.0): it no longer refuses with exit `2`, never
  connects, and works with `--offline`. What it lists, and how `stats chats show` counts members from it, is under
  Added.
- **A chat or person named by name is found in the local store first** (cli-core 0.337.0): part of the name is
  enough, and a name several stored chats match is refused with "… matches N chats", as `chats show` refuses it; a
  caller that matched the old "N chats share that name" must match the new text. Only a name the store does not hold
  is asked of WhatsApp's chat list, so a one-shot command now finds a stored group by its name. `watch` titles a
  chat from the store and follows its renames; a chat the store has never held has no title in `watch`.
- **A live edit or deletion of a channel post is no longer passed on**: `watch` and `serve` used to hand it on under
  an id the store does not file the post by. A channel's posts are now read with `messages sync <channel>`.

### Security

- **The engine log (`WA_ENGINE_LOG`) no longer keeps media download links.** When a download failed on the network,
  whatsmeow wrote the whole link into the log: the file's path on WhatsApp's servers, its hash and the signed
  `oh`/`oe` values, which together fetch the file for anyone who has them; a failed delete of history-sync media wrote
  the media `auth` token the same way. Every link now becomes `[url]`, a server path `[path]`, and those values `…`,
  before the line is written.
- **A message sent to a phone number is saved in the chat WhatsApp answered, with that chat's privacy kept**
  (cli-core 0.356.0). `wa` answers a send to a person who has a LID with their LID chat, but the message was saved
  under the number that was typed, in a second chat. Now `messages send`, `polls create` and `messages forward` save
  it in the answered chat. A chat made for it takes the typed chat's search visibility and scope; a chat that exists
  already keeps the stricter of the two, so a chat hidden from search does not come back into search under its other
  id. `wa <profile> sends list` names the answered chat beside the typed one when they differ.
- **A failed background `messages sync` no longer writes a chat title or a name into its job file** (cli-core
  0.355.0). The file keeps the error's code and points at `wa store jobs show <id>`, which prints the path of the
  job's log. The full message stays in that log, which only you can read (mode `0600`).
- **A chat hidden from search no longer turns up in a search that does not name it** (cli-core 0.353.0). The
  messages by and about a person in `contacts context`, the pictures lane of `search messages`, and the meaning half
  of `search conversations` and `conversations related` left it in, and the search answers listed it as not yet
  embedded. A sender-only lookup no longer counts its messages. `wa` has no command that hides a chat from search,
  so only a store edited by hand was affected.
- **`WA_READ_ONLY` refuses a write to WhatsApp before anything connects.** `messages send`, `edit`, `delete`,
  `reactions add` and the other commands that change something on WhatsApp used to connect and find the chat first;
  now they exit 5 at once, and a broken login no longer turns the refusal into a network failure. A permission level
  of `readonly` or `deny` on the command does the same (cli-core 0.343.0).

### Fixed

- **An album wa sends shows on the phone as one album.** It showed as two messages, a photo and a video. Messages
  wa sends now carry a message secret and a reporting token (all but reactions and poll votes), as WhatsApp Web,
  Baileys and mautrix-whatsapp send them, and each file of an album points at the album by the chat id WhatsApp
  delivered it to (the LID when the chat was typed by its phone number). Checked on a phone.
- **Photos and videos wa sends show on the phone.** They never did, as an album or a forward either, while wa's own
  linked devices received them: the message lacked the file's URL. Photos, videos, voice notes, documents and
  stickers now carry it, as WhatsApp's own apps and mautrix-whatsapp send them. Checked on a phone. A message now
  also carries the time its file's key was made, as Baileys sends it, and a document with a caption goes in the
  wrapper WhatsApp's apps use. A file stored before this fix, or one the phone uploaded again, gets a URL built from
  its path when it is forwarded. The URL is kept with the file's keys in the store and is never printed. Engine wire
  change: `url` and `mediaKeyTimestamp` in a file's ref. Engine protocol 41.
- **A chat id works in a query without quotes.** `chat:100000000000002@lid` and `chat:120363000000000001@g.us`
  failed with `query.unsupported-operator`, because the `@` was read as an operator; only the quoted form worked.
  Both forms work now (cli-core 0.375.0, cli-base 0.47.3).
- **`session end` unlinks the device on WhatsApp's side, which it never did before.** Since the first release the
  engine sent the logout without connecting, so every `session end` stopped with "the connection to WhatsApp broke
  before it confirmed the change; it may have gone through — check first", sent nothing and kept the keys. If you
  deleted a profile's keys by hand after that, the device is still linked: remove it on the phone, in WhatsApp →
  Linked devices. `session end` now connects first, then logs out. When WhatsApp refuses the device on connect (logged
  out, or removed on the phone), the keys here are deleted, the command exits 0 and says "WhatsApp had already dropped
  this device". A network failure before the logout is sent keeps the keys; a connection cut after it was sent still
  answers "may have gone through". No engine wire change.
- **A group the owner left is found by its name or any id when a command reads its kept history** (cli-core
  0.368.0): `store export` (also `--output-dir` with named chats), `store status`, `messages context --thread`,
  `messages evidence`, a search's `--chat` and `chat:`, `metadata get`, `chats members`, `chats events`,
  `chats documents`, stats, tags, tasks, conversations, embeddings, pictures and attachments, as `chats show` and
  `messages list` already did. Before, these refused a left group by every name and id. `chats tracking add` and
  `store gaps plan` still refuse it.
- **More of `serve`'s warnings carry a code in its log**, so a script can match the code instead of the sentence: a
  flood wait (`flood_wait`) or a long pace wait (`pace_wait`), both with `counts.seconds`, a held account
  (`account_frozen`, `account_limited`, `account_banned`), a wait that could not be remembered
  (`wait_not_remembered`), a send missing from the send journal (`send_not_journaled`), a recipient list that could
  not be re-keyed or read, and the reply audience and template warnings. The log record holds no sentence, chat id or
  name; the sentence at a terminal is unchanged (cli-core 0.364.0).
- **The first `serve` after an upgrade hands its chat re-keys to the store together**, up to 500 at a time, instead
  of one at a time. On an account with thousands of chats stored by phone number, that start announces a re-key for
  each, and every one was saved as a batch of its own. A re-key that arrives alone waits at most 0.1 s. The store
  saves them in short passes with a pause after each, so another `wa` command run during that start no longer waits
  seconds for it; re-keys left when `serve` stops are one warning, and the next `serve` applies them (cli-core 0.359.0).
- **A group you left, were removed from, or that was deleted is marked left in the store**, so
  `wa <profile> store clear --left` finds it; until now it found nothing. The mark comes from WhatsApp's group
  notice while `serve` or `watch` runs, and from a `wa <profile> chats leave` that succeeds; a `chats join` that gets
  in takes it off (cli-core 0.356.0), and so does WhatsApp's notice that someone added you back (cli-core 0.357.0);
  a group you had archived stays archived. A group left while nothing was connected is not marked. A group marked
  left drops out of `chats list`; `chats show` shows it and says you left it, and its messages stay in the store and
  in search until you clear it.
  Engine wire change: `membershipState` on a pushed chat, `"left"` (protocol 39) and `"member"` (protocol 40).
- **`setup`'s link step is headed "Link this device"** and no longer asks you to scan a QR code before one is
  drawn. The line under the code says where to scan; a narrow terminal shows only the hint to widen it.
- **A terminal too narrow for the QR code no longer asks you to scan it** (cli-core 0.350.0). `session start` and
  `setup` said where to scan in WhatsApp before the code; when the code did not fit, only the hint to widen the
  terminal followed. Now the scan line comes after the drawn code, and a narrow terminal shows only the hint.
- **A one-shot command now saves the history WhatsApp pushes to it.** WhatsApp sends a history push to a linked
  device once. A command such as `messages send` with no `serve` running received it and dropped it. It is now saved
  to the store like the messages queued for it, and the command waits up to 3 seconds at exit for a push still
  downloading (cli-core 0.348.0, `listenHistory`). `session end` ends this quietly; when the phone logs the device out
  mid-command, `wa` says on stderr that history batches arriving were not saved.
- **A group taken out of its WhatsApp community no longer names it in the store.** `wa` saves WhatsApp's notice that
  a group left its community, or that the community was deleted, and clears the group's `parent_chat_id`; its title,
  unread count, member count and last activity stay. Each followed channel's push at connect, and any chat whose
  source does not say, no longer erases a stored unread count and last activity either (cli-core 0.348.0). Engine
  wire change: `unread` and `lastMessageAt` may be absent, and `name` and `participants` too, on that notice. Engine
  protocol 36.
- **A group added to a WhatsApp community names it in the store at once.** `wa` saves WhatsApp's notice that a group
  joined a community and sets the group's `parent_chat_id`, keeping its title, counts and last activity. Before, the
  parent showed only after a live read of that one group.
- **`session start` no longer gives up right after the phone confirms the link.** WhatsApp restarts the connection
  once pairing is done, and wa took the start of that restart for a failure: it said "linked, but could not reconnect
  to WhatsApp in time" and exited 10, the device linked but the history never received, while the phone's linking
  screen hung waiting for it. wa now waits for the new connection, up to a minute, and then receives the history as
  before. Both the QR code and the pairing code went this way. If that new connection fails, wa connects once more
  itself a few seconds later, within the same minute, instead of waiting the minute out. Every other command's wait
  for its connection uses the same loop now, so it no longer spins while the old connection is being closed. When the
  phone has pushed nothing after 20 seconds, `session start` says once that it is still waiting, so the pause does not
  look like a hang.
- **A pushed community no longer loses its mark.** The store replaced a chat's `provider_metadata` whole on every
  push, so a later push that did not say a group was a community took `community: true` off it. A key a push leaves
  out now keeps its stored value, and so does a group's `parent_chat_id` (cli-core 0.346.0). Engine protocol
  35.
- **`inbox` and `review` check `--json=<fields>` against the message summary's fields**, and refuse a name it does
  not have instead of printing empty items. `--brief` and `--full` no longer mention mail (cli-core 0.345.0).
- **`session start` and `setup` link a new profile.** They failed before showing a code with "cannot open the lock
  beside the device store": nothing made the profile's own folder before the engine opened its lock there. The engine
  now makes it, mode 700, before it takes the lock.
- **One pushed event that `wa` cannot handle no longer stops the ones after it.** `serve` and `watch` handle what
  WhatsApp pushes one event at a time, in order. A history push or a live message whose handling failed used to stop
  the queue, so no later history reached the local store until `wa` restarted. Now that event is skipped, a warning
  on stderr names its kind and error code (never its content), the next event goes on, and when `wa` stops listening it
  says how many were skipped if there was more than one. A failure that means the engine or the connection is gone
  still ends the listening, as before.
- **A message that arrives while no `serve` runs is no longer lost.** WhatsApp keeps messages for a linked device
  while it is offline and hands each one over once, to the next connection. When that connection was a one-shot
  command (`messages send`, `doctor --online`, an MCP session), `wa` received the messages and saved none of them. Now
  every connection saves what arrives, and the command waits for those saves before it exits (cli-core 0.343.0). A
  history push that arrives during such a command is saved too (above).
- **A file your phone uploaded again stays downloadable, once its new copy downloaded.** On the phones tried so far
  it does not (see the known limitation under `messages download`). `wa` keeps the new copy's address in the store,
  so a later `messages download` of it no longer asks the phone again, and `messages forward` sends a file that opens
  instead of the expired one. The same holds for `attachments extract --download`, `messages transcribe --local` and the
  picture index (`images embed`).
- **A history push after linking again keeps that address.** The phone pushes each file with the address it had
  before, and the store used to save it over the new one, so the next download asked the phone again. A message the
  store does not hold yet still takes the pushed address.
- **A download your phone could not give back says why, in its `reason`**, not only in its words. A file
  WhatsApp no longer keeps fails, per file in `batch.failures`, with `media.not-on-phone` (the phone has it no more),
  `media.phone-cannot-decrypt` (the phone could not read the request), `media.phone-failed` or
  `media.phone-answer-unreadable` (the phone answered an error), `media.phone-timeout` (no answer in 20 s),
  `media.retry-failed` (the new copy did not download) or `engine.stopped`; branch on those, never on the message.
  A download the phone's new upload served writes one line, `media.reuploaded`, to the engine's log when
  `WA_ENGINE_LOG` is set: the download's answer has no field for it.
- **A new copy that did not download says why.** The failure's message ends with the cause in fixed words: the HTTP
  status WhatsApp answered, a checksum or key that did not match, a file too short, a network error or the time
  running out, and whether the phone gave the expired path back. With `WA_ENGINE_LOG` set, a `media.refetch-failed`
  line adds the first download's cause and the phone's result. A phone that answered an error but still gave a path is tried as before; when that path
  does not download either, the reason is the phone's answer (`media.phone-failed`, `media.not-on-phone` or
  `media.phone-cannot-decrypt`), not `media.retry-failed`, which now means the phone said it uploaded the file.
- **A new copy that no longer matches the message's checksums is checked against the message's key before it is
  refused.** If the phone encrypted the old file again under the same key, `wa` accepts the copy when its MAC
  matches that key, which proves it was encrypted by someone holding the key, and stores the new checksums with the
  new address; a copy whose MAC does not match is still refused with `media.retry-failed` ("the file did not match
  its key"). On the phones tried so far, every new copy was encrypted under a different key and was refused this way
  (see the known limitation under `messages download`).
- **Node 22 no longer prints `ExperimentalWarning: SQLite is an experimental feature`** on every command that opens
  the store. Other warnings still print.
- **`wa mcp --help` and the root help suggest `claude mcp add wa -- wa <profile> mcp`**, where they suggested a
  command without a profile that always failed.
- **The commands page labels `conversations embed`, `conversations build`, `search conversations` and the model
  downloads as sending text to, or reading from, an outside service**, not as changes in WhatsApp.
- **A chat muted for good on the phone is stored as muted**, so `inbox` leaves it out. The history the phone sends
  marks such a mute with an end no clock can read (WhatsApp writes -1 into an unsigned field), and `wa` took that for
  a mute that had already ended. Any end past the year 9999 now reads as muted with no end, as whatsmeow reads it in
  app state. How the phone writes it in history is not yet checked live.
- **A lock another process holds no longer stalls `serve`** (cli-core 0.340.0): the send journal, the request pace
  and `recipients add` used to wait for it by blocking, so every relayed command and the connection's keep-alives
  stopped for up to 5 seconds. They now wait without blocking; the `timeout` (exit 9) is unchanged.
- **`setup` without a terminal no longer waits 5 minutes on a dead connection after the history push** (cli-core
  0.340.0): the steps after it get the usual 30 seconds. At a terminal they stay unbounded.
- **The MCP `messages list` tool no longer offers `topic:`** (cli-core 0.340.0): WhatsApp has no forum topics, and a
  `topic:` term is refused as an unknown field, as on the command line.
- **`chats admins add` has a summary that fits in 80 characters** (cli-core 0.340.0): "make a member an admin, with
  every right"; `--help` still names the seven rights.
- **A late answer from the phone no longer ends the next `messages sync` page early**: each request for older messages
  goes under its own id, and an answer that names an earlier request is saved like any history the phone sends instead
  of being taken for the current page. An empty late answer used to read as the chat's start. This holds if the phone
  names the request by that id, which is not yet checked live; otherwise answers are matched by their chat, as before.
- **A page the phone sends in pieces is filled**: when the phone sends fewer messages than asked, `wa` asks again from
  the oldest one it sent, one second apart, at most three asks and 25 seconds per page; what arrived before a
  timeout is kept.
- **A rate limit or a ban that ends `watch` or `serve`'s feed holds the next command's writes** as a one-shot
  command meeting it would.
- **`images embed` runs inside `serve` when `serve` holds the connection** (cli-core 0.337.0): it
  downloads pictures through WhatsApp, so it is a read from WhatsApp, and its MCP tool has no `offline` input.
- **Model downloads no longer go through a running `serve`** (cli-core 0.336.0): `models text download`, `models
  audio download` and `images models download` fetch from a model host, so they run in the calling process.
- **`wa chats list --json | head` ends quietly** (cli-core 0.328.0): through a running `serve` the client kept
  writing into the closed pipe and printed a stack trace; it now exits 0.
- **The phone-number and agent prompts of `session start` and `setup` go to the run's own stderr**, so a test or an
  embedding program that captures the run sees them.
- **`polls vote` and `polls voters` no longer mention anonymous polls** in their help and their agent tools
  (cli-core 0.328.0): WhatsApp has none.
- **`--json=item.<field>` keeps that field** (cli-base 0.44.0): `--json=item.profile` printed `item: {}`.
- **A query with a `/` that opens a regular expression and never closes it says to quote the value** (cli-base
  0.44.0): `text/plain` now hints `"text/plain"`. The error code and reason are unchanged.

### Added

- **`messages list <old id> --offline` finds the chat that id moved to**, and so does every other command that
  names a chat by the phone-number id it had before WhatsApp gave the person a LID. The store now keeps each chat's
  history: its id, title, membership, scope, search visibility and parent, one row per change. A read by an old id
  follows it within the account, also for a chat the account left when the command reads its kept history (cli-core
  0.368.0). Only a move the store
  recorded is followed: one `serve` or `watch` makes from now on, or one they repeat. The engine repeats the moves of
  the last 30 days at each start, so those are recorded at the first `serve` or `watch` start after the upgrade. An
  older move, and a number that was never a stored chat, still read as typed. The store moves to version 25 the
  first time this version opens it. That cannot be undone, so take a copy first (`wa <profile> store backup <file>`).
  `wa` 0.1.0 and older tg and max builds still open the upgraded store and write to it.
- **`wa <profile> store clear --left` lists the chats it would delete**, by id, title and message count, when it
  refuses without `--allow-dangerous`, and after deleting lists what it deleted; `--dry-run` lists them all and
  deletes nothing (cli-core 0.353.0).
- **`wa <profile> chats events <group>` lists who joined, left, was added, removed, promoted or demoted, and each new
  title**, from the local store, without connecting. `wa` keeps the group service messages the phone pushes with the
  history and, under `wa serve` and `wa watch`, each change as it happens; a change seen both ways is kept once.
  `wa watch --events` prints them as `chat_event` lines, and `stats chats show` counts the joins and leaves in
  `members`, where it used to leave them out. Changes from before the link that the phone did not push are not
  there. Engine protocol 33.
- **`wa <profile> messages send <chat> --sticker-file <file.webp>`** sends a `.webp` as a WhatsApp sticker, alone,
  with no text; agents send `sticker_file` through `wa_write` (`command: "messages send"`). It is a message like any
  other: the profile's permissions, the send journal and `--operation-id` apply, and so does the file guard
  (`--allow-any-file` for a file in `wa`'s own folders). A file that is not a WebP, or is larger than 500 KiB, is
  refused before connecting. A sticker to a channel is refused for now.
- **`wa <profile> chats update <group> --remove-photo`** takes a group's photo away; agents send `remove_photo`
  through `wa_write` (`command: "chats update"`). The members see it. It goes through the profile's permissions
  under `chats.update`, as `--photo` does, and is refused beside `--photo` before connecting. The photo goes first: if a
  title, description or setting given with it then fails, the error says the photo was removed.
- **`chats update --photo` and `account update --photo` say they take a `.jpg` or `.jpeg` file**, and refuse a file
  named otherwise, as they already refused one whose first bytes are not a JPEG's, before connecting. The engine still
  checks the photo is a square of 190 to 720 pixels a side.
- **`wa <profile> conversations rebuild`** builds, then embeds on this machine, the chats that changed and the group
  chats never built, or only `--chat`, bounded by `--max-chats` and `--max-chunks`. It sends nothing anywhere.
- **`setup` and `session start` warn about bans before they show the QR code or the pairing code.** The warning
  says that `wa` is an unofficial client, that WhatsApp may ban an account for using one or for bulk or unsolicited
  messages, what `wa` does to keep the risk low, and what not to do. It goes to stderr once per link, in every
  output mode and with `--quiet` too, since it belongs to the code the person is about to scan; stdout and the JSON
  answer are unchanged. In machine mode, a link that fails after this point now has the warning on stderr before the
  error JSON, so read the error from the last line. A device that is linked already, and every later command, prints
  nothing new. The README, the installation and linking pages and the agent skill carry the same warning. The MCP
  page has its own: by default an agent may send up to 30 messages an hour without asking, and how to lower that.
- **`wa <profile> chats mute` and `chats unmute`**: stop a chat's notifications for good or `--until` a time (`2h`,
  `7d`, `2026-09-25T09:00`), and hear it again; agents run both through `wa_write`. It is the account's own
  setting, which WhatsApp syncs to the other devices; nobody in the chat is told (not yet checked live on the phone).
  It is a write and goes through the profile's permissions, under `chats.mute` and `chats.unmute`; a setting for
  `chats.mute` alone still covers both. A device linked minutes ago may not have WhatsApp's settings keys yet: the
  command then answers exit 12 with reason `settings.keys-missing` and says to keep `serve` running a few minutes. A
  channel is muted on the phone.
- **`wa <profile> chats archive` and `unarchive`, `chats pin` and `unpin`, and `chats mark-unread`**: move a chat
  into WhatsApp's archive and back, keep it at the top of the chat list, or mark it unread, on the account's
  devices; nobody in the chat is told. Agents run them too, through `wa_write` (`command: "chats archive"` and the
  rest). `chats pin` pins the chat, not a message (`messages pin` does that). Archiving a chat also
  unpins it. Archive, unarchive and mark-unread name the chat's newest stored message, as `chats delete` does, and
  refuse a chat the store holds nothing of (exit 6); pin needs no message. WhatsApp's apps keep three pinned chats;
  `wa` does not count them. A mark-unread sends no receipt; `chats mark-read` takes the mark off (see Changed).
  Channels are refused. Each answers `settings.keys-missing` as `chats mute` does, and has its own
  permission key (`chats.archive`, `chats.unarchive`, `chats.pin`, `chats.unpin`, `chats.mark-unread`), allowed by
  default. Not yet checked live on the phone.
- **`wa <profile> chats delete` and `chats clear`**: delete a chat, or every message in it, from this account's
  devices; the others in it keep theirs. WhatsApp deletes up to a message it is told of, so `wa` names the chat's
  newest message in the local store, the owner's own or not, and refuses a chat the store holds nothing of (exit 6)
  rather than guess. A message that arrived after the store last heard should stay. `chats clear` deletes starred
  messages too; neither asks WhatsApp to delete the photos and files the phone saved from the chat. Both ask first
  at the default permission level (`chats.delete`, `chats.clear`; `--allow-dangerous` skips the question), are not
  offered over MCP, and answer `settings.keys-missing` as `chats mute` does. The local store keeps the chat's
  messages. Not yet checked live on the phone.
- **`wa <profile> messages star` and `messages unstar`**: star one message so it is easy to find again, or take the
  star off. It is the account's own mark, which WhatsApp syncs to the other devices; nobody in the chat is told. The
  message must be in the local store, since WhatsApp names it by its sender; one the store lacks is exit 6 and
  nothing is sent. A channel's post is starred on the phone. It goes through the profile's permissions
  (`messages.star`, `messages.unstar`), an agent can do it over MCP, and it answers `settings.keys-missing` as `chats
  mute` does. The local store keeps a star set with `wa`, so `messages list <chat> starred:true` and `search
  messages is:starred` find it. While `serve` or `watch` runs, a star set or taken off on the phone reaches the
  store too, and `watch --events --jsonl` prints it as `{ "event": "star", "chatId", "chatTitle", "messageId",
  "starred" }`; the messages the phone pushes after linking keep their stars. The store moves to version 24
  for this the first time this version opens it; `wa` 0.1.0 still opens it. Not yet checked live on the phone.
- **`wa <profile> messages pin` and `messages unpin`**: a message in the local store is pinned for the whole chat; a
  message the store lacks is `not_found`. WhatsApp tells the chat's members about every pin, so each one notifies and
  counts toward the hourly limit; `messages pin` takes no `--notify`, and an agent's `wa_write` call no `notify`.
  `--expire-time 24h`, `7d` or `30d` (MCP `expire_time`) says how long it lasts; without it the pin lasts 7 days, as
  the help says; any other length is `validation_error`, over MCP before it connects.
- **`wa <profile> account privacy show` and `account privacy set`**: who sees last seen (`--last-seen`), the
  profile photo (`--profile-photo`) and the about text (`--about-text`), whether online and last seen are hidden
  (`--hide-online`), whether read receipts go (`--read-receipts`; off also hides others' receipts from the owner, as
  on the phone), who may add the account to groups (`--chat-invites`) and whose calls ring (`--calls`). `show` asks
  WhatsApp each time, and reports a setting kept on the phone as "my contacts except…" as `contacts_except`, which
  `set` refuses; for groups that value is left out. `set` changes only the settings named and answers them all; it
  is a write under `permissions.account.privacy.set`. WhatsApp has no setting for who finds the account by its
  number or who sees the number, so `--find-by-phone` and `--phone-number` are not offered. Refused before anything
  is sent: `--chat-invites nobody` (WhatsApp is reported to refuse it), `--calls nobody`, and `--hide-online` with
  `--last-seen`, which both set last seen. `--calls contacts` sends the value meant as the phone's "silence unknown
  callers" (not yet checked on a real account). `--hide-online off` shows last seen to contacts. `set` sends one
  request per setting: if WhatsApp fails one, those sent before it stay changed, and the error says so; a change cut
  by a dropped connection answers `outcome_unknown` (exit 14), since it may have gone through.
- **`wa <profile> account update` sets the owner's WhatsApp name, about line and profile photo**: `--first-name` sets
  the name people see, with `--last-name` joined to it after a space (WhatsApp keeps one name, so a last name alone is
  refused), and `--description` the "about" line. The name is a setting WhatsApp syncs to the other devices; others
  probably see it only once the phone next comes online, since a device tells WhatsApp its name when it says it is
  online and `wa` never does (not checked live). `--photo` sets the profile photo (not checked live): `wa` takes
  a square JPEG of 190 to 720 pixels a side, as for a group's photo, checked before anything changes. The answer is
  the account with the new name. A device without WhatsApp's settings keys yet answers `settings.keys-missing`, as
  `chats mute` does; the name goes first, then the about, then the photo, and a step WhatsApp refuses after another
  changed says which did. The permission key is `account.update`.
- **`wa <profile> chats update <group> --photo <file>` sets the group's photo.** WhatsApp takes only a square JPEG
  of 190 to 720 pixels a side, and `wa` does not convert one: anything else is refused with `validation_error`
  before WhatsApp is asked, a PNG or WebP by its bytes whatever its name. The photo is set before the title,
  description or settings given with it, so a refused photo leaves the group unchanged, and a `--title` over 25
  characters is refused before the photo is set. If the rest of the change then fails, the error begins "the photo
  was set", keeping its code. It runs under the same permission and hourly limit as the rest of `chats update`.
  `--remove-photo` takes it away (above).
- **A group says which WhatsApp community it is in.** A group linked to a community answers with `parent_chat_id`,
  the community's id; the community itself is a group with `provider_metadata.community: true`. They come with the
  group as WhatsApp gives it: the answers of `chats update`, `chats create` and `chats join`. `wa` also reads them
  from the history the phone pushes, so the local store keeps them and `chats list` and `chats show` show them, and
  follows WhatsApp's notices that a group joined or left a community (see Fixed). Listing a community's groups, and
  linking or unlinking one, are not built.
- **A photo and a video in one send go as an album** (`messages send --photo … --file clip.mp4`): one message that
  announces the album, then each file tied to it. The text is the photo's caption and the answer is the photo's
  message, under the send id. A repeat with the same `--operation-id` after an unknown outcome sends the same message
  ids, which WhatsApp takes as the same messages, as it does for a single send. A document beside a photo is still
  refused. Checked on a phone: it shows as one album.
- **A sent photo carries its preview**: the chat shows a small blurred picture before the download. Not yet for a
  video or a WEBP photo.
- **`wa <profile> metadata get` and `metadata refresh`** read a group's title and description into the store for
  `tags auto`; the group is not changed, and agents get both. A channel in the list answers with an error of its
  own.
- **`tasks agenda` lists what others owe you** (cli-core 0.328.0): `assigned` in JSON and an "assigned — others owe
  you" section hold the open tasks someone else does, oldest first, each with its `assignees`.
- **`wa commands --json` has two new keys** (cli-base 0.44.0): `runnable: true` on a group that runs on its own, and
  `offline: false` on a command that cannot answer offline. A reader that rejects unknown keys must accept them.
- **`wa` follows and reads WhatsApp channels**, the one-way chats whose ids end in `@newsletter`: `chats join
  https://whatsapp.com/channel/<code>` follows one and `chats leave <channel>` unfollows it, both through the
  profile's permissions, and the channel's admins see that you followed. The channels you follow reach `chats list`
  as `kind: "channel"` when `serve` or `watch` connects. `messages sync <channel>` reads its posts into the local
  store from WhatsApp's servers, not from your phone: newest first, 50 at a time. Each post keeps its message id, and
  WhatsApp's number for it is in `provider_metadata.serverId`. Every post's sender is the channel, so a post you
  made shows `outgoing: false`. See [channels](docs/usage.md#channels).
- **`wa` posts to a WhatsApp channel you run**: `messages send <channel> <text>` asks WhatsApp for your role in the
  channel first and refuses anyone but its owner and admins with `permission_error` (exit 5) before anything is sent.
  The channel's followers see the post at once. Not a reply; a poll, a vote, a forward, an edit or a deletion in a
  channel is refused before anything is sent. A refused post still passes the profile's send permissions first, so
  under `ask` it asks before it is refused. Not yet checked live.
- **`wa` posts a photo, a video, a voice note or a file to a WhatsApp channel you run**: `messages send <channel>
  --photo/--file/--voice <path>`, the text as the caption. The role is asked first, as for a text post, so a channel
  you only follow is refused (exit 5) before anything is uploaded. A channel's files are not encrypted: `wa` uploads
  them as WhatsApp's apps do for channels, and the post carries no file key. One file per post; an album to a channel
  is refused (exit 2). A forward of a channel's file into a chat is refused too (exit 2,
  `media.channel-file-forward`), since it would arrive as a file that does not open. Not yet checked live: that needs
  a channel you own or administer.

## 0.1.0 — 17.10.2026

### Changed — may break callers

- **The engine dying during a write answers `outcome_unknown`** (WC-LIFE-9): exit 14, `retry.safe: false`, the
  `operation_id` kept, reason `engine.stopped-mid-write`. It answered `provider_unavailable` (exit 12), which
  invited a retry and a double send. A read cut the same way still answers `provider_unavailable`.
- **Device and account states carry a `reason`** (WC-OUT-15), so an agent branches on it instead of the message:
  `device.in-use` (another `wa` process holds the login: stop it, or run the command through `serve`),
  `engine.stopped`, `client.outdated` (update `wa`) and `device.replaced`, all `provider_unavailable`;
  `device.logged-out` (`authentication_error`); `account.banned` (`permission_error`); `account.rate-limited`
  (`rate_limited`). After WhatsApp ends the connection for one of these, later requests in the same process answer
  with it instead of connecting again. Engine protocol 10.
- **WhatsApp's rate limit and a ban hold the profile's sends** (WC-PERM-18). After WhatsApp asks the account to slow
  down, sends, edits and the other writes counted toward the send limit are refused for 15 minutes and reads go on;
  after a ban, until `wa <profile> doctor --online` connects again. Reactions and read receipts are not held.
  `doctor --online` reports a ban as `standing.state: "frozen"` (it said `banned`, which held nothing).
  `wa <profile> flood clear` lifts either hold. Both lengths are a default the owner may change.
- **`commands --json` marks more commands `mcp: false`** (cli-core 0.326.0, WC-MCP-2): `store`, `server`, `config`,
  `mcp`, `models`, `images models`, `skill`, `runs`, `doctor report`, `upgrade`, `complete`, `commands schema`,
  `account sessions end`, and the commands that change a later run's authority (`recipients`, `chats rules`). The
  MCP tool list `wa mcp` serves is unchanged.
- **In a group tagged `watch-tasks`, any member's direct reply closes a question** (cli-core 0.325.0), with the
  resolution "answered in the group". Before, only your answer closed it; a later message that does not reply to the
  question still closes nothing.
- **A device linked before answers without counts** (WC-OUT-13). `session start --json` leaves out `received`, and
  `setup --json` leaves out `history`, when the profile was already linked: nothing was pushed, so nothing was
  counted. They used to say 0, which read as "the phone pushed nothing".
- **Refusals that need a terminal say so in `reason`** (WC-OUT-15). `session start` and `setup` without a terminal,
  and `session start phone` without one, answer `reason: "input.required"`; `--qr-file` with the phone method names
  `param: "--qr-file"`.
- **No automatic replies** (cli-core 0.324.0). `wa` no longer has `replies`, and `serve` never answers by reply
  rules, even with `permissions.replies.send` at `allow`: WhatsApp bans accounts that answer like a bot, and `wa`
  sends nothing the owner did not ask for. A rules file left in the config folder is ignored.
- **Options WhatsApp has no counterpart for are no longer offered** (cli-core 0.324.0): `--silent` and `--send-as` on
  `messages send`, `messages forward` and `polls create`, `--at-time` on `messages send`, `--anonymous` on
  `polls create`, and the commands `chats send-as` and `messages scheduled`. They were refused before; now they are
  unknown, still with exit 2, and the MCP tools no longer take `silent`, `send_as`, `at_time` or `anonymous`.
- **Commands WhatsApp lacks refuse before connecting** (cli-core 0.324.0): `account update`, `account sessions list`
  and `end`, `chats events`, `chats inspect`, `chats folders *`, `contacts add`, `remove`, `rename` and `import`,
  `messages pin` and `unpin` refuse with exit 2 before connecting to WhatsApp.
- **`watch --events` no longer prints the votes of the phone's history push** (cli-core 0.322.0). They were
  printed as new votes; they are old ones, and the store now saves them with the push, together with their poll and
  dated when each person voted, so an older one never replaces a newer live vote. A script that read history votes
  from `watch` reads `polls voters` instead. Engine protocol 9.
- **An agent never deletes for everyone** (cli-core 0.321.0). Every WhatsApp delete `wa` makes is for everyone, so
  `messages delete` through MCP is refused with `permission_error`, before `wa` connects, whatever the profile's
  level; the owner still has `wa <profile> messages delete --for-everyone`.
- **`mcp --permission <key=level>` only narrows** (cli-core 0.321.0). An override that would give the server more
  than the profile — `readonly` to `allow`, a `deny` to anything — stops it at startup with `validation_error` naming
  the key. To let an agent do more, set the level in the profile. The browser setup no longer starts the server with
  `--permission messages.send=allow`.
- **Tasks open only where something is asked of you** (cli-core 0.318.0). In a one-to-one chat every question you did
  not answer opens one, as before; in a group only a question in reply to your message and a mention of you; in a
  channel or the chat with yourself nothing.
- **`tasks apply` is now `tasks scan`** (cli-core 0.320.0); MCP `tasks_scan`, permission key `tasks.scan`.
- **No setting picks a profile any more** (cli-core 0.319.0). A command names its profile with the first word or
  `WA_PROFILE`. A config file that still has `default_profile` stops a command that names no profile, with the profile
  to type and `wa config unset default_profile`; `wa config set default_profile` is refused. A profile called `default`
  is an ordinary name: `wa default mcp config` names its server `wa-default`, not `wa`.
- **`polls close` and `polls create --revote` are gone** (cli-core 0.317.0): a WhatsApp poll never closes and every
  vote can change. A script that closed a poll or asked for revoting drops that call.
- **`chats admins add` takes no `--can`**: a WhatsApp admin has every right, so it gives them all. A script that
  passed `--can` drops it.

### Security

- **`WA_ENGINE_LOG` no longer writes phone numbers** (WC-SECR-1): every user id (phone, device and hidden-id forms)
  and any other long run of digits is masked before a line reaches the file.
- **A release from GitHub Actions publishes the engine packages validation built and tested** (WC-REL-12): it checks
  each against the SHA-256 that validation recorded, and builds nothing again. This first release was published from
  the maintainer's machine, which builds them itself.
- **`WA_READ_ONLY` also stops linking and unlinking the device**: `session start` and `setup` refuse to link a new
  device, and `session end` refuses to log out, with `permission_error`.
- **An interrupted or timed-out login closes the engine and removes its QR image**, instead of leaving both behind.
- **The account name shown after linking is printed as plain text**, never as terminal control codes.
- **Media keys stay inside the client**: internal attachment references stay out of live-event, JSON and MCP output
  (cli-core 0.315.0).
- **Invite links must name WhatsApp's exact invite host**; unrelated URL prefixes are refused before connecting.
- **WhatsApp state is safe from the other messengers' uploads** (cli-core 0.314.0), and a running server's read-only
  lock holds when a command is relayed to it.
- **The Go engine builds with Go 1.26.9 and `golang.org/x/net` 0.60.0**, clearing the affected runtime and
  networking advisory paths while retaining the current Go release branch.

### Fixed

- **`session end` no longer runs through a running `serve`**: it logged out `serve`'s own connection and then
  deleted the device keys under it. It now refuses with `provider_unavailable`, reason `device.in-use` (exit 12),
  and says to stop `serve` first (`wa <profile> server stop`, or Ctrl+C).
- **The command reference no longer says `defaultProfile` in the config file picks a profile** (WC-ACCT-1): no
  setting does; the first word or `WA_PROFILE` names it.
- **Refusals name the whole command to run next**: `wa <profile> chats list`, `wa <profile> serve` and
  `wa <profile> session start`, where they said only `chats list`, `serve` or `session start`.
- **No `messages sync` advice `wa` cannot follow** (cli-core 0.322.0): where a command points at the store's gaps it
  names `messages sync <chat>` for one chat, never `--all`.
- **`wa upgrade`'s "held back" hint names the package and keeps pnpm's release-age exemption** (cli-core 0.320.0).
- **An agent's `chats members list` and `chats send-as` follow their own permission keys**, `chats.members.list` and
  `chats.send-as`, so a deny on those keys reaches the MCP agent too (cli-core 0.321.0).
- **A reply names the quoted message's sender and carries its text** when the local store holds that message, so
  phones show the quote instead of "unavailable"; a reply to one the store lacks still goes, with the message's id
  alone.
- **An edit keeps the message's own time**: one that `serve` or `watch` hears keeps the message's time, reply and
  reactions in the local store; before, it took the edit's time as the message's.
- **Tests on Windows check file access rules** instead of Unix mode bits. Group administration tests verify
  stranger refusals and unsupported changes before writes.
- **The search and query language pages said the file fields find nothing**; `has:file`, `filename:`, `mime:` and
  `content:` work on every message stored since `wa` handled files. The README and the docs start page no longer list
  files and group administration as coming next.
- **Release and monthly source checks include the Go engine**, using its module toolchain. Local tests resolve the
  shared TypeScript config directly so they run in isolated worktrees.

### Added

- **`wa <profile> flood clear`** (cli-core's, as in tg and max): forgets the waits WhatsApp asked for and lifts the
  hold on writes. The refusal during a hold already named it; `wa` did not have it.
- **`session`, `session start`, `session end` and `setup` carry `mcp: false`** in `commands --json` (WC-CMD-21):
  linking waits for a person and unlinking removes the owner's device, so neither will be offered to an agent once
  MCP tools are built from commands. `setup` and `upgrade` list examples there too (WC-CMD-24).
- **The engine packages are GPL-3.0-only**: `@wirecat/whatsapp-engine-*` and the `engine/` folder they are built
  from, because the engine links `go.mau.fi/libsignal` (GNU General Public License 3.0). Each package carries the
  GPL text as `LICENSE` and a README that points at the commit it was built from. `@wirecat/whatsapp-cli`
  stays Apache-2.0: it runs the engine as a separate program over stdin and stdout, and its package never carries
  the engine.
- **Each engine package carries `THIRD_PARTY_NOTICES`**: the licence of every Go module the engine links and of Go
  itself, with where each module's source is. whatsmeow and `go.mau.fi/util` are under the Mozilla Public License
  2.0 and `go.mau.fi/libsignal` under the GNU General Public License 3.0, all unmodified.
- **Tasks have assignees** (cli-core 0.320.0): `tasks add` and `tasks plan` take `--assignee sender` (whoever sent
  the message) or `--assignee person:<id>`; `none` clears it. `tasks list "assignee:any state:open"` is what others
  owe you.
- **`wa <profile> tags add --chat <group> watch-tasks`** records every question in that group as a task, whoever it
  is for.
- **Poll votes are counted**: `serve` and `watch` keep each person's newest vote, from the phone's history push and
  as votes arrive (`watch --events` prints them), so `polls show` counts the answers and says which you chose, and
  the new `polls voters` lists who voted for what. A poll made with `polls create` is kept in the local store, so it
  can be shown and voted on. Engine protocol 8; cli-core 0.317.0.
- **Commands while `serve` runs**: a send, an edit, a reaction, `watch`, `wa <profile> mcp` and every other command
  that connects run inside a running `serve`, on its one connection, instead of being refused. Permissions and the
  send guard still apply; a write at `ask` needs `--yes`. On Windows they do not go through `serve`.
- **The foundation**: the shared cli-core commands over a WhatsApp adapter that reads from the local store, an
  engine contract, and the same linters, checks and CI as tg-cli and max-cli.
- **Older history from the phone**: `wa <profile> messages sync <chat>` asks the phone for the 50 messages of a chat
  before the oldest one the local store holds, page after page, and waits up to 30 seconds for each answer (engine
  protocol 5; cli-core 0.316.0). `--all` is refused: WhatsApp has no chat list to walk.
- **More group settings**: `chats update --only-admins-send`, `--only-admins-edit-info` and `--disappear-time`
  (24h, 7d or 90d, the times WhatsApp offers; `off` keeps messages). A group's answer shows them in `settings`
  instead of `provider_metadata`. Engine protocol 7.
- **The WhatsApp engine**: `wa` connects through a Go program built on whatsmeow, started for each command that
  connects and stopped when it ends. One command at a time may connect a profile; a second is told which one holds it.
- **Installs with its engine**: `npm install --global @wirecat/whatsapp-cli` also installs the engine for your system,
  a small package of its own, for Linux, macOS and Windows on x64 and arm64. `WA_ENGINE` still runs another one. A
  global install also installs the agent skill and, on Windows, puts `wa` on the user's PATH, as tg does.
- **`wa <profile> session start [qr|phone]`** links the profile by QR code or pairing code and keeps the history the
  phone sends right after linking. **`session end`** unlinks the device and deletes its keys.
- **Changing messages**: `messages edit` (your own, within WhatsApp's 20 minutes), `messages delete --for-everyone`
  (your own, or another's in a group you administer), `reactions add` and `reactions remove`, and `chats mark-read`
  and `--mark-read`, which send a read receipt only when asked. Each needs the message in the local store, which
  `serve` keeps filled; WhatsApp addresses a message by its sender. Deleting for you alone is not built yet.
- **Files**: photos, videos, voice notes, audio, documents and stickers arrive as attachments, with places and contact
  cards named; `messages send --file`, `--photo` and `--voice` send one file with its caption; `messages download`
  saves a stored message's file; `messages transcribe --local` reads a voice note with a model on this machine
  (`wa models`); `messages forward` sends a stored message again, marked forwarded, file included; `wa images` searches
  pictures by what they show. The engine protocol is now 3.
- **Groups and people**: `chats create`, `join`, `leave`, `update` (name, description, admin-only adds, join
  approval), `chats link show|reset`, `chats members add|remove`, `chats admins add|remove`, `chats requests
  list|accept|decline`, `contacts profile`, `contacts block|unblock`, `contacts lookup` and `contacts sync` (the
  phone's address book), and `doctor --online` now connects to check the account. Group changes go through the send
  guard like a send; adding people is refused for anyone not in the address book or written to before, since
  WhatsApp bans accounts that add strangers. A number lookup is one per call, one every 10 seconds per profile.
  Engine protocol 4.
- **Formatting and polls**: `messages send --md` and `messages edit --md` write Markdown as WhatsApp's own marks
  (bold, italic, strike, code, quotes; a link becomes its label and address; underline and spoilers become plain
  text). `polls create` (one answer or `--multiple`), `polls show` and `polls vote` (`--retract` too) work on polls
  in the local store. Engine protocol 6.
- **`wa <profile> setup`** is the guided first run, as in tg: it checks this computer, links the device or reuses it,
  reads the account and five chats from the local store, and installs the agent skill (`--agent`). Agents use
  `--qr-file`.
- **`wa upgrade`** installs the newest version with the package manager that installed `wa` and restarts running
  servers; a daily line on stderr says when a newer version exists.
- **`wa doctor`** reports whether the engine program is found, whether the device keys exist with private file
  modes, and who last held the device's lock and whether that process still runs.
- **Documentation like tg's**: pages on linking and profiles, the local store, search and its query language,
  groups, people, MCP and the browser, permissions, limits, the CLI contract, diagnostics and recipes, each limited
  to what WhatsApp can do today. The agent skill (`wa skill show`) is rebuilt on tg's: setup without a terminal,
  the traps, the exit codes, and what one connection per device means for an agent.
- **A page on file attachments** ([docs/attachments.md](docs/attachments.md)): sending one file per message, what the
  local store keeps, downloading, forwarding, voice notes as text with a model on this machine, and reading the text
  of files for `content:` search. The README gains tg's sections on linking and profiles, groups you run, limits
  and the list of pages.
