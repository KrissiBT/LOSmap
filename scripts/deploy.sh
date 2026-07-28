#!/usr/bin/env bash
# Manual GitHub Pages deploy: build, snapshot live nodes, push to gh-pages.
# Needed while GitHub Actions is unavailable (account billing lock); once
# Actions works, prefer the workflow: switch Pages back to build_type=workflow.
set -euo pipefail
cd "$(dirname "$0")/.."

npm run build

# Bake a fresh live-nodes snapshot from every tracker (they send no CORS
# headers; the site serves this same-origin). A tracker that is down just
# drops out of the snapshot; each node is tagged with its source tracker.
python3 - > dist/live-nodes.json <<'PY' || echo '{"fetchedAt":null,"nodes":[]}' > dist/live-nodes.json
import json, datetime, urllib.request

trackers = ["mc.flatuslifir.is", "map.brkme.sh"]
nodes = []
for label in trackers:
    try:
        offset = 0
        while True:
            url = f"https://{label}/api/nodes?limit=500&offset={offset}"
            with urllib.request.urlopen(url, timeout=30) as r:
                d = json.load(r)
            page = d.get("nodes") or []
            for n in page:
                n["source"] = label
            nodes.extend(page)
            offset += 500
            total = d.get("total")
            if len(page) < 500 or not isinstance(total, int) or offset >= total:
                break
    except Exception as e:
        print(f"warning: snapshot fetch failed for {label}: {e}", file=__import__("sys").stderr)

now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
print(json.dumps({"fetchedAt": now, "nodes": nodes}))
PY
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
