/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { PI_FILE_BUDGETS, PI_INIT_MARKER } from "./constants"

/**
 * Prompt for the single, read-only indexing task (also used by `/init-pi`).
 *
 * The task returns all three files in one `<pi_init>` block so the extension can
 * budget-cap and write them atomically: no `write_to_file` approval prompts, and
 * no chance of leaving `.project-ai/` half-written.
 */
export function buildProjectIntelligenceInitPrompt(): string {
	return `${PI_INIT_MARKER}
Create or refresh this repository's Project Intelligence notes. If notes are already in your context, keep every fact that is still true, correct what changed and add what is missing; otherwise start from the repository itself.

Rules:
- Read only. Do not write files. Do not run terminal commands, installs, builds or tests. Never call execute_command.
- Use list_files (depth 1) and read_file only.
- Never include API keys, secrets, env values, customer data or long code snippets.
- Aim for <= 10 file reads.

The layout and commands are already summarised in your context. Read the dependency manifests, the README and 2-4 representative source files.

Then call attempt_completion once, with only this structure in the result parameter:

<pi_init>
<overview>
# Overview
- Stack: languages, frameworks, runtime versions
- Layout: 5-10 folder bullets with one-line purpose
- Commands: install, build, lint, test, typecheck (exact commands)
- Entry points: file paths
</overview>
<patterns>
# Patterns
## Architecture
- layers, data flow, key modules
## Conventions
- naming, state/data access, error handling, testing patterns
## Gotchas
- build quirks, generated files, places that must not be edited
</patterns>
<progress>
# Progress
- Current work in progress (or "No active work")
- Next steps worth knowing before the next task
</progress>
</pi_init>

Budgets (enforced by the extension): overview <= ${PI_FILE_BUDGETS.overview}, patterns <= ${PI_FILE_BUDGETS.patterns}, progress <= ${PI_FILE_BUDGETS.progress} characters. Terse factual bullets only. End with a one-line summary; do not print the block twice.`
}
