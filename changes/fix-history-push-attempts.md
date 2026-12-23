### Fixed

- **A part of your chat history is no longer given up because WhatsApp's file server was out of reach.** After linking,
  the phone sends older chats in parts, and wa downloads each one. Three failed downloads, whatever the cause, made wa
  drop that part until the device was linked again. wa now drops a part only when its file is gone or damaged. After any
  other failure `wa serve` tries again after a minute, then after longer pauses of up to an hour, and at each later start.
- **A part that could not be saved is downloaded again at the next connection**, not only at the next `wa serve`.
