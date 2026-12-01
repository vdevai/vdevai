/**
 * Cline-compatible context-window sizing.
 *
 * Cline does not use a uniform percentage. It reserves a fixed output/tool
 * budget based on the model's window, then compacts once the previous request
 * reaches that effective size:
 *
 *   64K  -> 37K usable (27K reserved)
 *   128K -> 98K usable (30K reserved)
 *   200K -> 160K usable (40K reserved)
 *   else -> max(window - 40K, window * 80%)
 *
 * Auto-condense is more eager: 75% of the window, capped by the usable size.
 */
export const AUTO_CONDENSE_THRESHOLD = 0.75

export function getMaxAllowedSizeForContextWindow(contextWindow: number): number {
	switch (contextWindow) {
		case 64_000:
			return contextWindow - 27_000
		case 128_000:
			return contextWindow - 30_000
		case 200_000:
			return contextWindow - 40_000
		default:
			return Math.max(contextWindow - 40_000, contextWindow * 0.8)
	}
}

/**
 * Percentage at which the compact indicator turns on.
 * - auto-condense enabled: Cline's 75% threshold, capped by maxAllowedSize
 * - otherwise: the effective maxAllowedSize ratio for this window
 */
export function getCompactThresholdRatio(contextWindow: number, useAutoCondense: boolean): number {
	const maxAllowedSize = getMaxAllowedSizeForContextWindow(contextWindow)
	const maxRatio = contextWindow > 0 ? Math.min(1, maxAllowedSize / contextWindow) : 0.8
	return useAutoCondense ? Math.min(AUTO_CONDENSE_THRESHOLD, maxRatio) : maxRatio
}
