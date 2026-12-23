#!/usr/bin/env bash
# Lifecycle safety tests for scripts/feature-worktree.sh (ODD task ephemeral-worktrees, T1 / S1-S2).
#
# Isolation: every case builds a throwaway Git fixture under /tmp (outside the repository),
# runs the script with cwd set to that fixture, and puts a mocked `docker` first on PATH.
# The real .env, the real Compose project and real volumes are never read or touched.
#
# CLI contract under test (bounded):
#   create <slug> [--compose]
#     - frontend-only (default): creates .worktrees/<slug> on feat/<slug> from develop;
#       does not require, copy or start anything from .env / docker-compose.yml; no docker "up".
#     - --compose: needs the anchor .env via explicit --env-file; copies only docker-compose.yml
#       into the worktree; sets a unique project name with -p and a FRONTEND_PORT different from
#       the anchor's; never copies/prints env values; docker calls reference only the worktree file.
#   remove <slug> [--delete-volumes]
#     - refuses dirty worktrees and branches with commits not merged into develop;
#     - without --delete-volumes never runs volume deletion (docker volume rm, down -v, --volumes).
#
# Usage: bash scripts/tests/feature-worktree.test.sh
# Exit status: 0 when all checks pass, 1 otherwise.

set -u

SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/feature-worktree.sh"
SENTINEL="s3cr3t-sentinel-7731"
ANCHOR_PROJECT="home-game-local-36130"
ANCHOR_PORT="8080"

PASS=0
FAIL=0
TMP_ROOTS=()

cleanup() {
  local d
  for d in "${TMP_ROOTS[@]:-}"; do
    if [ -n "$d" ] && [ -d "$d" ]; then
      chmod -R u+w "$d" 2>/dev/null
      rm -rf "$d"
    fi
  done
}
trap cleanup EXIT

check() {
  local name=$1
  shift
  if "$@"; then
    PASS=$((PASS + 1))
    echo "ok - $name"
  else
    FAIL=$((FAIL + 1))
    echo "not ok - $name"
  fi
}

not() { ! "$@"; }

docker_port() {
  grep -oE 'FRONTEND_PORT=[0-9]+' "$DOCKER_LOG" | tail -n 1 | cut -d= -f2-
}

port_is_free() {
  [[ "$1" =~ ^[0-9]+$ ]] || return 1
  python3 - "$1" <<'PY'
import socket, sys
with socket.socket() as sock:
    sock.bind(('127.0.0.1', int(sys.argv[1])))
PY
}

# Builds FIX (anchor repo on develop) and DOCKER_LOG. $1 = yes|no -> anchor .env present.
make_fixture() {
  local with_env=$1
  local root
  root="$(mktemp -d /tmp/fw-test.XXXXXX)"
  TMP_ROOTS+=("$root")
  FIX="$root/home-game"
  DOCKER_LOG="$root/docker.log"
  : > "$DOCKER_LOG"
  mkdir -p "$FIX/mockbin"

  # Mock docker: records its arguments, never runs anything real.
  cat > "$FIX/mockbin/docker" <<'EOF'
#!/usr/bin/env bash
printf 'FRONTEND_PORT=%s %s\n' "${FRONTEND_PORT:-}" "$*" >> "$MOCK_DOCKER_LOG"
exit 0
EOF
  chmod +x "$FIX/mockbin/docker"

  git init -q "$FIX"
  git -C "$FIX" symbolic-ref HEAD refs/heads/develop
  printf '# fixture\n' > "$FIX/README.md"
  printf '.worktrees/\n.env\ndocker-compose.yml\n' > "$FIX/.gitignore"
  git -C "$FIX" add README.md .gitignore
  git -C "$FIX" -c user.name=fixture -c user.email=fixture@example.invalid commit -q -m "fixture base"

  # Anchor-local ignored files, mirroring the real anchor (never the real ones).
  printf 'services:\n  frontend:\n    image: fixture\n' > "$FIX/docker-compose.yml"
  if [ "$with_env" = yes ]; then
    {
      printf 'COMPOSE_PROJECT_NAME=%s\n' "$ANCHOR_PROJECT"
      printf 'FRONTEND_PORT=%s\n' "$ANCHOR_PORT"
      printf 'APP_SECRET=%s\n' "$SENTINEL"
    } > "$FIX/.env"
  fi
}

# Runs the script inside FIX with the mock docker first on PATH. Sets OUT and RC.
run_fw() {
  OUT="$(cd "$FIX" && PATH="$FIX/mockbin:$PATH" MOCK_DOCKER_LOG="$DOCKER_LOG" \
    GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 \
    bash "$SCRIPT" "$@" 2>&1)"
  RC=$?
}

wt_of() { printf '%s/.worktrees/%s' "$FIX" "$1"; }

docker_called_with() { # ERE: true if any recorded docker call matches
  grep -Eq -- "$1" "$DOCKER_LOG"
}

compose_calls_outside_worktree() { # WT_COMPOSE_FILE: true if a compose call names another file
  local wt_file=$1 line
  while IFS= read -r line; do
    case "$line" in
      *compose*)
        case "$line" in
          *"$wt_file"*) ;;
          *) return 0 ;;
        esac
        ;;
    esac
  done < "$DOCKER_LOG"
  return 1
}

# ---------------------------------------------------------------- frontend create

echo "# precondition"
check "precondition: script under test exists" test -f "$SCRIPT"

echo "# slug validation"

make_fixture no
run_fw create ../escape
check "S1 create rejects a path-traversal slug" not test "$RC" -eq 0
check "S1 create does not write outside the worktree root" not test -e "$FIX/escape"
run_fw remove ../escape
check "S1 remove rejects a path-traversal slug" not test "$RC" -eq 0

echo "# frontend-only create"

make_fixture no
run_fw create demo-ui
WT="$(wt_of demo-ui)"
check "S1 frontend create succeeds without any anchor .env" test "$RC" -eq 0
check "S1 frontend create makes the worktree directory" test -d "$WT"
check "S1 frontend create checks out feat/<slug>" \
  git -C "$FIX" rev-parse --verify -q feat/demo-ui
check "S2 frontend create starts no containers" not docker_called_with '(^| )(up|start|run)( |$)'

make_fixture yes
run_fw create demo-ui
WT="$(wt_of demo-ui)"
check "setup: frontend create produced the worktree" test -d "$WT"
check "S2 frontend create does not copy anchor .env into worktree" not test -e "$WT/.env"
check "S2 frontend create does not copy docker-compose.yml into worktree" not test -e "$WT/docker-compose.yml"
check "S2 frontend create does not print the .env secret" not grep -qF -- "$SENTINEL" <<<"$OUT"
check "S2 frontend create does not pass the secret to docker" not grep -qF -- "$SENTINEL" "$DOCKER_LOG"

# ---------------------------------------------------------------- compose create

echo "# compose create"

make_fixture yes
ANCHOR_ENV_BEFORE="$(cksum < "$FIX/.env")"
run_fw create demo-c --compose
WT="$(wt_of demo-c)"
check "setup: compose create produced the worktree" test -d "$WT"
check "S1 compose create succeeds with anchor .env present" test "$RC" -eq 0
check "S1 compose create does not copy .env into the worktree" not test -e "$WT/.env"
check "S1 compose create copies the compose file into the worktree" test -f "$WT/docker-compose.yml"
check "S1 compose create uses the anchor .env with --env-file" docker_called_with "--env-file $FIX/.env"
check "S1 compose create sets a unique project name home-game-<slug>" \
  docker_called_with "-p home-game-demo-c"
check "S1 compose create project name is not the anchor's" \
  not docker_called_with "-p $ANCHOR_PROJECT"
PORT="$(docker_port)"
check "S1 compose create sets a numeric FRONTEND_PORT" bash -c '[[ "$1" =~ ^[0-9]+$ ]]' _ "$PORT"
check "S1 compose create port differs from the anchor's" not test "$PORT" = "$ANCHOR_PORT"
check "S1 compose create selects a currently free frontend port" port_is_free "$PORT"
check "S1 compose create does not print env values" not grep -qF -- "$SENTINEL" <<<"$OUT"
check "S1 compose create does not pass env values to docker" not grep -qF -- "$SENTINEL" "$DOCKER_LOG"
check "S1 compose create leaves anchor .env untouched" \
  test "$(cksum < "$FIX/.env")" = "$ANCHOR_ENV_BEFORE"
check "S1 compose docker calls reference only the worktree compose file" \
  not compose_calls_outside_worktree "$WT/docker-compose.yml"
check "S1 compose create does not start containers" not docker_called_with '(^| )(up|start|run)( |$)'

make_fixture no
run_fw create demo-noenv --compose
check "S1 compose create refuses to run without an explicit anchor .env" not test "$RC" -eq 0

make_fixture yes
run_fw create local-36130 --compose
check "S1 compose create rejects the anchor's actual project name" not test "$RC" -eq 0
check "S1 project-name collision leaves no worktree" not test -e "$(wt_of local-36130)"
check "S1 project-name collision makes no Docker calls" not test -s "$DOCKER_LOG"

make_fixture yes
mkdir -p "$FIX/.worktrees"
printf 'compose\n' > "$FIX/.worktrees/stale.compose"
run_fw create stale
check "S1 frontend create refuses a stale Compose marker" not test "$RC" -eq 0
check "S1 frontend create preserves a stale Compose marker" test -f "$FIX/.worktrees/stale.compose"
check "S1 stale marker refusal creates no worktree" not test -e "$(wt_of stale)"

make_fixture yes
mkdir -p "$FIX/.worktrees"
printf 'compose\n' > "$FIX/.worktrees/stale.compose"
run_fw create stale --compose
check "S1 Compose create refuses a stale Compose marker" not test "$RC" -eq 0
check "S1 Compose create preserves a stale Compose marker" test -f "$FIX/.worktrees/stale.compose"
check "S1 Compose stale-marker refusal creates no worktree" not test -e "$(wt_of stale)"
check "S1 Compose stale-marker refusal makes no Docker calls" not test -s "$DOCKER_LOG"

# ---------------------------------------------------------------- remove safety

echo "# remove"

make_fixture yes
run_fw create demo-clean
check "setup: clean worktree created" test -d "$(wt_of demo-clean)"
run_fw remove demo-clean
check "S1 remove deletes a clean, merged frontend worktree" not test -d "$(wt_of demo-clean)"
check "S1 remove deletes the merged feature branch" not git -C "$FIX" show-ref --verify --quiet refs/heads/feat/demo-clean

make_fixture yes
run_fw create demo-dirty
check "setup: dirty worktree created" test -d "$(wt_of demo-dirty)"
if [ -d "$(wt_of demo-dirty)" ]; then
  printf 'scratch\n' > "$(wt_of demo-dirty)/scratch.txt"
fi
run_fw remove demo-dirty
check "S1 remove refuses a dirty worktree (non-zero exit)" not test "$RC" -eq 0
check "S1 remove keeps a dirty worktree and its untracked file" test -f "$(wt_of demo-dirty)/scratch.txt"

make_fixture yes
run_fw create demo-unmerged
check "setup: unmerged worktree created" test -d "$(wt_of demo-unmerged)"
if [ -d "$(wt_of demo-unmerged)" ]; then
  git -C "$(wt_of demo-unmerged)" -c user.name=t -c user.email=t@example.invalid \
    commit -q --allow-empty -m "unmerged work"
fi
run_fw remove demo-unmerged
check "S1 remove refuses a branch with unmerged commits (non-zero exit)" not test "$RC" -eq 0
check "S1 remove keeps the worktree with unmerged commits" test -d "$(wt_of demo-unmerged)"

make_fixture yes
run_fw create demo-missing-compose --compose
WT="$(wt_of demo-missing-compose)"
check "setup: missing-compose worktree created" test -f "$WT/docker-compose.yml"
rm -f "$WT/docker-compose.yml"
: > "$DOCKER_LOG"
run_fw remove demo-missing-compose
check "S1 remove refuses a Compose worktree with missing config" not test "$RC" -eq 0
check "S1 remove keeps the worktree when Compose config is missing" test -d "$WT"
check "S1 missing Compose config does not remove the branch" git -C "$FIX" show-ref --verify --quiet refs/heads/feat/demo-missing-compose
check "S1 missing Compose config does not run cleanup" not test -s "$DOCKER_LOG"

make_fixture yes
run_fw create demo-vol --compose
check "setup: compose worktree created" test -f "$(wt_of demo-vol)/docker-compose.yml"
: > "$DOCKER_LOG"
run_fw remove demo-vol
check "S1 remove without --delete-volumes runs no volume deletion" \
  not docker_called_with '(volume +(rm|prune)|--volumes| -v( |$))'

make_fixture yes
run_fw create demo-prune --compose
check "setup: volume-cleanup worktree created" test -d "$(wt_of demo-prune)"
: > "$DOCKER_LOG"
run_fw remove demo-prune --delete-volumes
check "S1 explicit --delete-volumes scopes down -v to this Compose project" docker_called_with 'compose.*-p home-game-demo-prune.*down.*(-v|--volumes)|compose.*down.*(-v|--volumes).*home-game-demo-prune'
check "S1 explicit volume removal stays within the project" not docker_called_with 'volume +(rm|prune)'

# ---------------------------------------------------------------- summary

echo "# $PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ]
