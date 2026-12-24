/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { MilestonePromoAction } from "@shared/cline/milestonePromo"
import { MILESTONE_PROMO_ACTIONS } from "@shared/cline/milestonePromo"
import { resolveCloudBaseUrl } from "@/custom/brand"
import { HostRegistryInfo } from "@/registry"
import { buildBasicClineHeaders } from "@/services/EnvUtils"
import { fetch } from "@/shared/net"
import { Logger } from "@/shared/services/Logger"

const FETCH_TIMEOUT_MS = 8000

/**
 * Fixed sentinel banner id used to route milestone-promo events through the
 * existing `trackBannerEvent` RPC (avoids a proto regeneration). Format of the
 * event_type field: `${action}:${milestone}`, e.g. `shown:5`.
 */
export const MILESTONE_PROMO_BANNER_ID = "milestone-promo"

/** Parse `eventType` from the trackBannerEvent RPC into a promo event, or null. */
export function parsePromoEventType(eventType: string): { action: MilestonePromoAction; milestone: number } | null {
	const [rawAction, rawMilestone] = eventType.split(":")
	if (!rawAction || !rawMilestone) return null
	const action = rawAction.trim() as MilestonePromoAction
	if (!(MILESTONE_PROMO_ACTIONS as readonly string[]).includes(action)) return null
	const milestone = Number(rawMilestone)
	if (!Number.isInteger(milestone) || milestone <= 0 || milestone > 10_000) return null
	return { action, milestone }
}

/**
 * Posts a privacy-safe milestone-promo event to the cloud so unsigned users are
 * counted too (keyed by the existing anonymous `distinctId`). Only
 * `{distinct_id, milestone, action, version, surface, ide}` is sent â€” no prompts
 * or code. `surface` is the coarse channel (vscode/jetbrains/cli) and `ide` is
 * the precise host app name (e.g. "Visual Studio Code", "Cursor") so the admin
 * dashboard can show which IDE unsigned users actually run.
 */
export async function sendMilestonePromoEvent(
	distinctId: string,
	milestone: number,
	action: MilestonePromoAction,
): Promise<void> {
	try {
		const hostInfo = HostRegistryInfo.get()
		const version = hostInfo?.extensionVersion ?? "unknown"
		const surface = getSurface()
		const ide = getIdeName()

		// Use the flavor-resolved Cloud base URL (e.g. https://api.vdevai.com for
		// prod); `ClineEnv.config().apiBaseUrl` is empty in the local-only endpoint
		// config, which made `new URL(...)` throw and events never reach the cloud.
		const url = new URL("/v1/promo/events", resolveCloudBaseUrl()).toString()
		const controller = new AbortController()
		const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)

		await fetch(url, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				...(await buildBasicClineHeaders()),
			},
			body: JSON.stringify({
				distinct_id: distinctId,
				milestone,
				action,
				version,
				surface,
				ide,
			}),
			signal: controller.signal,
		})

		clearTimeout(timeoutId)
		Logger.log(`[MilestonePromo] Sent ${action} for milestone ${milestone}`)
	} catch (error) {
		// Never let analytics break the UX.
		Logger.error("[MilestonePromo] Failed to send promo event:", error)
	}
}

function getSurface(): string {
	const ide = HostRegistryInfo.get()?.ide?.toLowerCase() ?? ""
	if (ide.includes("jetbrains")) return "jetbrains"
	if (ide.includes("cli")) return "cli"
	return "vscode"
}

/**
 * Precise IDE name for analytics: VS Code reports a stable app name via
 * `HostInfo.platform` ("Visual Studio Code", "Cursor", "Windsurf", â€¦). We fall
 * back to the coarse cline type and finally "unknown" so the field is always
 * populated.
 */
function getIdeName(): string {
	const hostInfo = HostRegistryInfo.get()
	const platform = hostInfo?.platform?.trim()
	if (platform) return platform.slice(0, 64)
	const ide = hostInfo?.ide?.trim()
	return ide ? ide.slice(0, 64) : "unknown"
}
