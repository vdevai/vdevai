/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { ApiKeyPool, OmniRouteStatus, LicenseState as ProtoLicenseState } from "@shared/proto/cline/omniroute"
import { LICENSING } from "@/custom/brand"
import { LicenseManager } from "@/custom/licensing/LicenseManager"

/** Pool status shown in the sidebar (no external process anymore). */
export function currentStatus(): OmniRouteStatus {
	const view = LicenseManager.peek()?.getPoolView()
	const count = view?.keys.length ?? 0
	return {
		status: count > 0 ? "running" : "stopped",
		port: 0,
		baseUrl: count > 0 ? `${count} key${count === 1 ? "" : "s"} ready` : "no keys configured",
		external: false,
		lastError: count === 0 ? "Chat-only mode: add a provider key to enable agent tasks" : undefined,
	}
}

/** Redacted key pool (never leaks raw keys to the webview). */
export function poolView(): ApiKeyPool {
	const view = LicenseManager.peek()?.getPoolView()
	return {
		keys: (view?.keys ?? []).map((entry) => ({
			id: entry.id,
			provider: entry.provider,
			label: entry.label,
			maskedKey: entry.maskedKey,
			order: entry.order,
			baseUrl: entry.baseUrl,
			model: entry.model,
		})),
		maxApiKeys: view?.maxApiKeys ?? LICENSING.freeTierMaxApiKeys,
	}
}

/** Proto-shaped license state (free when the manager is not initialized). */
export function licenseView(): ProtoLicenseState {
	const state = LicenseManager.peek()?.getState()
	return {
		tier: state?.tier ?? "free",
		valid: state?.valid ?? false,
		expiresAt: state?.expiresAt,
		email: state?.email,
		maxApiKeys: state?.maxApiKeys ?? LICENSING.freeTierMaxApiKeys,
	}
}
