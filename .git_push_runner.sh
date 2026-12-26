#!/bin/bash
# Runs both repo commits/tags/pushes and writes outcome to the workspace so it can be read reliably.
OUT=/home/vdev/vdev-ai-agent/.git_push_result.txt
: > "$OUT"
run() { echo ">>> $*" >> "$OUT"; "$@" >> "$OUT" 2>&1; echo "EXIT=$?" >> "$OUT"; }
export GIT_PAGER=cat PAGER=cat GIT_TERMINAL_PROMPT=0

cd /home/vdev/vdev-ai-agent || exit 1
run git add -A
run git commit -m "release: v1.0.6 - real editor detection in install reports"
if ! git rev-parse -q --verify refs/tags/v1.0.6 >/dev/null; then
  run git tag -a v1.0.6 -m "v1.0.6 - real editor detection in install reports"
fi
run git push origin main
run git push origin v1.0.6

cd /home/vdev/vdevai-cloud || exit 1
run git add -A
git diff --cached --quiet || run git commit -m "feat(admin): per-user IDE, real-IDE install report, ops/backup updates"
run git push origin main

echo "=== SUMMARY ===" >> "$OUT"
echo "agent: $(cd /home/vdev/vdev-ai-agent && git log --oneline -1)" >> "$OUT"
echo "agent-tag: $(cd /home/vdev/vdev-ai-agent && git describe --tags --exact-match 2>/dev/null)" >> "$OUT"
echo "cloud: $(cd /home/vdev/vdevai-cloud && git log --oneline -1)" >> "$OUT"
echo "DONE" >> "$OUT"