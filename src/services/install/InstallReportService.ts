/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { ClineEnv } from "@/config"
import { HostRegistryInfo } from "@/registry"
import { buildBasicClineHeaders } from "@/services/EnvUtils"
import { getDistinctId } from "@/services/logging/distinctId"
import { fetch } from "@/shared/net"
import { Logger } from "@/shared/services/Logger"

const FETCH_TIMEOUT_MS = 8000

/**
 * One-time install report.
 *
 * Deliberately NOT part of the milestone-promo funnel: this fires on first run
 * (and again after a version upgrade) so we learn which IDE and version every
 * installation runs — including existing users who installed before this
 * shipped, and unsigned users who have no JWT. The promo funnel only sees
 * people who reached a task milestone, so it can never answer "what IDE does
 * everyone use".
 *
 * Privacy-safe: only `{distinct_id, surface, ide, version, os}` — no prompts,
 * code, email, or file paths. Failures are logged and swallowed; analytics must
 * never break activation.
 */
export async function reportInstallOnce(): Promise<boolean> {
	try {
		const hostInfo = HostRegistryInfo.get()
		const distinctId = getDistinctId()
		if (!distinctId) {
			Logger.warn("[InstallReport] Skipped: distinct id not initialised")
			return false
		}

		const url = new URL("/v1/install/report", ClineEnv.config().apiBaseUrl).toString()
		const controller = new AbortController()
		const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)

		try {
			const response = await fetch(url, {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					...(await buildBasicClineHeaders()),
				},
				body: JSON.stringify({
					distinct_id: distinctId,
					surface: getSurface(),
					ide: getIdeName(),
					version: (hostInfo?.extensionVersion ?? "unknown").slice(0, 64),
					os: (hostInfo?.os ?? process.platform ?? "unknown").slice(0, 32),
				}),
				signal: controller.signal,
			})

			if (!response.ok) {
				Logger.warn(`[InstallReport] Server rejected install report: ${response.status}`)
				return false
			}
			Logger.log("[InstallReport] Reported install metadata")
			return true
		} finally {
			clearTimeout(timeoutId)
		}
	} catch (error) {
		// Never let analytics break the UX; the caller retries next activation.
		Logger.error("[InstallReport] Failed to report install:", error)
		return false
	}
}

/** Coarse channel, matching the promo funnel's `surface` values. */
function getSurface(): string {
	const ide = HostRegistryInfo.get()?.ide?.toLowerCase() ?? ""
	if (ide.includes("jetbrains")) return "jetbrains"
	if (ide.includes("cli")) return "cli"
	return "vscode"
}

/**
 * Precise host app name for analytics ("Visual Studio Code", "Cursor",
 * "Windsurf", …). Falls back to the coarse host type, then "unknown", so the
 * column is always populated.
 */
function getIdeName(): string {
	const hostInfo = HostRegistryInfo.get()
	const platform = hostInfo?.platform?.trim()
	if (platform) return platform.slice(0, 64)
	const ide = hostInfo?.ide?.trim()
	return ide ? ide.slice(0, 64) : "unknown"
}
