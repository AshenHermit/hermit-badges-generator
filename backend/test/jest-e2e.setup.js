// Isolate e2e tests from local dev/operator env flags and from production
// badge profiles. The fixture profile is registered into the compiled profiles
// bundle only when this flag is set.
process.env.BADGES_E2E_FIXTURE = '1';
for (const name of [
  'WATCH',
  'CACHE_DISABLED',
  'FRESH_TEMPLATE',
  'FRESH_MANIFEST',
  'CACHE_DRIVER',
]) {
  delete process.env[name];
}
