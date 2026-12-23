# Agent instructions

## Feature isolation: one worktree per feature

HomeGame uses two kinds of checkout. The **anchor tree** is the clone at the repository
root: it owns integration, the ODD feature documents in `odd/`, and the ignored local
files. A **feature worktree** is a throwaway sibling checkout under `.worktrees/<slug>`
that holds exactly one feature branch. Never implement a feature directly in the anchor
tree.

```
/home/leonel/github/home-game                  anchor: develop, odd/, .env, docker-compose.yml
/home/leonel/github/home-game/.worktrees/<slug>  feature: feat/<slug> only
```

`.worktrees/` is git-ignored, so worktree directories never show up in the anchor's
`git status` and never reach a commit.

### Create one: `scripts/feature-worktree.sh`

From anywhere inside the repository, with `<slug>` a lowercase kebab-case name (a-z, 0-9,
single hyphens, at most 40 characters):

```sh
scripts/feature-worktree.sh create <slug>            # frontend-only (default)
scripts/feature-worktree.sh create <slug> --compose  # also an isolated Compose stack
```

The script branches `feat/<slug>` from `develop` into `.worktrees/<slug>` and links `odd/`
into it when the anchor has an `odd/` directory. It validates everything before the first
side effect, and it refuses to overwrite an existing worktree or branch.

**Frontend-only (default).** Copies neither the anchor `.env` nor `docker-compose.yml`,
never starts Docker, and does not link dependencies from the anchor. Run host tests from
`.worktrees/<slug>/frontend` after installing that worktree's own dependencies.

**Compose (`--compose`).** Use it only when the feature needs its own backend, database, or
browser stack. The script:

- requires the anchor `.env` and `docker-compose.yml`, plus the `docker` and `python3` CLIs;
- copies only the ignored anchor `docker-compose.yml` into the worktree;
- uses the explicit project `home-game-<slug>` (`-p`), which takes precedence over the
  `COMPOSE_PROJECT_NAME` pinned in the anchor `.env`; the script reads only that key, never
  prints it, and refuses a slug whose project equals it;
- allocates a currently free numeric `FRONTEND_PORT` in `18000-18999`, different from the
  anchor value, and passes it only as an environment override, never written to a file;
- validates the file with `docker compose ... config --quiet`, which prints nothing;
- records Compose mode in the ignored marker `.worktrees/<slug>.compose` after validation;
- refuses to reuse a slug with a stale Compose marker;
- starts no services.

If a Compose marker remains without a worktree, inspect/stop that project before reusing its slug;
create refuses to clear the marker silently. The create output prints the exact `docker compose` command for that worktree, including
the port override. Use that command rather than the Makefile targets: the Makefile calls
plain `docker compose`, which in a worktree finds no `.env` and would derive a project
name from the directory instead of `home-game-<slug>`.

The port is only checked as free at create time. Two worktrees can still race for the same
port before either stack starts, so read the create output before running Compose.

### Secrets handling

- Never display, copy, commit, or paste the anchor `.env` contents into
  Engram, commits, issues, or chat. Its values are secrets.
- The helper reads only the non-secret `COMPOSE_PROJECT_NAME` and `FRONTEND_PORT` settings to
  avoid name/port collisions; it does not print those values or any other env contents. Docker
  receives the file path only through `--env-file <anchor>/.env`; the file is never copied into a worktree.
- `.env` and `docker-compose.yml` are git-ignored. Do not stage or commit them, and do not
  add them to a worktree by hand; a worktree gets them only through `create --compose`.

### Work

Work and commit inside `.worktrees/<slug>`. Gates run there, against that worktree's own
containers, database volume, and bind mounts. For a Compose worktree, run the command
printed by `create` from the worktree. It has this shape:

```sh
FRONTEND_PORT=<printed port> docker compose -f docker-compose.yml --env-file <anchor>/.env -p home-game-<slug> up -d --build
```

Check that only the feature's project is running:

```sh
docker compose -f docker-compose.yml --env-file <anchor>/.env -p home-game-<slug> ps
```

### Merge and remove

Merge from the anchor tree first, then remove the feature checkout:

```sh
cd /home/leonel/github/home-game
git checkout develop
git merge --ff-only feat/<slug>
scripts/feature-worktree.sh remove <slug>
```

`remove` preflights before any side effect. It refuses when the worktree has uncommitted or
untracked changes, is not on `feat/<slug>`, or has commits not merged into `develop`. For a
Compose worktree it runs only that project's `docker compose down` (no `-v`), then removes
the worktree and deletes the merged branch with `git branch -d`, and only then deletes the
marker. A worktree is Compose when its marker or its copied `docker-compose.yml` exists. If the
marker exists but `docker-compose.yml` is missing, `remove` refuses before any Docker or Git
cleanup and keeps the worktree and branch; do not delete the marker by hand to bypass it.

- Volumes are kept by default. Pass `--delete-volumes` only when the feature's database data
  should be discarded; it adds `-v` to that one project's `down` and nothing else.
- Never use `--force`, `docker volume rm`, `docker volume prune`, `docker system prune`, or
  a manual `docker compose down -v` in the anchor to clean up a feature.
- Never delete a worktree with `rm -rf` or `git worktree remove --force`. If `remove`
  refuses, decide what to keep, merge or commit it, and run `remove` again.

The script always runs `down` before removing the worktree directory. Removing the directory
first would leave an orphaned Compose project that later `docker compose` calls cannot address.

### Not replicated into a worktree

`.codegraph/` (repository index) and `.atl/` (skill registry cache) are anchor-local
artifacts. A worktree that needs the code graph initializes its own; do not copy them.
