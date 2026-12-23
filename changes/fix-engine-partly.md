### Fixed

- **An album that WhatsApp refuses part way says so.** The error now says that part of it may have gone out, and gives
  the `--operation-id` to repeat it with, so that nobody gets a photo twice. The rate limit and its hold stay.
- **A group change that WhatsApp refuses part way names what is already changed**, such as the name when only the
  description was refused.
- **A finished group change is no longer reported as refused** because reading the group afterwards failed. wa reads the
  group first. Resetting an invite link again after such an error made the new link void.
