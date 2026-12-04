#!/usr/bin/env bash
# Test harness for prune_sha_images() in deploy-remote.sh.
# Uses a fake docker on PATH; no real docker daemon or images are touched.

set -Eeuo pipefail

repo_root=$(cd "$(dirname "$0")/.." && pwd)
tmpdir=$(mktemp -d)
trap 'rm -rf "$tmpdir"' EXIT

mkdir -p "$tmpdir/bin"
DOCKER_LOG="$tmpdir/docker.log"
export DOCKER_LOG

# Fake docker: record every invocation. Behavior driven by FAKE_MODE:
#   normal      - canned image ls output, rmi succeeds
#   rmi-fail    - rmi fails with a permission error for stale refs
#   ls-fail     - image ls exits non-zero
#   dry-run     - any invocation records and exits non-zero (must never run)
cat > "$tmpdir/bin/docker" <<'FAKE'
#!/usr/bin/env bash
set -Eeuo pipefail
printf '%s\n' "$*" >> "$DOCKER_LOG"
mode="${FAKE_MODE:-normal}"
if [ "$mode" = dry-run ]; then
  exit 99
fi
if [ "${1:-}" = image ] && [ "${2:-}" = ls ]; then
  if [ "$mode" = ls-fail ]; then
    printf 'fake docker: listing failed\n' >&2
    exit 1
  fi
  repo="${5:-}"
  case "$repo" in
    */backend)
      printf '%s\n' \
        'ghcr.io/ashenhermit/hermit-badges-generator/backend:sha-current' \
        'ghcr.io/ashenhermit/hermit-badges-generator/backend:sha-old' \
        'ghcr.io/ashenhermit/hermit-badges-generator/backend:latest'
      ;;
    */frontend)
      printf '%s\n' \
        'ghcr.io/ashenhermit/hermit-badges-generator/frontend:sha-current'
      ;;
    */caddy)
      printf '%s\n' \
        'ghcr.io/ashenhermit/hermit-badges-generator/caddy:sha-old'
      ;;
  esac
fi
if [ "${1:-}" = rmi ] && [ "$mode" = rmi-fail ]; then
  printf 'fake docker: permission denied\n' >&2
  exit 1
fi
FAKE
chmod +x "$tmpdir/bin/docker"

cat > "$tmpdir/.env" <<'ENV'
BACKEND_IMAGE=ghcr.io/ashenhermit/hermit-badges-generator/backend:sha-current
FRONTEND_IMAGE=ghcr.io/ashenhermit/hermit-badges-generator/frontend:sha-current
CADDY_IMAGE=ghcr.io/ashenhermit/hermit-badges-generator/caddy:sha-current
ENV

fail=0
check_absent_log() {
  if grep -F -- "$1" "$DOCKER_LOG" >/dev/null 2>&1; then
    printf 'FAIL: %s\n' "$2" >&2
    fail=1
  fi
}
check_present_log() {
  if ! grep -F -- "$1" "$DOCKER_LOG" >/dev/null 2>&1; then
    printf 'FAIL: %s\n' "$2" >&2
    fail=1
  fi
}
check_present_output() {
  if ! grep -F -- "$1" "$2" >/dev/null 2>&1; then
    printf 'FAIL: %s\n' "$3" >&2
    fail=1
  fi
}

# --- Scenario 1: normal deploy -------------------------------------------
run_prune() {
  local mode="$1" dry_run="$2" output="$3"
  : > "$DOCKER_LOG"
  PATH="$tmpdir/bin:$PATH" FAKE_MODE="$mode" \
  DEPLOY_PATH="$tmpdir" DEPLOY_SOURCE_ONLY=1 DRY_RUN="$dry_run" \
  bash -c "source '$repo_root/scripts/deploy-remote.sh'; prune_sha_images" > "$output" 2>&1 || true
}

run_prune normal 0 "$tmpdir/output-normal.log"

# (a) current refs never removed
check_absent_log 'rmi ghcr.io/ashenhermit/hermit-badges-generator/backend:sha-current' 'current backend ref was removed'
check_absent_log 'rmi ghcr.io/ashenhermit/hermit-badges-generator/frontend:sha-current' 'current frontend ref was removed'
check_absent_log 'rmi ghcr.io/ashenhermit/hermit-badges-generator/caddy:sha-current' 'current caddy ref was removed'
# (b) :latest never removed
check_absent_log 'rmi ghcr.io/ashenhermit/hermit-badges-generator/backend:latest' ':latest was removed'
# (c) old sha refs removed
check_present_log 'rmi ghcr.io/ashenhermit/hermit-badges-generator/backend:sha-old' 'old backend ref was not removed'
check_present_log 'rmi ghcr.io/ashenhermit/hermit-badges-generator/caddy:sha-old' 'old caddy ref was not removed'
# (d) image ls only queries our three exact repos
if grep '^image ls' "$DOCKER_LOG" | grep -vE 'ghcr\.io/ashenhermit/hermit-badges-generator/(backend|frontend|caddy)$' >/dev/null; then
  printf 'FAIL: image ls queried an unexpected repo\n' >&2
  fail=1
fi

# --- Scenario 2: DRY_RUN must not invoke docker --------------------------
run_prune dry-run 1 "$tmpdir/output-dry.log"
if [ -s "$DOCKER_LOG" ]; then
  printf 'FAIL: DRY_RUN invoked docker %s time(s)\n' "$(wc -l < "$DOCKER_LOG")" >&2
  fail=1
fi
check_present_output 'dry-run' "$tmpdir/output-dry.log" 'DRY_RUN output lacks a dry-run notice'

# --- Scenario 3: empty keep ref must not crash the deploy ----------------
cat > "$tmpdir/.env" <<'ENV'
BACKEND_IMAGE=ghcr.io/ashenhermit/hermit-badges-generator/backend:sha-current
FRONTEND_IMAGE=
CADDY_IMAGE=ghcr.io/ashenhermit/hermit-badges-generator/caddy:sha-current
ENV
run_prune normal 0 "$tmpdir/output-empty.log"
check_present_output 'empty image tag' "$tmpdir/output-empty.log" 'empty keep ref did not produce a clear error'
check_present_output 'prune aborted' "$tmpdir/output-empty.log" 'empty keep ref did not abort safely'

cat > "$tmpdir/.env" <<'ENV'
BACKEND_IMAGE=ghcr.io/ashenhermit/hermit-badges-generator/backend:sha-current
FRONTEND_IMAGE=ghcr.io/ashenhermit/hermit-badges-generator/frontend:sha-current
CADDY_IMAGE=ghcr.io/ashenhermit/hermit-badges-generator/caddy:sha-current
ENV

# --- Scenario 4: rmi failure must be reported, not silently counted -----
run_prune rmi-fail 0 "$tmpdir/output-rmifail.log"
check_present_output 'failed to remove' "$tmpdir/output-rmifail.log" 'rmi failure was not reported'
check_absent_log 'rmi ghcr.io/ashenhermit/hermit-badges-generator/backend:sha-current' 'rmi failure path removed current ref'

# --- Scenario 5: image ls failure must be reported -----------------------
run_prune ls-fail 0 "$tmpdir/output-lsfail.log"
check_present_output 'failed to list' "$tmpdir/output-lsfail.log" 'image ls failure was not reported'

if [ "$fail" -ne 0 ]; then
  printf '%s\n' '--- docker.log ---' >&2
  cat "$DOCKER_LOG" >&2
  exit 1
fi
printf 'PASS: prune_sha_images all scenarios passed\n'
