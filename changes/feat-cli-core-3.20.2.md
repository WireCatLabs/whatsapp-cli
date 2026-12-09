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
