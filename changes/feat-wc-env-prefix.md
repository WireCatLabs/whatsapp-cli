### Changed — may break callers

- **Rename `WA_*` to `WCWA_*`.** From this release wa reads only the `WCWA_` names (`WCWA_PROFILE`,
  `WCWA_CONFIG_DIR`, `WCWA_STATE_DIR`, `WCWA_CACHE_DIR`, `WCWA_ENGINE`, `WCWA_ENGINE_LOG`, `WCWA_TIMEOUT`,
  `WCWA_READ_ONLY`, `WCWA_NO_UPDATE_CHECK`, `WCWA_REQUESTS_PER_MINUTE`, `WCWA_MODELS_*`, `WCWA_EMBEDDING_*`); the old
  `WA_*` names do nothing. Rename them in your shell profile, scripts, cron jobs and systemd units. Schedules saved
  before keep running. If you installed the background service with `server install`, run it again, and restart a
  running `serve` or `mcp serve`.
