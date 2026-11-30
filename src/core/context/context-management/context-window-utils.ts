import { ApiHandler } from "@core/api"

/**
 * Context management triggers at 85% of the active model's real capacity.
 *
 * Keep this as a ratio, not a fixed token budget: 128K, 200K and 1M models must
 * all get the same amount of working room before truncation or condensation.
 */
export const CONTEXT_COMPACT_THRESHOLD = 0.85

/** Active models above this window are treated as "extended context" capable. */
export const EXTENDED_CONTEXT_THRESHOLD = 200_000

/**
 * Gets context window information for the active API handler.
 *
 * The denominator is the model's own reported `contextWindow`; there are no
 * model-specific down-clamps or graduated buffers. `maxAllowedSize` is the
 * single 85% trigger used by both standard truncation and auto-condensation.
 *
 * @param api The active API handler to get context window information for
 * @returns The model's real context window and the 85% trigger size
 */
export function getContextWindowInfo(api: ApiHandler): { contextWindow: number; maxAllowedSize: number } {
	const reportedWindow = api.getModel().info?.contextWindow
	const contextWindow = reportedWindow && reportedWindow > 0 ? reportedWindow : 128_000

	return {
		contextWindow,
		maxAllowedSize: Math.floor(contextWindow * CONTEXT_COMPACT_THRESHOLD),
	}
}

/**
 * Whether the active model supports an extended (>200K) context window.
 */
export function shouldUseExtendedContext(contextWindow: number): boolean {
	return contextWindow > EXTENDED_CONTEXT_THRESHOLD
}
