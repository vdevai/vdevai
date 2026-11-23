# Project Intelligence

Project Intelligence is a repository-scoped memory for VdevAI. It stores what matters about your codebase in three small Markdown files inside `.project-ai/` at the workspace root, so every new task starts already knowing your stack, conventions and progress — without re-reading the repository.

It is **on by default and identical on every plan** (Free, Starter, Pro, Max).

---

## Why it exists

An AI coding agent normally re-discovers a project on every task: list folders, open manifests, read the README, open entry points. Those discovery turns are the most expensive part of a task — each one is a full request, and the codebase facts end up in the conversation instead of in your repository.

Project Intelligence moves those facts into a tiny, committed snapshot and injects them **once**, so:

- fewer discovery turns per task (lower cost, more turns before you hit any limit),
- a prompt prefix that stays identical between turns (prompt caching keeps working),
- knowledge that survives across tasks, restarts and teammates.

---

## File structure and budgets

| File | Contents | Hard cap |
|---|---|---|
| `.project-ai/overview.md` | Stack, framework versions, folder map, build/lint/test commands, entry points | 2,000 chars |
| `.project-ai/patterns.md` | Architecture, state/API/database conventions, error handling, gotchas | 2,500 chars |
| `.project-ai/progress.md` | Active work, recently completed milestones, next steps | 1,500 chars, max 20 bullets |

The injected block is capped at **6,000 characters (~1.5k tokens)** in total. When a pooled free key with a tight per-minute cap is in use (for example Groq's free tier), the budget drops to **2,000 characters** automatically, and the indexing task itself receives a **1,200-character** snapshot so it fits alongside its own instructions.

`progress.md` is a rolling log: new entries are prepended, duplicates are removed, and older entries are trimmed when the file exceeds its cap.

---

## Initializing

You have three entry points:

1. **The `PI` badge** in the chat input bar → *Initialize* (or *Refresh index* once it exists).
2. **The inline banner** shown above the input for an existing repository that has no `.project-ai/` folder yet. Nothing runs automatically on folder open; indexing starts only when you click **Initialize**.
3. **`/init-pi`** typed into the chat input.

Initialization is cheap by design:

- First, a deterministic **local skeleton** is written from `package.json`, `pyproject.toml`, `Cargo.toml`, `go.mod`, the top-level folder list, detected commands and entry points. This costs **zero tokens** and gives you a usable snapshot immediately.
- Then a single **read-only indexing task** inspects the tree, manifests, README and a few entry points and returns all three files in one structured response. The extension caps and writes them atomically — no file-approval prompts, no half-written folder. Shell commands are refused during this task (so a recursive listing cannot blow a free-tier token budget); the model is steered to `list_files` and `read_file`.


---

## How injection works

- On the **first request** of a task the extension reads `.project-ai/` locally and prepends one `<project_intelligence>` block to the user content.
- On the **first request after compaction** the refreshed snapshot is injected once more (the previous copy was in the truncated history).
- It is never added to the static system prompt and never re-read mid-task. That is what keeps the prompt prefix byte-identical from turn 2 onward, which is what makes prompt caching effective.
- Resumed tasks are not re-injected: their history already contains the snapshot.

The block also carries a one-line maintenance note, so the model knows to report what it learned when it finishes.

---

## How updates work (no extra AI turns)

VdevAI never starts a standalone "update the memory" request. Updates are merged locally by the extension at boundaries that already exist:

| Boundary | What is merged |
|---|---|
| Task completion | Optional `<pi_update>` block in the `attempt_completion` result: `milestones`, `decisions`, `patterns`, `next`. Stripped from the result before it is shown. |
| Task completion (fallback) | `task_progress` checklist, touched files, task title — used when the model did not emit the block. |
| Before context compaction (summarize, `/compact`, or automatic truncation) | Milestones and next steps parsed from the summary that was already produced. |

Decision and pattern updates go to `patterns.md`; milestones and next steps go to `progress.md` with an ISO date. Duplicates are ignored, and caps are enforced on every write.

---

## Privacy and storage

- `.project-ai/` lives in **your repository**. Commit it to share with your team, or add it to `.gitignore` to keep it local.
- Chat transcripts are **not** written into `.project-ai/`; they stay in workspace-scoped extension storage.
- Global user rules stay in the global VdevAI configuration.
- Nothing is uploaded: the snapshot is read and written on your machine, and only travels as part of the model request you already make with your own keys.

---

## Turning it off

- Toggle **Settings → Features → Project Intelligence**, or use *Turn off* in the `PI` badge menu.
- Deleting `.project-ai/` fully reverts behaviour; the extension never recreates it implicitly.

---

## FAQ

**Does it cost extra AI calls?**
No. The folder is read locally when a task starts, and updates are merged locally when tasks finish or before compaction.

**Will it bloat my prompts?**
No. The block is capped at 6,000 characters (2,000 on tight free-tier caps) and only on the first turn and after compaction.

**What if the model produces a malformed update block?**
The parser tolerates partial and malformed output, and falls back to the task checklist and touched files. A bad block can never block task completion.

**Does it work with a free BYOK key?**
Yes. Behaviour is identical; only the injected budget shrinks so it fits tight per-minute caps.

**What if my keys are rate-limited during initialization?**
The local skeleton is written *before* the indexing task starts, so your repository is already covered (`PI: Active`). Use *Refresh index* later, when a key is available, to enrich it.

**Why did initialization look like a normal task?**
It is one normal, read-only task started as `/init-pi`, so provider rotation, retries and approvals behave exactly like any other task.

**Can I edit the files by hand?**
Yes — they are plain Markdown. Keep them under their caps, or let the extension trim them on the next write.

**Does it work in multi-root workspaces?**
The primary workspace root is used.

Refresh keeps every fact that is still true and only corrects or adds.

The one-click button starts the task as `/init-pi`, so the chat shows a single short line instead of the full instruction block. If every provider key is rate-limited or unavailable while the indexing task runs, the locally generated skeleton stays in place, the badge shows **PI: Active**, and you can retry later with *Refresh index*.
