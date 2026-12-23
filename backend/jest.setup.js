// Operator/dev flags in a local .env (WATCH, CACHE_DISABLED, FRESH_TEMPLATE,
// FRESH_MANIFEST) are for running the server, not unit tests. Spot-checking the
// bundle in WATCH mode vs. stubbing fs.readFileSync are mutually exclusive, and
// an ambient CACHE_DISABLED breaks cache tests. Clear them before any test runs;
// specs that exercise these flags set them explicitly and restore them.
for (const name of [
  'WATCH',
  'CACHE_DISABLED',
  'FRESH_TEMPLATE',
  'FRESH_MANIFEST',
  'CACHE_DRIVER',
]) {
  delete process.env[name];
}
