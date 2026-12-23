### Fixed

- **A message that could not be saved at once is no longer lost.** wa told WhatsApp it had a message before the message
  was in the local store, and WhatsApp sends a message only once. When the store was locked for more than 5 seconds, or
  wa was killed at that moment, the message was gone. The engine now keeps each new message, edit, deletion, reaction,
  vote, star, receipt and group change in the profile's `private.db` until the store has it. One that was not saved is
  tried again after 30 seconds, then less and less often, down to once an hour, and at each start. It is dropped only
  when it still cannot be saved after 14 days. `wa watch` may print the same event twice.
- **A vote that arrives while the store is locked is counted later** instead of being dropped without a word.
