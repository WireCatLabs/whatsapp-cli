### Fixed

- **`bot webhooks set --secret-stdin` keeps the new verify token before it asks Meta.** Meta can check the address while
  it handles the request, and a running `bot watch` still answered with the old token, so the new one was refused. When
  Meta refuses the change, wa puts the old token back.
