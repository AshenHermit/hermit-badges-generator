# Host `sha-*` image prune after deploy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** After each successful prod deploy, remove old local `sha-*` tagged images for our three GHCR repos on the host, keeping only the three refs currently in `.env`.

**Architecture:** Add `prune_sha_images()` to the existing host-side `scripts/deploy-remote.sh`. It reads the authoritative deployed refs from `.env` via `env_value()`, lists local images for the three exact repo prefixes, and removes `sha-*` refs not in the keep set. It runs after `compose up -d --force-recreate --wait` and before the existing `docker image prune -f`, and respects `DRY_RUN=1` via the existing `run()` helper.

**Tech Stack:** Bash, Docker CLI (`docker image ls`, `docker rmi`, `docker image prune`), Docker Compose.

**Spec:** `docs/superpowers/specs/2026-11-30-host-sha-image-prune-design.md`

## Global Constraints

- Deploy on the host is driven only by `scripts/deploy-remote.sh`; do not change `.github/workflows/deploy.yml`, `docker-compose.prod.yml`, or any build step.
- Only touch local images under `ghcr.io/ashenhermit/hermit-badges-generator/{backend,frontend,caddy}`; never images from other projects.
- Keep set comes from `.env` keys `BACKEND_IMAGE`, `FRONTEND_IMAGE`, `CADDY_IMAGE` using the existing `env_value()` function (last occurrence wins).
- Only remove refs whose tag begins with `sha-`; do not remove `:latest`.
- Respect `DRY_RUN=1` via `run()`; no docker command should execute in dry-run.
- All printed output goes through `log()` / `die()` so existing redaction applies to `GHCR_TOKEN`, `SSH_PRIVATE_KEY`, `REDIS_PASSWORD`.
- Do not modify unrelated dirty files in the working tree (`backend/**`, `frontend/**`, `package.json`, `docs/assets/**`).

## Review Focus

- **Tag currently in `.env` must survive** even if it is old (rollback case). Test: dry-run output contains no `rmi` line for any of the three refs returned by `env_value()`.
- **Tag used by a running container must survive** — keep set is the deployed `.env` refs, so this holds after a successful `up -d`; test asserts the three current refs are excluded from the removal list.
- **Other repos on shared host must not be touched** — list calls must use the three exact repo prefixes; test via fake `docker` log shows only those prefixes queried.
- **`:latest` must not be removed** — filter only `sha-` tags; test includes a fake `:latest` image in listing and asserts no `rmi` for it.
- **DRY_RUN must not call docker** — a `DEPLOY_SOURCE_ONLY=1 DRY_RUN=1 bash -c 'source ...; prune_sha_images'` check with a stub `docker` that fails if invoked; also assert the planned `rmi` command is logged.

---

### Task 1: Add `prune_sha_images()` and wire it into deploy

**Files:**
- Modify: `scripts/deploy-remote.sh` (functions near `compose()` at ~136-142; `main()` at ~144-153)

**Interfaces:**
- Consumes: `env_value <env_file> <key>` from `scripts/deploy-remote.sh:63-70`; `run()` from `:54-60`; `log()` from `:43-45`; constants `IMAGE_KEYS` (`:30`), `DEPLOY_PATH`, `COMPOSE_FILE`.
- Produces: `prune_sha_images()` callable with no arguments; called by `main()` only.

- [ ] **Step 1: Write a failing dry-run test script**

Create `scripts/test-deploy-remote-prune.sh` (new file, disposable test harness committed with the change) with a fake `docker` on `PATH` that records all invocations to `$DOCKER_LOG` and returns canned `docker image ls --format` output covering: two `backend:sha-*` images (one current, one old), one `frontend:sha-*` (current), one `caddy:sha-*` (old), and one `backend:latest`. Provide a temp `.env` where `BACKEND_IMAGE`/`FRONTEND_IMAGE`/`CADDY_IMAGE` point at the "current" tags. Assert, by grepping `$DOCKER_LOG`: (a) no `rmi` line mentions any current ref, (b) no `rmi` line mentions `:latest`, (c) `rmi` lines exist for the two old `sha-*` refs, (d) `docker image ls` only references the three exact repo prefixes. Exit non-zero on any failed assertion.

- [ ] **Step 2: Run test to verify it fails**

Run: `bash scripts/test-deploy-remote-prune.sh`
Expected: FAIL — `prune_sha_images: command not found` (function does not exist yet).

- [ ] **Step 3: Implement `prune_sha_images()` in `scripts/deploy-remote.sh`**

Define `prune_sha_images()` with no arguments. Read the three keep refs with `env_value "$DEPLOY_PATH/.env" "$key"` for each key in `$IMAGE_KEYS`. For each of the three exact repo prefixes, call `docker image ls --format '{{.Repository}}:{{.Tag}}' "$repo"` and collect refs matching `*:sha-*`. For each such ref not equal to a keep ref, call `run docker rmi "$ref"` (use `|| true` only for "no such image" races; log each removal with `log "pruning stale image $ref"`). Do not remove `:latest` or non-`sha-` tags. Print a summary through `log`.

- [ ] **Step 4: Wire into `main()`**

In `main()`, insert `prune_sha_images` between `compose up -d --force-recreate --wait` and `run docker image prune -f`. Do not remove or reorder the existing dangling prune.

- [ ] **Step 5: Run test to verify it passes**

Run: `bash scripts/test-deploy-remote-prune.sh`
Expected: PASS — all four assertions satisfied.

- [ ] **Step 6: Verify DRY_RUN logs without executing docker**

Run: `DEPLOY_SOURCE_ONLY=1 DRY_RUN=1 DEPLOY_PATH=<tempdir with .env> bash -c 'source scripts/deploy-remote.sh; prune_sha_images'`
Expected: output shows `dry-run: docker rmi ...` lines for old refs only; fake `docker` (if on PATH) records zero invocations.

- [ ] **Step 7: Commit only this task's files**

```bash
git add scripts/deploy-remote.sh scripts/test-deploy-remote-prune.sh
git commit -m "fix(deploy): prune stale host sha images after deploy"
```

### Task 2: Document the new prune step

**Files:**
- Modify: `DEPLOY.md:83-85` (host deployment description)

**Interfaces:**
- Consumes: `prune_sha_images()` from Task 1.
- Produces: no code interface.

- [ ] **Step 1: Update host deployment description**

In `DEPLOY.md`, change the sentence describing host steps to mention that after `up -d`, the script removes local `sha-*` images except the three currently deployed refs in `.env`, then prunes dangling images. Add one sentence that GHCR retains all `sha-*` tags, so rollback is unchanged.

- [ ] **Step 2: Verify the text**

Run: `git diff DEPLOY.md`
Expected: only the intended paragraph changes; no other lines.

- [ ] **Step 3: Commit**

```bash
git add DEPLOY.md
git commit -m "docs(deploy): document host sha image prune"
```
