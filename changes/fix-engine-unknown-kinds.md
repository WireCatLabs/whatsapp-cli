### Fixed

- **Messages from businesses, and other kinds wa did not know, are no longer dropped.** Templates, messages with buttons,
  lists, interactive messages, group invites, events, products, orders and payments never reached `messages list`, and
  nothing said so. wa now keeps each one with the text WhatsApp shows. A kind without text is kept with its name, such
  as `[request payment]`. The same goes for the history the phone sends and for an edit that changes the kind.
  Pictures and files inside a business message are not saved yet.
