/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

/**
 * Real-editor detection for VS Code–family hosts.
 *
 * VS Code forks (Cursor, Windsurf, VSCodium, Trae, code-server, …) are VS Code
 * extension hosts, so `vscode.env.appName` resolves to "Visual Studio Code" in
 * most of them and every fork would be indistinguishable in analytics. This
 * module resolves the *actual* editor using progressively more specific
 * signals, checked in order:
 *
 *   1. Environment variables that are unique to a fork or embed the binary path
 *      (`CURSOR_TRACE_ID`, `WINDSURF_*`, `TRAE_*`, and `VSCODE_GIT_ASKPASS_NODE`
 *      / `process.execPath`, whose path usually contains `codium`, `cursor`,
 *      `windsurf` or `trae`).
 *   2. `vscode.env.uriScheme` — the cleanest, lowest-false-positive signal,
 *      because each fork registers its own custom scheme (`cursor`,
 *      `vscodium`, `windsurf`, `trae`, `vscode`, `vscode-insiders`).
 *   3. `vscode.env.appName` as the final fallback.
 *
 * The result is a canonical human-readable editor name (e.g. "Visual Studio
 * Code", "Cursor", "WindSurf", "VSCodium", "Trae", "Google Antigravity")
 * suitable for display and for group-by analytics. Detection is pure and
 * side-effect free so it can be unit tested with injected inputs.
 */

import * as vscode from "vscode"

/** Canonical display names for the editors we can positively identify. */
export const KNOWN_EDITORS = {
	vscode: "Visual Studio Code",
	vscodeInsiders: "Visual Studio Code - Insiders",
	cursor: "Cursor",
	windsurf: "WindSurf",
	vscodium: "VSCodium",
	trae: "Trae",
	antigravity: "Google Antigravity",
} as const

export interface EditorDetectionInputs {
	/** Environment variables to inspect; defaults to `process.env`. */
	env?: Record<string, string | undefined>
	/** `vscode.env.uriScheme` value; defaults to the live VS Code value. */
	uriScheme?: string
	/** `vscode.env.appName` value; defaults to the live VS Code value. */
	appName?: string
	/** `process.execPath`; defaults to the live value. */
	execPath?: string
}

/**
 * Inspect a string (env value or executable path) for a fork fingerprint.
 * Returns the canonical name, or undefined when nothing matches.
 *
 * Ordered most-specific first so a path like
 * `/opt/Cursor.app/.../code-server` still resolves to Cursor.
 */
function matchFingerprint(value: string | undefined): string | undefined {
	if (!value) return undefined
	const lower = value.toLowerCase()
	// Order matters: check fork-specific tokens before the generic "code".
	if (lower.includes("antigravity")) return KNOWN_EDITORS.antigravity
	if (lower.includes("trae")) return KNOWN_EDITORS.trae
	if (lower.includes("windsurf")) return KNOWN_EDITORS.windsurf
	if (lower.includes("cursor")) return KNOWN_EDITORS.cursor
	if (lower.includes("codium")) return KNOWN_EDITORS.vscodium
	return undefined
}

/** Map a fork `uriScheme` to its canonical name. */
function matchUriScheme(uriScheme: string | undefined): string | undefined {
	if (!uriScheme) return undefined
	switch (uriScheme.trim().toLowerCase()) {
		case "cursor":
			return KNOWN_EDITORS.cursor
		case "windsurf":
			return KNOWN_EDITORS.windsurf
		case "vscodium":
			return KNOWN_EDITORS.vscodium
		case "trae":
			return KNOWN_EDITORS.trae
		case "antigravity":
			return KNOWN_EDITORS.antigravity
		case "vscode":
			return KNOWN_EDITORS.vscode
		case "vscode-insiders":
			return KNOWN_EDITORS.vscodeInsiders
		default:
			return undefined
	}
}

/**
 * Resolve the real editor name.
 *
 * Falls back to `appName` (and then "unknown") so the result is always a usable
 * display name. Never throws.
 */
export function detectEditorName(inputs: EditorDetectionInputs = {}): string {
	const env = inputs.env ?? (process.env as Record<string, string | undefined>)
	const uriScheme = inputs.uriScheme ?? safeGet(() => vscode.env.uriScheme)
	const appName = inputs.appName ?? safeGet(() => vscode.env.appName)
	const execPath = inputs.execPath ?? safeGet(() => process.execPath)

	// 1. Fork-specific environment variables (most specific first).
	//    `CURSOR_TRACE_ID` is set only inside Cursor; `WINDSURF_*`/`TRAE_*` are
	//    the equivalent markers for those forks.
	if (env.CURSOR_TRACE_ID) return KNOWN_EDITORS.cursor
	if (env.WINDSURF_SESSION_ID || env.WINDSURF_TRACE_ID || env.WINDSURF_EXTENSION_HOST) {
		return KNOWN_EDITORS.windsurf
	}
	if (env.TRAE_SESSION_ID || env.TRAE_TRACE_ID) return KNOWN_EDITORS.trae

	// 1b. Executable / git-askpass path often contains the fork binary name.
	const fromPath = matchFingerprint(env.VSCODE_GIT_ASKPASS_NODE) ?? matchFingerprint(execPath) ?? matchFingerprint(appName)
	if (fromPath) return fromPath

	// 2. Custom URI scheme (cleanest low-false-positive signal).
	const fromScheme = matchUriScheme(uriScheme)
	if (fromScheme) return fromScheme

	// 3. App name fallback (fork may already have overridden it).
	const trimmedAppName = appName?.trim()
	if (trimmedAppName) return trimmedAppName

	return "unknown"
}

/** Read a value that may throw (e.g. before the vscode module is ready). */
function safeGet<T>(fn: () => T | undefined): T | undefined {
	try {
		return fn()
	} catch {
		return undefined
	}
}
