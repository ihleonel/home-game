#!/usr/bin/env bash
# Ephemeral feature worktrees for HomeGame (ODD task ephemeral-worktrees, T2 / S1-S2).
#
# Usage:
#   scripts/feature-worktree.sh create <slug> [--compose]
#   scripts/feature-worktree.sh remove <slug> [--delete-volumes]
#
# create
#   .worktrees/<slug> on feat/<slug>, branched from develop. Frontend-only by default: copies
#   neither .env nor docker-compose.yml and never starts Docker.
# create --compose
#   Also copies the ignored anchor docker-compose.yml into the worktree and validates it with
#   an explicit project (-p home-game-<slug>) and the anchor .env via --env-file. The .env is
#   read by Docker only: it is never copied, printed, or passed as values. A free
#   FRONTEND_PORT (different from the anchor's) is passed as an environment override only.
#   Nothing is started.
# remove
#   Refuses dirty, off-branch or unmerged worktrees before any side effect. For Compose
#   worktrees runs only that project's `docker compose down` (-v only with --delete-volumes),
#   then removes the worktree and the merged branch. Never uses --force, `docker volume rm`
#   or prune.
set -euo pipefail

BASE_BRANCH=develop
PORT_MIN=18000
PORT_MAX=18999

die() {
  printf 'feature-worktree: %s\n' "$*" >&2
  exit 1
}

print_usage() {
  cat <<'EOF'
Usage:
  scripts/feature-worktree.sh create <slug> [--compose]
  scripts/feature-worktree.sh remove <slug> [--delete-volumes]

Slugs are lowercase kebab-case (a-z, 0-9, single hyphens), at most 40 characters.
EOF
}

usage() {
  print_usage >&2
  exit 2
}

validate_slug() {
  local slug=$1
  if [ "${#slug}" -gt 40 ] || ! [[ $slug =~ ^[a-z0-9]+(-[a-z0-9]+)*$ ]]; then
    die "invalid slug '$slug': use lowercase kebab-case (a-z, 0-9, single hyphens), at most 40 characters"
  fi
}

# Prints the COMPOSE_PROJECT_NAME value of the anchor .env, if any. Only that key is read and
# the value is returned to the caller for comparison; it is never printed.
anchor_compose_project() {
  [ -f "$ANCHOR/.env" ] || return 0
  sed -n 's/^COMPOSE_PROJECT_NAME=//p' "$ANCHOR/.env" | tail -n 1 | tr -d "\"' \r" || true
}

validate_project_name() {
  local project=$1 pinned
  if ! [[ $project =~ ^[a-z0-9][a-z0-9_-]*$ ]]; then
    die "invalid Compose project name '$project'"
  fi
  pinned="$(anchor_compose_project)"
  if [ -n "$pinned" ] && [ "$project" = "$pinned" ]; then
    die "Compose project name '$project' is the anchor's pinned project; choose another slug"
  fi
}

# Marker recording that a worktree was created with --compose. Lives under the ignored .worktrees/.
compose_marker() {
  printf '%s/.worktrees/%s.compose' "$ANCHOR" "$1"
}

# Sets ANCHOR to the main checkout, whichever worktree the script is run from.
resolve_anchor() {
  local common
  common="$(git rev-parse --git-common-dir 2>/dev/null)" || die "not inside a Git repository"
  common="$(cd "$common" && pwd)"
  [ "$(basename "$common")" = ".git" ] || die "unsupported repository layout: $common"
  ANCHOR="$(dirname "$common")"
}

port_is_free() {
  [[ $1 =~ ^[0-9]+$ ]] || return 1
  python3 - "$1" <<'PY'
import socket, sys
sock = socket.socket()
try:
    sock.bind(('127.0.0.1', int(sys.argv[1])))
except OSError:
    sys.exit(1)
finally:
    sock.close()
PY
}

# Reads only the FRONTEND_PORT key of the anchor .env; the value is used, never printed.
anchor_frontend_port() {
  sed -n 's/^FRONTEND_PORT=//p' "$ANCHOR/.env" | tail -n 1 | tr -d "\"' \r"
}

pick_free_port() {
  local exclude=$1 port i
  for i in $(seq 1 100); do
    port=$((PORT_MIN + RANDOM % (PORT_MAX - PORT_MIN + 1)))
    if [ "$port" = "$exclude" ]; then
      continue
    fi
    if port_is_free "$port"; then
      printf '%s\n' "$port"
      return 0
    fi
  done
  return 1
}

# Undoes a partially completed create. Only artifacts created by this script are touched;
# `git worktree remove` stays non-forced, so it refuses if anything unexpected is present.
rollback_create() {
  local wt=$1 branch=$2
  rm -f -- "$wt/docker-compose.yml" "$(compose_marker "${wt##*/}")"
  git -C "$ANCHOR" worktree remove "$wt" >/dev/null 2>&1 || true
  git -C "$ANCHOR" branch -d "$branch" >/dev/null 2>&1 || true
}

cmd_create() {
  local slug="" compose=0 arg
  for arg in "$@"; do
    case "$arg" in
      --compose) compose=1 ;;
      -*) die "unknown option '$arg'" ;;
      *)
        [ -z "$slug" ] || die "unexpected argument '$arg'"
        slug=$arg
        ;;
    esac
  done
  [ -n "$slug" ] || usage
  validate_slug "$slug"
  resolve_anchor

  local wt="$ANCHOR/.worktrees/$slug" branch="feat/$slug" project="home-game-$slug"
  local marker="$(compose_marker "$slug")" port=""

  # Preflight: every check below runs before the first side effect.
  [ ! -e "$wt" ] || die "$wt already exists"
  [ ! -e "$marker" ] || die "stale Compose marker exists for $slug; inspect or clean up that project before reusing the slug"
  git -C "$ANCHOR" show-ref --verify --quiet "refs/heads/$BASE_BRANCH" \
    || die "base branch $BASE_BRANCH not found in $ANCHOR"
  if git -C "$ANCHOR" show-ref --verify --quiet "refs/heads/$branch"; then
    die "branch $branch already exists"
  fi
  if [ "$compose" -eq 1 ]; then
    [ -f "$ANCHOR/.env" ] || die "--compose needs the anchor .env at $ANCHOR/.env (read by Docker via --env-file, never copied)"
    [ -f "$ANCHOR/docker-compose.yml" ] || die "--compose needs the anchor docker-compose.yml"
    command -v docker >/dev/null 2>&1 || die "--compose needs the docker CLI on PATH"
    command -v python3 >/dev/null 2>&1 || die "--compose needs python3 to check port availability"
    validate_project_name "$project"
    port="$(pick_free_port "$(anchor_frontend_port)")" \
      || die "no free FRONTEND_PORT found in $PORT_MIN-$PORT_MAX"
  fi

  mkdir -p "$ANCHOR/.worktrees"
  git -C "$ANCHOR" worktree add -b "$branch" "$wt" "$BASE_BRANCH"

  if [ -d "$ANCHOR/odd" ]; then
    if ! ln -s "$ANCHOR/odd" "$wt/odd"; then
      rollback_create "$wt" "$branch"
      die "could not link odd/ into the worktree"
    fi
  fi

  if [ "$compose" -eq 1 ]; then
    if ! cp -- "$ANCHOR/docker-compose.yml" "$wt/docker-compose.yml"; then
      rollback_create "$wt" "$branch"
      die "could not copy docker-compose.yml into the worktree"
    fi
    # Read-only validation: the explicit -p wins over COMPOSE_PROJECT_NAME from .env and over
    # any top-level name: key, so the effective project is $project. Output is discarded so
    # no interpolated values reach the terminal.
    if ! FRONTEND_PORT="$port" docker compose -f "$wt/docker-compose.yml" \
        --env-file "$ANCHOR/.env" -p "$project" config --quiet >/dev/null; then
      rollback_create "$wt" "$branch"
      die "docker compose could not validate project $project for the worktree (rolled back)"
    fi
    : > "$(compose_marker "$slug")" || {
      rollback_create "$wt" "$branch"
      die "could not record Compose mode for $slug (rolled back)"
    }
  fi

  printf 'created %s on %s from %s\n' "$wt" "$branch" "$BASE_BRANCH"
  if [ "$compose" -eq 1 ]; then
    printf 'mode: compose; project %s; nothing started\n' "$project"
    printf 'run Compose from the worktree with this port override (Makefile targets need a worktree .env and are not used):\n'
    printf '  cd %q && FRONTEND_PORT=%s docker compose -f docker-compose.yml --env-file %q -p %s up -d --build\n' \
      "$wt" "$port" "$ANCHOR/.env" "$project"
  else
    printf 'mode: frontend-only; no .env or docker-compose.yml copied; Docker not started\n'
    printf 'host tests: cd %q/frontend, install dependencies there with the project tooling, then run its test script\n' "$wt"
    printf 'dependencies are not linked from the anchor, so each worktree keeps its own copy\n'
  fi
}

cmd_remove() {
  local slug="" delete_volumes=0 arg
  for arg in "$@"; do
    case "$arg" in
      --delete-volumes) delete_volumes=1 ;;
      -*) die "unknown option '$arg'" ;;
      *)
        [ -z "$slug" ] || die "unexpected argument '$arg'"
        slug=$arg
        ;;
    esac
  done
  [ -n "$slug" ] || usage
  validate_slug "$slug"
  resolve_anchor

  local wt="$ANCHOR/.worktrees/$slug" branch="feat/$slug" project="home-game-$slug"
  local compose_file="$wt/docker-compose.yml" marker
  marker="$(compose_marker "$slug")"

  # Preflight: nothing is torn down unless every check passes.
  [ -d "$wt" ] || die "no worktree at $wt"
  if [ -e "$marker" ] && [ ! -f "$compose_file" ]; then
    die "$wt is recorded as Compose but $compose_file is missing; refusing to remove it without its Compose config (kept)"
  fi
  local current
  current="$(git -C "$wt" symbolic-ref --short -q HEAD || true)"
  [ "$current" = "$branch" ] || die "$wt is on '${current:-detached HEAD}', expected $branch; refusing"
  [ -z "$(git -C "$wt" status --porcelain)" ] \
    || die "$wt has uncommitted or untracked changes; commit or remove them first"
  git -C "$ANCHOR" merge-base --is-ancestor "refs/heads/$branch" "refs/heads/$BASE_BRANCH" \
    || die "$branch has commits not merged into $BASE_BRANCH; merge them first"
  if [ -f "$compose_file" ] || [ -e "$marker" ]; then
    [ -f "$ANCHOR/.env" ] || die "compose worktree needs the anchor .env for --env-file; refusing to tear down without it"
    command -v docker >/dev/null 2>&1 || die "docker CLI not found; refusing to remove a Compose worktree without tearing its project down"
    validate_project_name "$project"
  fi

  # Side effects: only this worktree's Compose project, then the checkout and the branch.
  local is_compose=0
  if [ -f "$compose_file" ] || [ -e "$marker" ]; then
    is_compose=1
  fi
  if [ "$is_compose" -eq 1 ]; then
    local down_args=(down)
    if [ "$delete_volumes" -eq 1 ]; then
      down_args+=(-v)
    fi
    docker compose -f "$compose_file" --env-file "$ANCHOR/.env" -p "$project" "${down_args[@]}" \
      || die "docker compose down failed for project $project; worktree kept"
  fi
  git -C "$ANCHOR" worktree remove "$wt" \
    || die "git refused to remove $wt (kept)"
  git -C "$ANCHOR" branch -d "$branch" \
    || die "could not delete merged branch $branch"
  rm -f -- "$marker"

  printf 'removed %s and branch %s\n' "$wt" "$branch"
  if [ "$is_compose" -eq 1 ]; then
    if [ "$delete_volumes" -eq 1 ]; then
      printf 'compose project %s stopped; its volumes were removed (--delete-volumes)\n' "$project"
    else
      printf 'compose project %s stopped; its volumes were kept (pass --delete-volumes to remove them)\n' "$project"
    fi
  fi
}

main() {
  [ $# -ge 1 ] || usage
  local cmd=$1
  shift
  case "$cmd" in
    create) cmd_create "$@" ;;
    remove) cmd_remove "$@" ;;
    -h|--help|help) print_usage ;;
    *) usage ;;
  esac
}

main "$@"
