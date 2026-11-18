/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

/**
 * Canonical tool names (must match `ClineDefaultTool` in `src/shared/tools.ts`).
 * Duplicated as literals on purpose so this module stays dependency-free and
 * testable without pulling the whole tool registry.
 */
const WRITE_TO_FILE = "write_to_file"
const READ_FILE = "read_file"
const EXECUTE_COMMAND = "execute_command"
const LIST_FILES = "list_files"

/**
 * Tool-name aliases commonly emitted by models that were trained on other agent
 * harnesses (Claude Code, Cursor, Aider, custom scaffolds).
 *
 * Why this exists: a model that does not support native (structured) tool calls
 * still often writes `<write_file>…</write_file>` or `<create_file>…`. Upstream
 * only recognises its own canonical tags, so those blocks were treated as plain
 * text: nothing executed, and the agent looped until the mistake limit, burning
 * tokens. Normalising the aliases means such routes can drive the agent through
 * the XML protocol instead of failing silently.
 *
 * Only unambiguous aliases are listed; anything with a different parameter
 * schema (e.g. `edit_file` with old/new strings) is intentionally excluded so we
 * never "successfully" run a tool with the wrong arguments.
 */
const TOOL_ALIASES: Record<string, string> = {
	// write_to_file
	write_file: WRITE_TO_FILE,
	create_file: WRITE_TO_FILE,
	save_file: WRITE_TO_FILE,
	create: WRITE_TO_FILE,
	// read_file
	view_file: READ_FILE,
	open_file: READ_FILE,
	cat: READ_FILE,
	// execute_command
	run_command: EXECUTE_COMMAND,
	bash: EXECUTE_COMMAND,
	shell: EXECUTE_COMMAND,
	run_terminal_cmd: EXECUTE_COMMAND,
	terminal: EXECUTE_COMMAND,
	// list_files
	list_dir: LIST_FILES,
	list_directory: LIST_FILES,
	ls: LIST_FILES,
}

/** Aliases whose parameter name differs from the canonical one. */
const PARAM_ALIASES: Record<string, string> = {
	cmd: "command",
	commandline: "command",
}

/**
 * Rewrites known non-canonical tool tags (open and close) to the canonical
 * names the parser understands. Unknown tags are left untouched.
 */
export function normalizeToolAliases(message: string): string {
	if (!message.includes("<")) {
		return message
	}
	let out = message
	for (const [alias, canonical] of Object.entries(TOOL_ALIASES)) {
		if (!out.includes(alias)) {
			continue
		}
		out = out.split(`<${alias}>`).join(`<${canonical}>`).split(`</${alias}>`).join(`</${canonical}>`)
	}
	for (const [alias, canonical] of Object.entries(PARAM_ALIASES)) {
		if (!out.includes(`<${alias}>`)) {
			continue
		}
		out = out.split(`<${alias}>`).join(`<${canonical}>`).split(`</${alias}>`).join(`</${canonical}>`)
	}
	return out
}
