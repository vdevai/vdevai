import { ClineMessage } from "./ExtensionMessage"

interface ApiMetrics {
	totalTokensIn: number
	totalTokensOut: number
	totalCacheWrites?: number
	totalCacheReads?: number
	totalCost: number
}

/**
 * Calculates API metrics from an array of ClineMessages.
 *
 * This function processes usage-carrying say messages.
 * It includes:
 * - 'api_req_started' messages that have been combined with their corresponding 'api_req_finished' messages
 * - 'deleted_api_reqs' messages, which are aggregated from deleted messages
 * - 'subagent_usage' messages, which are aggregated usage snapshots emitted by subagent batches
 * It extracts and sums up the tokensIn, tokensOut, cacheWrites, cacheReads, and cost from these messages.
 *
 * @param messages - An array of ClineMessage objects to process.
 * @returns An ApiMetrics object containing totalTokensIn, totalTokensOut, totalCacheWrites, totalCacheReads, and totalCost.
 *
 * @example
 * const messages = [
 *   { type: "say", say: "api_req_started", text: '{"request":"GET /api/data","tokensIn":10,"tokensOut":20,"cost":0.005}', ts: 1000 }
 * ];
 * const { totalTokensIn, totalTokensOut, totalCost } = getApiMetrics(messages);
 * // Result: { totalTokensIn: 10, totalTokensOut: 20, totalCost: 0.005 }
 */
export function getApiMetrics(messages: ClineMessage[]): ApiMetrics {
	const result: ApiMetrics = {
		totalTokensIn: 0,
		totalTokensOut: 0,
		totalCacheWrites: undefined,
		totalCacheReads: undefined,
		totalCost: 0,
	}

	messages.forEach((message) => {
		if (
			message.type === "say" &&
			(message.say === "api_req_started" || message.say === "deleted_api_reqs" || message.say === "subagent_usage") &&
			message.text
		) {
			try {
				const parsedData = JSON.parse(message.text)
				const { tokensIn, tokensOut, cacheWrites, cacheReads, cost } = parsedData

				if (typeof tokensIn === "number") {
					result.totalTokensIn += tokensIn
				}
				if (typeof tokensOut === "number") {
					result.totalTokensOut += tokensOut
				}
				if (typeof cacheWrites === "number") {
					result.totalCacheWrites = (result.totalCacheWrites ?? 0) + cacheWrites
				}
				if (typeof cacheReads === "number") {
					result.totalCacheReads = (result.totalCacheReads ?? 0) + cacheReads
				}
				if (typeof cost === "number") {
					result.totalCost += cost
				}
			} catch {
				// Ignore JSON parse errors
			}
		}
	})

	return result
}

/**
 * Providers whose usage reports `prompt_tokens` / `input_tokens` as the TOTAL
 * prompt size, already including cached tokens. Adding `cacheReads` again
 * double-counts the context (e.g. 98K real prompt shown as 188K / 94%).
 *
 * OpenAI-compatible providers and the pool/cloud gateways use this shape.
 * Anthropic-style providers (Anthropic, OpenRouter's native usage, Gemini,
 * DeepSeek, etc.) report non-cached input separately, so caches must be added.
 */
const INPUT_INCLUDES_CACHE = new Set([
	"omniroute",
	"vdevai-cloud",
	"openai",
	"openai-codex",
	"claude-code",
	"litellm",
	"requesty",
	"fireworks",
	"together",
	"qwen",
	"qwen-code",
	"doubao",
	"lmstudio",
	"xai",
	"sambanova",
	"huawei-cloud-maas",
	"oca",
	"cerebras",
	"baseten",
	"zai",
	"nebius",
	"mistral",
	"asksage",
	"dify",
	"hicap",
	"huggingface",
])

/**
 * Returns the real prompt+output size for one `api_req_started` row.
 *
 * Provider usage shapes differ: some include cached tokens in `tokensIn`,
 * others report them separately. This normalizes both so the context meter,
 * compaction trigger and model-facing warnings agree.
 */
export function getApiReqContextTokens(message: ClineMessage): number {
	if (!message.text) {
		return 0
	}
	try {
		const { tokensIn, tokensOut, cacheWrites, cacheReads } = JSON.parse(message.text)
		const input = Number(tokensIn) || 0
		const output = Number(tokensOut) || 0
		const cache = (Number(cacheWrites) || 0) + (Number(cacheReads) || 0)
		const providerId = message.modelInfo?.providerId
		const inputAlreadyIncludesCache = providerId ? INPUT_INCLUDES_CACHE.has(providerId) : false
		return input + output + (inputAlreadyIncludesCache ? 0 : cache)
	} catch {
		return 0
	}
}

/**
 * Gets the total token count from the last API request.
 *
 * This is used for context window progress display - it shows how much of the
 * context window is used in the current/most recent request, not cumulative totals.
 *
 * @param messages - An array of ClineMessage objects to process.
 * @returns The real prompt+output token count from the last api_req_started message, or 0.
 */
export function getLastApiReqTotalTokens(messages: ClineMessage[]): number {
	for (let i = messages.length - 1; i >= 0; i--) {
		const msg = messages[i]
		if (msg.type === "say" && msg.say === "api_req_started") {
			const total = getApiReqContextTokens(msg)
			if (total > 0) {
				return total
			}
		}
	}
	return 0
}
