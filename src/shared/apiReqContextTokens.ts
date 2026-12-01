import type { ClineMessage } from "./ExtensionMessage"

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
 *
 * Kept in its own dependency-light module because `Task` and `ContextManager`
 * both use it; importing the metrics aggregator there pulled in the whole
 * message/proto graph and made module cycles fragile.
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
