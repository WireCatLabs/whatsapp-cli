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
