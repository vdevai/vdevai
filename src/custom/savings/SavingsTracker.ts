/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type * as vscode from "vscode"
import { BRAND, SAVINGS } from "@/custom/brand"
import { Logger } from "@/shared/services/Logger"

interface SavingsRecord {
	/** ISO date (UTC) of the rollup. */
	day: string
	todayUsd: number
	todayTokens: number
	lifetimeUsd: number
	lifetimeTokens: number
}

export interface SavingsSummary {
	todayUsd: number
	todayTokens: number
	lifetimeUsd: number
	lifetimeTokens: number
	shareText: string
}

const EMPTY: SavingsRecord = { day: "", todayUsd: 0, todayTokens: 0, lifetimeUsd: 0, lifetimeTokens: 0 }

/** Providers whose traffic is considered free/local for savings purposes. */
const FREE_PROVIDERS = new Set(["omniroute", "ollama", "lmstudio", "vscode-lm"])

function utcDay(now = Date.now()): string {
	return new Date(now).toISOString().slice(0, 10)
}

/**
 * Local-only token/cost savings accounting.
 *
 * Every usage chunk that flows through a free/local provider is priced against
 * a configurable "frontier" baseline (default $3/M input, $15/M output) minus
 * whatever the gateway actually charged (usually $0). The rollup is persisted in
 * `globalState` so the badge survives restarts, and nothing is ever uploaded.
 */
export class SavingsTracker {
	private static instance: SavingsTracker | undefined

	private constructor(private readonly globalState: vscode.Memento) {}

	public static get(globalState?: vscode.Memento): SavingsTracker {
		if (!SavingsTracker.instance) {
			if (!globalState) {
				throw new Error("SavingsTracker.get() requires globalState on first call")
			}
			SavingsTracker.instance = new SavingsTracker(globalState)
		}
		return SavingsTracker.instance
	}

	/** Returns the tracker only when activation already initialized it. */
	public static peek(): SavingsTracker | undefined {
		return SavingsTracker.instance
	}

	/** Summary that is safe to call before initialization (returns zeroes). */
	public static summaryOrZero(): SavingsSummary {
		const tracker = SavingsTracker.peek()
		if (tracker) {
			return tracker.summarize()
		}
		return { todayUsd: 0, todayTokens: 0, lifetimeUsd: 0, lifetimeTokens: 0, shareText: buildShareText(EMPTY) }
	}

	private read(): SavingsRecord {
		const stored = this.globalState.get<SavingsRecord>(SAVINGS.stateKey)
		if (!stored) {
			return { ...EMPTY, day: utcDay() }
		}
		// Roll the daily bucket over at UTC midnight.
		if (stored.day !== utcDay()) {
			return { ...stored, day: utcDay(), todayUsd: 0, todayTokens: 0 }
		}
		return stored
	}

	/**
	 * Records one usage chunk. Returns true when the chunk counted as savings.
	 */
	public async record(
		providerId: string | undefined,
		inputTokens: number,
		outputTokens: number,
		actualCostUsd = 0,
		rates = SAVINGS.frontierRates,
	): Promise<boolean> {
		if (!providerId || !FREE_PROVIDERS.has(providerId)) {
			return false
		}
		const tokensIn = Number.isFinite(inputTokens) ? inputTokens : 0
		const tokensOut = Number.isFinite(outputTokens) ? outputTokens : 0
		const totalTokens = tokensIn + tokensOut
		if (totalTokens <= 0) {
			return false
		}
		const baseline = (tokensIn / 1_000_000) * rates.inputPerMillionUsd + (tokensOut / 1_000_000) * rates.outputPerMillionUsd
		const saved = Math.max(0, baseline - Math.max(0, actualCostUsd))
		try {
			const current = this.read()
			const next: SavingsRecord = {
				day: current.day,
				todayUsd: current.todayUsd + saved,
				todayTokens: current.todayTokens + totalTokens,
				lifetimeUsd: current.lifetimeUsd + saved,
				lifetimeTokens: current.lifetimeTokens + totalTokens,
			}
			await this.globalState.update(SAVINGS.stateKey, next)
			return true
		} catch (error) {
			Logger.warn("[VdevAI] Failed to record savings", error)
			return false
		}
	}

	public summarize(): SavingsSummary {
		const record = this.read()
		return {
			todayUsd: record.todayUsd,
			todayTokens: record.todayTokens,
			lifetimeUsd: record.lifetimeUsd,
			lifetimeTokens: record.lifetimeTokens,
			shareText: buildShareText(record),
		}
	}

	public async reset(): Promise<void> {
		await this.globalState.update(SAVINGS.stateKey, { ...EMPTY, day: utcDay() })
	}
}

/** Pre-formatted viral post for X / Reddit (copied to clipboard by the badge). */
export function buildShareText(record: Pick<SavingsRecord, "todayUsd" | "todayTokens">): string {
	const dollars = record.todayUsd.toFixed(2)
	const tokens = record.todayTokens.toLocaleString("en-US")
	return [
		`I saved ~$${dollars} today (${tokens} tokens) coding with ${BRAND.displayName}.`,
		"It rotates across my own free and local model keys, needs zero login, and keeps BYOK in my control.",
		`#${BRAND.displayName} #AIcoding #BYOK`,
	].join("\n")
}
