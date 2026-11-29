### Added

- **An agent gets shorter answers from wa over MCP** (cli-core 3.2.0, was 3.0.0). `wa_tools_search` returns at most 5
  commands, full arguments only for the first two and no answer schema (the exact name with `schema: true` gives it).
  `availability` shows only on a command that is refused or asks first. A listing with no query names the upkeep
  commands and `api *` once per group. Records an agent reads over MCP leave out empty fields (`null`, `[]`, `{}`).
  The terminal, `--json` and `--full` are unchanged. Details in
  [cli-core's changelog](https://github.com/WireCatLabs/cli-core/blob/main/CHANGELOG.md).
