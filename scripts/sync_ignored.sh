#!/usr/bin/env bash
# Copy the git-ignored working files (models, drawings, local/, reference/)
# from this machine to another clone of the repo over SSH. One way, no deletes.
# Tracked files are left alone: they travel through git.
#
#   scripts/sync_ignored.sh <ssh-host> [remote-repo-path] [--dry-run]
#
# The remote path defaults to ~/workspace/design-build-lab. Setup: docs/02_SETUP.md.
set -euo pipefail

host="${1:?usage: sync_ignored.sh <ssh-host> [remote-repo-path] [--dry-run]}"
remote="workspace/design-build-lab"
dry=()
for arg in "${@:2}"; do
  case "$arg" in
    --dry-run|-n) dry=(--dry-run) ;;
    *) remote="$arg" ;;
  esac
done

cd "$(git rev-parse --show-toplevel)"

# Ignored files only, minus caches, environments, editor state and backups.
git ls-files -z --others --ignored --exclude-standard \
  | tr '\0' '\n' \
  | grep -vE '(^|/)(\.venv|__pycache__|\.ipynb_checkpoints|\.pytest_cache|\.ruff_cache|node_modules)/' \
  | grep -vE '(^|/)\.DS_Store$|\.bak$|^\.claude/' \
  > "${TMPDIR:-/tmp}/lab_sync_list.txt"

echo "$(wc -l < "${TMPDIR:-/tmp}/lab_sync_list.txt" | tr -d ' ') files -> $host:$remote"
rsync -a --itemize-changes ${dry[@]+"${dry[@]}"} \
  --files-from="${TMPDIR:-/tmp}/lab_sync_list.txt" \
  ./ "$host:$remote/"
