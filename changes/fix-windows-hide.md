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

- **No console windows flash on Windows.** wa starts its WhatsApp engine with a hidden window, and so does every
  program cli-core starts (PowerShell for schedules and notifications, the model processes, ffmpeg, a background
  server, a schedule's command). Started from WireCat Desktop, each of them opened a console window for a moment. A
  schedule's Task Scheduler task now starts node hidden too. Built on @wirecat/cli-core 3.17.1 and
  @wirecat/cli-base 3.3.1 (were 3.12.0 and 3.2.5).
