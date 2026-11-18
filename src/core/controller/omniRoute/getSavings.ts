/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */
import type { EmptyRequest } from "@shared/proto/cline/common"
import type { SavingsSummary } from "@shared/proto/cline/omniroute"
import { SavingsTracker } from "@/custom/savings/SavingsTracker"
import type { Controller } from ".."

/** Local token/cost savings rollup for the header badge. */
export async function getSavings(_c: Controller, _r: EmptyRequest): Promise<SavingsSummary> {
	const s = SavingsTracker.summaryOrZero()
	return {
		todayUsd: s.todayUsd,
		todayTokens: s.todayTokens,
		lifetimeUsd: s.lifetimeUsd,
		lifetimeTokens: s.lifetimeTokens,
		shareText: s.shareText,
	}
}
