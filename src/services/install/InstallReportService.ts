/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { createHash } from "node:crypto"
import { resolveCloudBaseUrl } from "@/custom/brand"
import { CloudAuthManager } from "@/custom/cloud/CloudAuthManager"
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
export interface ReportInstallOptions {
	/**
	 * Account id to attribute the install to. When omitted the report resolves
	 * the signed-in user itself (see `resolveSignedInUserId`).
	 */
	userId?: string
	/**
	 * Send even if this (version, editor) pair was already reported. Used when a
	 * user signs in after the initial anonymous report, so the existing
	 * `install_events` row is stamped with `user_id` (server upserts by
	 * distinct_id and only fills `user_id` when supplied — never clears it).
	 */
	force?: boolean
}

export async function reportInstallOnce(options: ReportInstallOptions = {}): Promise<boolean> {
	try {
		const hostInfo = HostRegistryInfo.get()
		// Key by the *anonymous* install id so a single physical install always
		// maps to one row regardless of sign-in state (getDistinctId() flips to
		// the account id after login, which would create a duplicate row).
		const distinctId = getInstallDistinctId()
		if (!distinctId) {
			Logger.warn("[InstallReport] Skipped: distinct id not initialised")
			return false
		}

		// Attribute to the signed-in account when available so the dashboard can
		// report IDE mix for registered users, separate from anonymous installs.
		// anonymous installs simply omit it. No PII beyond the internal account uuid.
		const userId = options.userId?.trim() || (await resolveSignedInUserId())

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

/**
 * Per-editor anonymous install id.
 *
 * The raw machine id is shared by every VS Code–family editor on a machine
 * (VS Code, VSCodium, Cursor …), and so is `~/.vdevai/data/globalState.json`.
 * Keying the report by the bare machine id would make all editors on one
 * machine collapse onto a single `install_events` row (the server upserts by
 * distinct_id), so the dashboard could only ever show one IDE per device.
 * Hashing the machine id together with the resolved editor name gives each
 * IDE its own stable row while still mapping one physical install to one row.
 */
export function getInstallDistinctId(): string {
	const base = getAnonymousInstallId()
	if (!base) return ""
	const ide = getIdeName().toLowerCase()
	const input = `${base}::${ide}`
	return createHash("sha256").update(input).digest("hex")
}

/**
 * Signed-in account id (internal uuid), or undefined when logged out.
 *
 * Resolution order matters. The install report fires from `common.initialize()`
 * *before* the webview controller exists, so `AuthService` has not been
 * instantiated/restored yet — calling it there created a brand-new,
 * unauthenticated instance and every row came out with `user_id = null`, even
 * for signed-in users. The VdevAI Cloud session (anonymous device auth, the
 * primary sign-in for this product) keeps its profile in the VS Code memento;
 * `CloudAuthManager.peek()` is set once extension.ts initializes it, and reads
 * `getUserId()` purely from that cached profile (no network). When the very first
 * report still beats the manager, the row is stamped moments later by
 * `reportInstallOnSignIn` (called from the manager when it learns the id) and by
 * the next `/v1/me` refresh. `AuthService` (Cline JWT) stays as a fallback.
 */
export async function resolveSignedInUserId(): Promise<string | undefined> {
	// 1. VdevAI Cloud session (primary sign-in). The manager is created in
	//    extension.ts right after initialize(); when the report fires first it is
	//    not up yet, so fall through. `getUserId()` reads the cached profile only
	//    (no network).
	try {
		const uid = CloudAuthManager.peek()?.getUserId()?.trim()
		if (uid) return uid.slice(0, 128)
	} catch {
		// Manager not initialised yet — fall through.
	}

	// 2. Legacy Cline auth (controller-restored JWT): only available after the
	//    webview controller starts, so this is best-effort at launch.
	try {
		const authService = AuthService.getInstance()
		await authService.waitForAuthRestore()
		const uid = authService.getInfo()?.user?.uid?.trim()
		return uid ? uid.slice(0, 128) : undefined
	} catch {
		return undefined
	}
}

/**
 * Tracks the account id already attributed to this install's row so we only
 * re-send when it actually changes (sign-in / first `/v1/me` after launch),
 * avoiding a report on every `getState` refresh.
 */
let _lastAttributedUserId: string | undefined

/**
 * Re-report the install once a signed-in user id becomes known, so the existing
 * anonymous row (sent from `initialize()`, before login) is stamped with
 * `user_id`. Server upserts by distinct_id and only fills `user_id` when
 * supplied, so this is idempotent and never clears a prior attribution.
 *
 * Called from CloudAuthManager when it learns the account id (login or `/v1/me`
 * refresh). Sends only when the id differs from the last one we attributed.
 */
export async function reportInstallOnSignIn(userId?: string): Promise<void> {
	const id = userId?.trim()
	if (!id || id === _lastAttributedUserId) return
	_lastAttributedUserId = id
	try {
		await reportInstallOnce({ userId: id, force: true })
	} catch (error) {
		Logger.error("[InstallReport] Sign-in re-report failed:", error)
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
