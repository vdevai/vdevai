/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { strict as assert } from "assert"
import { describe, it } from "mocha"
import { detectEditorName, KNOWN_EDITORS } from "../vscodeEditor"

describe("VSCode editor detection", () => {
	it("detects Cursor via CURSOR_TRACE_ID", () => {
		assert.equal(detectEditorName({ env: { CURSOR_TRACE_ID: "abc" }, appName: "Visual Studio Code" }), KNOWN_EDITORS.cursor)
	})

	it("detects WindSurf via WINDSURF_* env vars", () => {
		assert.equal(detectEditorName({ env: { WINDSURF_SESSION_ID: "x" } }), KNOWN_EDITORS.windsurf)
		assert.equal(detectEditorName({ env: { WINDSURF_TRACE_ID: "x" } }), KNOWN_EDITORS.windsurf)
		assert.equal(detectEditorName({ env: { WINDSURF_EXTENSION_HOST: "1" } }), KNOWN_EDITORS.windsurf)
	})

	it("detects Trae via TRAE_* env vars", () => {
		assert.equal(detectEditorName({ env: { TRAE_SESSION_ID: "x" } }), KNOWN_EDITORS.trae)
		assert.equal(detectEditorName({ env: { TRAE_TRACE_ID: "x" } }), KNOWN_EDITORS.trae)
	})

	it("detects forks from VSCODE_GIT_ASKPASS_NODE / execPath fingerprints", () => {
		assert.equal(detectEditorName({ env: { VSCODE_GIT_ASKPASS_NODE: "/opt/Cursor.app/bin/helper" } }), KNOWN_EDITORS.cursor)
		assert.equal(
			detectEditorName({ env: {}, execPath: "/usr/share/codium/codium", appName: "Visual Studio Code" }),
			KNOWN_EDITORS.vscodium,
		)
		assert.equal(
			detectEditorName({ env: {}, execPath: "/Applications/Windsurf.app/Contents/MacOS/Windsurf" }),
			KNOWN_EDITORS.windsurf,
		)
		assert.equal(detectEditorName({ env: {}, execPath: "/opt/trae/trae" }), KNOWN_EDITORS.trae)
	})

	it("fingerprint matching prefers more specific tokens", () => {
		// A path containing both "cursor" and "code" resolves to Cursor.
		assert.equal(
			detectEditorName({ env: {}, execPath: "/Applications/Cursor.app/Contents/MacOS/Code" }),
			KNOWN_EDITORS.cursor,
		)
	})

	it("detects forks via uriScheme when env is absent", () => {
		assert.equal(detectEditorName({ env: {}, uriScheme: "cursor" }), KNOWN_EDITORS.cursor)
		assert.equal(detectEditorName({ env: {}, uriScheme: "windsurf" }), KNOWN_EDITORS.windsurf)
		assert.equal(detectEditorName({ env: {}, uriScheme: "vscodium" }), KNOWN_EDITORS.vscodium)
		assert.equal(detectEditorName({ env: {}, uriScheme: "trae" }), KNOWN_EDITORS.trae)
		assert.equal(detectEditorName({ env: {}, uriScheme: "antigravity" }), KNOWN_EDITORS.antigravity)
		assert.equal(detectEditorName({ env: {}, uriScheme: "vscode" }), KNOWN_EDITORS.vscode)
		assert.equal(detectEditorName({ env: {}, uriScheme: "vscode-insiders" }), KNOWN_EDITORS.vscodeInsiders)
	})

	it("falls back to appName when no fork signal is present", () => {
		assert.equal(detectEditorName({ env: {}, uriScheme: "vscode", appName: "Visual Studio Code" }), KNOWN_EDITORS.vscode)
		assert.equal(detectEditorName({ env: {}, uriScheme: "unknown-scheme", appName: "Some Editor" }), "Some Editor")
	})

	it("returns 'unknown' when nothing is available", () => {
		// Empty-string appName forces the absence of every signal (an explicit
		// `undefined` would fall through to the live `vscode.env` value).
		assert.equal(detectEditorName({ env: {}, uriScheme: "", appName: "", execPath: "" }), "unknown")
	})

	it("is case-insensitive for uriScheme and fingerprints", () => {
		assert.equal(detectEditorName({ env: {}, uriScheme: "CURSOR" }), KNOWN_EDITORS.cursor)
		assert.equal(detectEditorName({ env: { VSCODE_GIT_ASKPASS_NODE: "/opt/cursor/helper" } }), KNOWN_EDITORS.cursor)
	})

	it("does not false-positive on a plain VS Code path", () => {
		assert.equal(
			detectEditorName({
				env: { VSCODE_GIT_ASKPASS_NODE: "/usr/share/code/code" },
				execPath: "/usr/share/code/code",
				uriScheme: "vscode",
				appName: "Visual Studio Code",
			}),
			KNOWN_EDITORS.vscode,
		)
	})
})
