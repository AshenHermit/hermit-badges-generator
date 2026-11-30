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

# Fake docker: record every invocation, return canned image ls output.
cat > "$tmpdir/bin/docker" <<'FAKE'
#!/usr/bin/env bash
set -Eeuo pipefail
printf '%s\n' "$*" >> "$DOCKER_LOG"
if [ "${1:-}" = image ] && [ "${2:-}" = ls ]; then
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
FAKE
chmod +x "$tmpdir/bin/docker"

cat > "$tmpdir/.env" <<'ENV'
BACKEND_IMAGE=ghcr.io/ashenhermit/hermit-badges-generator/backend:sha-current
FRONTEND_IMAGE=ghcr.io/ashenhermit/hermit-badges-generator/frontend:sha-current
CADDY_IMAGE=ghcr.io/ashenhermit/hermit-badges-generator/caddy:sha-current
ENV

PATH="$tmpdir/bin:$PATH" \
DEPLOY_PATH="$tmpdir" \
DEPLOY_SOURCE_ONLY=1 \
DRY_RUN=0 \
bash -c "source '$repo_root/scripts/deploy-remote.sh'; prune_sha_images" > "$tmpdir/output.log"

fail=0
check_absent() {
  if grep -F -- "$1" "$DOCKER_LOG" >/dev/null 2>&1; then
    printf 'FAIL: %s\n' "$2" >&2
    fail=1
  fi
}
check_present() {
  if ! grep -F -- "$1" "$DOCKER_LOG" >/dev/null 2>&1; then
    printf 'FAIL: %s\n' "$2" >&2
    fail=1
  fi
}

# (a) current refs never removed
check_absent 'rmi ghcr.io/ashenhermit/hermit-badges-generator/backend:sha-current' 'current backend ref was removed'
check_absent 'rmi ghcr.io/ashenhermit/hermit-badges-generator/frontend:sha-current' 'current frontend ref was removed'
check_absent 'rmi ghcr.io/ashenhermit/hermit-badges-generator/caddy:sha-current' 'current caddy ref was removed'
# (b) :latest never removed
check_absent 'rmi ghcr.io/ashenhermit/hermit-badges-generator/backend:latest' ':latest was removed'
# (c) old sha refs removed
check_present 'rmi ghcr.io/ashenhermit/hermit-badges-generator/backend:sha-old' 'old backend ref was not removed'
check_present 'rmi ghcr.io/ashenhermit/hermit-badges-generator/caddy:sha-old' 'old caddy ref was not removed'

# (d) image ls only queries our three exact repos
if grep '^image ls' "$DOCKER_LOG" | grep -vE 'ghcr\.io/ashenhermit/hermit-badges-generator/(backend|frontend|caddy)$' >/dev/null; then
  printf 'FAIL: image ls queried an unexpected repo\n' >&2
  fail=1
fi

if [ "$fail" -ne 0 ]; then
  printf '%s\n' '--- docker.log ---' >&2
  cat "$DOCKER_LOG" >&2
  exit 1
fi
printf 'PASS: prune_sha_images kept current refs, removed old sha refs, left :latest alone\n'
