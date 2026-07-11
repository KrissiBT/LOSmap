#!/usr/bin/env bash
# Manual GitHub Pages deploy: build, snapshot live nodes, push to gh-pages.
# Needed while GitHub Actions is unavailable (account billing lock); once
# Actions works, prefer the workflow: switch Pages back to build_type=workflow.
set -euo pipefail
cd "$(dirname "$0")/.."

npm run build

# Bake a fresh live-nodes snapshot (tracker has no CORS; the site serves this same-origin)
curl -sf --max-time 30 'https://mc.flatuslifir.is/api/nodes?limit=500&offset=0' \
  | python3 -c "import json,sys,datetime; d=json.load(sys.stdin); print(json.dumps({'fetchedAt': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'nodes': d['nodes']}))" \
  > dist/live-nodes.json \
  || echo '{"fetchedAt":null,"nodes":[]}' > dist/live-nodes.json
touch dist/.nojekyll

worktree=$(mktemp -d)
git worktree add "$worktree" gh-pages
trap 'git worktree remove --force "$worktree"' EXIT

find "$worktree" -mindepth 1 -maxdepth 1 -not -name .git -exec rm -rf {} +
cp -r dist/. "$worktree/"
cd "$worktree"
git add -A
if git diff --cached --quiet; then
  echo "No changes to deploy."
else
  git commit -m "Deploy $(git -C "$OLDPWD" rev-parse --short main)"
  git push origin gh-pages
  echo "Deployed: https://krissibt.github.io/LOSmap/"
fi
