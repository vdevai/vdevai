/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

/**
 * User-facing VdevAI Credits. The API keeps USD as the internal quota unit;
 * Pro's monthly allowance maps to 1,000 credits.
 */
export const CREDIT_USD = 2.84 / 1000

export const ADDON_CREDITS: Record<number, number> = {
	5: 600,
	10: 1250,
	15: 1950,
	20: 2600,
}

const TOPUP_CREDITS_BY_USD: Record<string, number> = {
	"1.72": 600,
	"3.6": 1250,
	"5.48": 1950,
	"7.36": 2600,
}

export function creditsFromUsd(usd: number | undefined | null): number {
	if (!usd || !Number.isFinite(usd) || usd <= 0) {
		return 0
	}
	return Math.round(usd / CREDIT_USD)
}

export function addonCredits(grossUsd: number): number {
	return ADDON_CREDITS[grossUsd] ?? creditsFromUsd(grossUsd)
}

/** Exact pack values where possible, proportional otherwise. */
export function creditsForTopupUsd(usd: number | undefined | null): number {
	if (!usd || usd <= 0) {
		return 0
	}
	return TOPUP_CREDITS_BY_USD[String(Number(usd.toFixed(2)))] ?? creditsFromUsd(usd)
}

export function formatCredits(value: number | undefined | null): string {
	return new Intl.NumberFormat("en-US").format(Math.max(0, Math.round(Number(value ?? 0))))
}
