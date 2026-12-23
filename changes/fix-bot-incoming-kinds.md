### Fixed

- **A place, a contact card, an order or a form's answer sent to a bot number is kept with what it holds.** `bot watch`
  kept each of them as an empty message, and Meta sends a message only once. A place now has its coordinates, a contact
  card its name and numbers, an order its lines and a form its answers. A type wa does not know is kept with its name,
  such as `[unsupported]`.
- **An audio file sent to a bot number is no longer marked as a voice note.**
