### Fixed

- **A bot send that Meta's server failed on is reported as unknown, not as failed.** After a 5xx answer the message may
  have gone out all the same. wa now says so and asks you to check before you repeat it, as it does when no answer
  came. The same holds for other bot writes and for `bot api`.
- **`bot media download` names a connection that drops halfway** instead of ending with an internal error.
- **`bot media download --output` never writes over an existing file.** It refuses the name before it asks Meta.
