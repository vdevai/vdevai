/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { tpmFor } from "./capabilities"
import { testProviderKey } from "./providerKeyTest"
import { keyHelpUrl, probeProvider } from "./providerProbe"

export interface DiagnosticRow {
	provider: string
	label: string
	auth: string
	balance: string
	tools: string
	cap: string
	verdict: "ready" | "free-models-only" | "rate-limited" | "no-credits" | "unverified" | "invalid"
	hint?: string
}

export interface DiagnosticReport {
	generatedAt: string
	rows: DiagnosticRow[]
	ok: number
	problems: number
}

const TOOL_VERDICTS = new Set(["ready", "free-models-only", "rate-limited"])

/**
 * Read-only conformance check for every key in the user's pool.
 *
 * Runs the same generic probe + tool ladder used by "Save & Test", so users can
 * validate providers we ship but they have not configured yet — and support can
 * ask for the pasted report instead of guessing.
 */
export async function runPoolDiagnostics(
	keys: Array<{ provider: string; label?: string; key: string; baseUrl?: string; model?: string }>,
): Promise<DiagnosticReport> {
	const rows: DiagnosticRow[] = []

	for (const entry of keys) {
		const provider = entry.provider
		const probe = await probeProvider(provider, entry.key, entry.baseUrl)
		const test = await testProviderKey(entry.key, provider, { baseUrl: entry.baseUrl, model: entry.model })
		const cap = tpmFor(provider)

		let verdict: DiagnosticRow["verdict"] = "ready"
		if (probe.status === 401 || probe.status === 403) verdict = "invalid"
		else if (probe.exhausted || /402|insufficient|limit exceeded/i.test(test.message)) {
			verdict = test.toolSupport ? "free-models-only" : "no-credits"
		} else if (!test.ok) {
			// Auth is fine but the tool probe did not complete (timeout, 429, 5xx):
			// that is "unverified", not "invalid".
			verdict = /timed out|rate limit|temporarily|busy|429|50[234]/i.test(test.message) ? "rate-limited" : "unverified"
		} else if (!test.toolSupport) verdict = "unverified"
		else verdict = "ready"

		rows.push({
			provider,
			label: entry.label && entry.label !== provider ? entry.label : "",
			auth: probe.ok ? `✓ ${probe.status}` : `✗ ${probe.status || "unreachable"}`,
			balance: probe.balance ?? (probe.ok ? "not reported" : "—"),
			tools: test.toolSupport ? `✓ ${test.model}` : test.ok ? "— (not verified)" : `✗ ${test.message.slice(0, 80)}`,
			// Explicit locale: default grouping produced 10,00,000 on some systems.
			cap: cap ? `${cap.toLocaleString("en-US")} TPM` : "unknown",
			verdict,
			hint:
				verdict === "invalid" || verdict === "no-credits"
					? keyHelpUrl(provider)
					: verdict === "unverified"
						? "auth OK — tool check inconclusive, retry diagnostics later"
						: undefined,
		})
	}

	return {
		generatedAt: new Date().toISOString(),
		rows,
		ok: rows.filter((r) => TOOL_VERDICTS.has(r.verdict)).length,
		problems: rows.filter((r) => !TOOL_VERDICTS.has(r.verdict)).length,
	}
}

/** Plain-text rendering for the output channel / issue reports. */
export function formatDiagnosticReport(report: DiagnosticReport): string {
	const lines = [
		`VdevAI pool diagnostics — ${report.generatedAt}`,
		`${report.rows.length} key(s) · ${report.ok} usable · ${report.problems} with problems`,
		"",
	]
	for (const row of report.rows) {
		lines.push(row.label ? `${row.provider} (${row.label})` : row.provider)
		lines.push(`  auth      ${row.auth}`)
		lines.push(`  balance   ${row.balance}`)
		lines.push(`  tools     ${row.tools}`)
		lines.push(`  cap       ${row.cap}`)
		lines.push(`  verdict   ${row.verdict}${row.hint ? ` · ${row.hint}` : ""}`)
		lines.push("")
	}
	return lines.join("\n")
}
