#!/bin/sh
# Puts the copy in export/playtest on the gh-pages branch, which GitHub Pages serves:
#   node tools/playtest.js 2 && sh tools/pages.sh
# Leaves main, and whatever is checked out, alone.
set -e
cd "$(dirname "$0")/.."
label=$(sed -n 's/.*data-playtest="\([^"]*\)".*/\1/p' export/playtest/index.html)
[ -n "$label" ] || { echo "Run tools/playtest.js first"; exit 1; }
index=$(mktemp -u)
trap 'rm -f "$index"' EXIT
GIT_DIR=$(git rev-parse --absolute-git-dir) GIT_INDEX_FILE=$index
export GIT_DIR GIT_INDEX_FILE
(cd export/playtest && GIT_WORK_TREE=. git add -A -f .)
tree=$(git write-tree)
git fetch -q origin gh-pages 2>/dev/null && parent="-p FETCH_HEAD" || parent=
commit=$(printf '%s\n\n%s\n' "$label" "${TRAILER:-}" | git commit-tree "$tree" $parent)
git push origin "$commit:refs/heads/gh-pages"
echo "$label is on gh-pages"
