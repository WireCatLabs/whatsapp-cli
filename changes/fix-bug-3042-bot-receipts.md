### Fixed

- **`wa … bot watch` keeps what happens to a message.** A customer's reaction now names its message and emoji and is
  saved on it, and taking it back removes it; before, it was only the word `reaction`. Delivery and read receipts mark
  the sent message, and a voice note that was played counts as read.
- **A send that Meta could not deliver says why**: `bot watch --events` prints Meta's error code, title and details.
