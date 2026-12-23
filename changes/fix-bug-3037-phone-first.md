### Fixed

- **`wa … bot watch` keeps messages in the person's chat again.** Meta now sends a business-scoped user id beside the
  phone number, and `wa` named the chat by that id, as `user:<id>`. The local store takes no such chat, so the message
  was printed and confirmed to Meta but missing from the chat history, search and the 24-hour check. The chat is the
  phone number whenever Meta gives one. A person whose number Meta leaves out is still not in the history.
- A message is no longer filed under the first contact of a delivery that names several people.
