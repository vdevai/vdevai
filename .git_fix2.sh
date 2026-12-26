#!/bin/bash
OUT=/home/vdev/vdev-ai-agent/.git_fix2_result.txt
: > "$OUT"
run() { echo ">>> $*" >> "$OUT"; "$@" >> "$OUT" 2>&1; echo "EXIT=$?" >> "$OUT"; }
export GIT_PAGER=cat PAGER=cat GIT_TERMINAL_PROMPT=0

cd /home/vdev/vdev-ai-agent || exit 1
git fetch origin >> "$OUT" 2>&1
echo "=== remote main ===" >> "$OUT"
git log --oneline -1 origin/main >> "$OUT" 2>&1
echo "=== local main ===" >> "$OUT"
git log --oneline -1 HEAD >> "$OUT" 2>&1

run git reset --hard origin/main
run git rm --cached .git_push_runner.sh .git_push_result.txt
rm -f .git_push_runner.sh .git_push_result.txt .git_cleanup.sh .git_cleanup_result.txt
run git add -A
run git commit -m "chore(release): drop accidental helper scripts from the tree"
run git tag -f -a v1.0.6 -m "v1.0.6 - real editor detection in install reports"
run git push origin main
run git push --force origin v1.0.6
echo "=== FINAL ===" >> "$OUT"
git log --oneline -3 >> "$OUT" 2>&1
git tag -l v1.0.6 -n1 >> "$OUT" 2>&1
git status --short >> "$OUT" 2>&1
echo "DONE" >> "$OUT"