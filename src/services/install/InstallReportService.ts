/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { resolveCloudBaseUrl } from "@/custom/brand"
import { HostRegistryInfo } from "@/registry"
import { AuthService } from "@/services/auth/AuthService"
import { buildBasicClineHeaders } from "@/services/EnvUtils"
import { getAnonymousInstallId } from "@/services/logging/distinctId"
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
		// Key by the *anonymous* install id so a single physical install always
		// maps to one row regardless of sign-in state (getDistinctId() flips to
		// the account id after login, which would create a duplicate row).
		const distinctId = getAnonymousInstallId()
		if (!distinctId) {
			Logger.warn("[InstallReport] Skipped: distinct id not initialised")
			return false
		}

		// Attribute to the signed-in account when available so the dashboard can
		// report IDE mix for registered users, separate from anonymous installs.
		// anonymous installs simply omit it. No PII beyond the internal account uuid.
		const userId = await getSignedInUserId()

		// Use the flavor-resolved Cloud base URL (e.g. https://api.vdevai.com
		// for prod). `ClineEnv.config().apiBaseUrl` is intentionally empty in
		// VdevAI's local-only endpoint config, which made `new URL(...)` throw and
		// the report never reach the backend, leaving the dashboard empty.
		const url = new URL("/v1/install/report", resolveCloudBaseUrl()).toString()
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
					user_id: userId,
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

/** Signed-in account id (internal uuid), or undefined when logged out. */
async function getSignedInUserId(): Promise<string | undefined> {
	try {
		const authService = AuthService.getInstance()
		// On launch the install report can fire before the controller's async
		// auth restore finishes; awaiting it ensures a signed-in user is
		// attributed instead of being recorded as anonymous.
		await authService.waitForAuthRestore()
		const user = authService.getInfo()?.user
		const uid = user?.uid?.trim()
		return uid ? uid.slice(0, 128) : undefined
	} catch {
		// Auth not initialised yet (e.g. CLI init path) — treat as anonymous.
		return undefined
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
