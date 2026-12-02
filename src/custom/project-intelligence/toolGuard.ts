/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { CLINE_MCP_TOOL_IDENTIFIER } from "@shared/mcp"
import { ClineDefaultTool } from "@shared/tools"
import { isProjectIntelligenceInitTask } from "./updates"

/**
 * Tools that can mutate the workspace, spawn another writable task, or run an
 * external tool with side effects. `/init-pi` is a read-only indexing task; the
 * prompt alone is not enough, so these are blocked centrally in ToolExecutor.
 */
export const PI_FORBIDDEN_TOOLS: ReadonlySet<string> = new Set<string>([
	ClineDefaultTool.BASH,
	ClineDefaultTool.FILE_NEW,
	ClineDefaultTool.FILE_EDIT,
	ClineDefaultTool.APPLY_PATCH,
	ClineDefaultTool.NEW_RULE,
	ClineDefaultTool.MCP_USE,
	ClineDefaultTool.USE_SKILL,
	ClineDefaultTool.USE_SUBAGENTS,
	ClineDefaultTool.NEW_TASK,
])

export function isProjectIntelligenceForbiddenTool(toolName: string): boolean {
	return PI_FORBIDDEN_TOOLS.has(toolName) || toolName.includes(CLINE_MCP_TOOL_IDENTIFIER)
}

export function projectIntelligenceToolError(toolName: string): string {
	return `Tool '${toolName}' is disabled while indexing Project Intelligence. The indexing task is read-only: use list_files (depth 1) and read_file only, then call attempt_completion with the <pi_init> block.`
}

/**
 * Releases the read-only guard once the indexing turn reaches completion.
 *
 * The guard lives on `TaskState`, and a task can continue after
 * `attempt_completion` when the user sends follow-up feedback in the same
 * chat. Keeping the flag set forever made every later tool call look like it
 * was still indexing, so mutating tools and commands stayed disabled.
 */
export function finishProjectIntelligenceIndexing(
	taskState: { projectIntelligenceIndexing: boolean },
	firstTaskText: string | undefined,
): void {
	if (isProjectIntelligenceInitTask(firstTaskText)) {
		taskState.projectIntelligenceIndexing = false
	}
}
