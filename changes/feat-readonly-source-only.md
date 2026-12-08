### Changed — may break callers

- **`readonly` now stops only a change on WhatsApp, and `wa_read` runs what changes only this computer** (cli-core
  3.18.0). `messages download`, `attachments download`, `store backup`, exports, tags, tasks, saved searches, contact
  notes and the conversation index run under a `readonly` profile, and over MCP through `wa_read`. Before, an agent
  could not download a message's files where `messages` was `readonly`, though the same download ran in a terminal.
  `wa_write` refuses these commands and names `wa_read`. Sends, edits, deletes, reactions, marking read and other
  changes on WhatsApp stay refused, and so do the store commands that delete or replace local data. The README, the
  skill and the MCP, permissions and browser setup pages say so. Built on @wirecat/cli-core 3.18.0 (was 3.17.5).
