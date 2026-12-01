import { ApiHandler } from "@core/api"
import { OpenAiHandler } from "@core/api/providers/openai"
import { getMaxAllowedSizeForContextWindow } from "@shared/contextWindow"

/**
 * Gets context window information for the given API handler.
 *
 * Matches Cline's behavior: the reported window is the denominator, with
 * fixed output/tool buffers for common windows (see `getMaxAllowedSizeForContextWindow`).
 */
export function getContextWindowInfo(api: ApiHandler): { contextWindow: number; maxAllowedSize: number } {
	let contextWindow = api.getModel().info?.contextWindow || 128_000
	// FIXME: OpenAI-compatible DeepSeek endpoints often report the generic
	// 128K default. Keep Cline's clamp so the reserved buffer is correct.
	if (api instanceof OpenAiHandler && api.getModel().id.toLowerCase().includes("deepseek")) {
		contextWindow = 128_000
	}

	return {
		contextWindow,
		maxAllowedSize: getMaxAllowedSizeForContextWindow(contextWindow),
	}
}
