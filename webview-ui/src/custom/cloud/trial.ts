/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { CloudUsage } from "@shared/proto/cline/cloud"

/** One display model for the one-time (never-resetting) trial ledger. */
export interface TrialSummary {
	enabled: boolean
	claimed: boolean
	granted: number
	remaining: number
	used: number
	/** Share of the grant already spent, clamped to 0–100. */
	percent: number
	dailyRemainingUsd: number
	contextCapTokens: number
}

type TrialUsage = Pick<
	CloudUsage,
	| "trialEnabled"
	| "trialClaimed"
	| "trialGrantedCredits"
	| "trialRemainingCredits"
	| "trialDailyRemainingUsd"
	| "trialContextCapTokens"
>

/**
 * Turns the proto trial ledger into the numbers every trial surface renders.
 *
 * Shared by Settings → Plan & Usage, the chat HUD and the account page so the
 * "10 free credits" can never show up in one place and read as 0 in another.
 * Returns `undefined` when the trial is not part of this account/plan.
 */
export function summarizeTrial(usage?: Partial<TrialUsage> | null): TrialSummary | undefined {
	if (!usage?.trialEnabled) {
		return undefined
	}
	const grantedRaw = Math.max(0, Number(usage.trialGrantedCredits ?? 0))
	const remaining = Math.max(0, Number(usage.trialRemainingCredits ?? 0))
	// Older API payloads only carried the remaining balance; never render
	// "0 / 0" for a trial the account actually holds.
	const granted = grantedRaw > 0 ? grantedRaw : remaining
	const used = Math.max(0, granted - remaining)
	const percent = granted > 0 ? Math.min(100, Math.max(0, Math.round((used / granted) * 100))) : 0
	return {
		enabled: true,
		claimed: Boolean(usage.trialClaimed),
		granted,
		remaining,
		used,
		percent,
		dailyRemainingUsd: Math.max(0, Number(usage.trialDailyRemainingUsd ?? 0)),
		contextCapTokens: Math.max(0, Number(usage.trialContextCapTokens ?? 0)),
	}
}

/** Credits label for chips: "10 credits" / "1 credit". */
export function trialCreditsLabel(trial: TrialSummary | undefined): string | undefined {
	if (!trial?.claimed || trial.remaining <= 0) {
		return undefined
	}
	return `${trial.remaining} credit${trial.remaining === 1 ? "" : "s"}`
}
