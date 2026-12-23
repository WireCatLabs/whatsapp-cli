### Fixed

- **`wa <profile> bot webhooks delete <url>` removes only the address you name.** It removed whatever address was set, so
  a wrong address stopped the number's messages from reaching its receiver. It now answers `not_found` and changes
  nothing when another address, or none, is set.
- **`wa <profile> bot messages send --button` is refused** instead of sending the message without its buttons and
  reporting success. Send buttons as an interactive message with `bot api send-message`.
