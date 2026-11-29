### Fixed

- **A global install runs no install script, so pnpm and npm have nothing to ask you to approve.** wa's postinstall
  is gone. It installed the agent skill only when `WA_INSTALL_AGENT` asked, and repaired PATH on Windows.
  `wa skill install --for all` or `wa personal setup` puts the skill in place, and the Windows installer still sets up
  PATH. `WA_INSTALL_AGENT` no longer does anything.
- **pnpm is the first install command in the docs**, `pnpm add -g @wirecat/whatsapp-cli`, with npm as the
  alternative. pnpm shares one copy of each package between all WireCat tools.
