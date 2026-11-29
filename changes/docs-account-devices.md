### Fixed

- **The bot guide names the receiver's new port.** `wa <profile> bot watch --public-url` listens on `127.0.0.1:9466`
  since cli-core 3.0.0 (was `8766`, now MAX's MCP port). [The bot guide](../docs/bot.md) and
  [the remote guide](../docs/remote.md) said `8766`. The remote guide's example of a second MCP server now uses
  `8768`, wa's own MCP port, so it no longer clashes with MAX.
