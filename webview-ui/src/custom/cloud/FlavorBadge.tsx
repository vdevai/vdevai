/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { BUILD_FLAVOR, FLAVOR_ENDPOINTS, IS_DEV_BUILD } from "@shared/build/flavor"
import "./FlavorBadge.css"

/**
 * Marks a non-published build in the UI.
 *
 * Without a visible mark a dev build looks exactly like the shipped one — that
 * is how a test-mode payment (real receipt, no money moved, no entitlement)
 * could be mistaken for a production billing bug.
 */
export const FlavorBadge = () => {
	if (!IS_DEV_BUILD) return null
	const { cloudBaseUrl, paymentsMode } = FLAVOR_ENDPOINTS[BUILD_FLAVOR]
	return (
		<span className="vd-flavor-badge" title={`Dev build - ${cloudBaseUrl} (${paymentsMode} payments)`}>
			DEV · {paymentsMode} payments
		</span>
	)
}
