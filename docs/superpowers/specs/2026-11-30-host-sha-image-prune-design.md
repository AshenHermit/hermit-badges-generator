# Host `sha-*` image prune after deploy — design

Date: 2026-11-30

## Intent and why

Every deploy pulls a fresh immutable `sha-<short>` image for backend, frontend
and Caddy onto the production host. The old `sha-*` images stay in the host's
local Docker store as `Unused` and pile up. `docker image prune -f` at the end
of `scripts/deploy-remote.sh` only removes dangling images, so it does not
touch these still-tagged images. Reclaim host disk after each successful
deploy.

## Goals

- After a successful prod deploy, local host images for our three GHCR repos
  are reduced to the three tags currently referenced by `.env` (`BACKEND_IMAGE`,
  `FRONTEND_IMAGE`, `CADDY_IMAGE`).
- Existing dangling-image prune stays.
- `DRY_RUN=1` prints prune commands without touching Docker, like every other
  step in the script.

## Non-goals

- No deletion of tags from GHCR. Old `sha-*` tags remain in the registry, so
  rollback to an older SHA still works (CI rebuild/redeploy, or edit `.env` and
  pull).
- No "keep last N" local cache; chosen approach is to keep only the deployed
  tags.
- No changes to the workflow, compose file, or build step.

## Anti-goals (failure even if it technically works)

- Removing the image a running container uses (break the live stack).
- Removing any image still referenced by `.env` (break next deploy/rollback).
- Removing images from other projects/repos on the shared host.
- Logging registry token or redis password in prune output.

## Constraints (discovered, not chosen)

- Deploy runs entirely on the host via `scripts/deploy-remote.sh`, piped over
  SSH by `.github/workflows/deploy.yml`.
- `.env` on the host holds the authoritative image refs; CI appends the three
  `sha-*` tags as the last lines, so `env_value()` already returns the right
  value (last occurrence wins).
- Repo prefix: `ghcr.io/ashenhermit/hermit-badges-generator/{backend,frontend,caddy}`.
- `REF` can be an older commit on `workflow_dispatch`, so the deployed tags are
  read from `.env`, not derived from commit SHA in the script.

## Approaches

- **A (chosen):** after `compose up -d --wait`, list local image IDs/tags for
  the three known repos, keep the three full refs from `.env`, `docker rmi` the
  rest, then run existing `docker image prune -f`. Simple, bounded to our repos,
  no reliance on image push order or timestamps.
- **B (rejected):** keep last N `sha-*` tags per repo by sorting on CreatedAt.
  More logic, and no need because GHCR retains all tags and the workflow can
  redeploy any SHA.
- **C (rejected):** delete tags from GHCR. Destroys rollback path; out of scope
  (user asked for host local images).

## How it gets made

- Add a `prune_sha_images()` function to `scripts/deploy-remote.sh`:
  - Build a keep set from `env_value .env` for `BACKEND_IMAGE`,
    `FRONTEND_IMAGE`, `CADDY_IMAGE`.
  - Use `docker image ls --format` over the three exact repo prefixes, filter
    to repo:tag refs whose tag starts with `sha-`, remove any ref present in
    keep set, and `docker rmi` remaining refs (ignore missing-image errors).
  - Respect `DRY_RUN=1` via existing `run()` helper.
- Call it in `main()` between `compose up -d --force-recreate --wait` and
  `docker image prune -f`; log what is removed via `log()` so secrets stay
  redacted.
- Update `DEPLOY.md` deployment description to mention local `sha-*` prune.

## What's left to the builder

- Exact `docker image ls` / `docker rmi` invocation and error handling.
- Verify with `DRY_RUN=1` locally; no live host changes from this work.
