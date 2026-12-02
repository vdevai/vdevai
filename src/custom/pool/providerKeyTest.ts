/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { hadToSanitize, sanitizeApiKey } from "@/custom/licensing/masking"
import { getProvider, inferProviderFromKey, invalidateModelCache, resolveModelId } from "./capabilities"
import { keyHelpUrl, keyMatchesProvider, probeProvider } from "./providerProbe"

/**
 * Validates a BYOK key directly against its provider and reports whether the
 * provider + chosen model supports native tool calls.
 *
 * This is the gate behind the Strict Tool-Call Filter: a key that cannot do
 * tools would make the agent loop, so we never save one silently.
 */
export interface KeyTestResult {
	ok: boolean
	provider: string
	model: string
	toolSupport: boolean
	message: string
}

// Overridable so the mock-server e2e can run fast (VDEVAI_KEYTEST_TIMEOUT_MS).
const TIMEOUT_MS = Number(process.env.VDEVAI_KEYTEST_TIMEOUT_MS) || 30_000
/** Whole test (discovery + up to 3 probes) must finish inside this budget. */
const TEST_BUDGET_MS = 40_000

const WRITE_TOOL = {
	type: "function",
	function: {
		name: "write_to_file",
		description: "Write content to a file.",
		parameters: {
			type: "object",
			properties: { path: { type: "string" }, content: { type: "string" } },
			required: ["path", "content"],
		},
	},
}

/**
 * Default model per provider. The chat URL is derived from the provider profile
 * (`getProvider().baseUrl + "/chat/completions"`) so there is exactly one place
 * that knows a provider's origin — overrides for mocks/self-hosting reach both
 * the probe and the chat call.
 */
const DEFAULT_MODEL: Record<string, string> = {
	deepseek: "deepseek-chat",
	anthropic: "claude-sonnet-4-5-20250929",
	gemini: "gemini-3.8-flash",
	openai: "gpt-4o-mini",
	openrouter: "meta-llama/llama-3.3-70b-instruct",
	groq: "openai/gpt-oss-120b",
	mistral: "mistral-large-latest",
	xai: "grok-4",
	cerebras: "gpt-oss-120b",
	together: "meta-llama/Llama-3.3-70B-Instruct-Turbo",
	fireworks: "accounts/fireworks/models/kimi-k2p5",
	qwen: "qwen3-coder-plus",
	moonshot: "kimi-k2.5",
	sambanova: "Meta-Llama-3.3-70B-Instruct",
	minimax: "MiniMax-M2.7",
	doubao: "doubao-1-5-pro-256k-250115",
	zai: "glm-5.1",
	huggingface: "moonshotai/Kimi-K2-Instruct",
	nebius: "Qwen/Qwen2.5-32B-Instruct-fast",
	baseten: "zai-org/GLM-4.6",
	nousresearch: "Hermes-4-405B",
	wandb: "meta-llama/Llama-3.3-70B-Instruct",
	"vercel-ai-gateway": "anthropic/claude-sonnet-4.5",
	requesty: "anthropic/claude-3-7-sonnet-latest",
	aihubmix: "gpt-4o-mini",
	hicap: "gpt-4o",
	litellm: "gpt-4o-mini",
	github: "openai/gpt-4o-mini",
	"huawei-cloud-maas": "DeepSeek-V3",
	dify: "dify-workflow",
	asksage: "claude-4-sonnet",
}

/** Reasoning models spend the budget on analysis before emitting a tool call. */
const REASONING_MODEL = /gpt-oss|gpt-5|^o[1-4](-|$)|deepseek-r1|qwen3|gemini-3|gemini-4|gemini-2\.5/i

interface ProbeOptions {
	maxTokens: number
	toolChoice: "auto" | "required" | null
	/** When true, send only model+messages+tools (widest provider compatibility). */
	minimal?: boolean
}

async function postChat(
	url: string,
	key: string,
	model: string,
	opts: ProbeOptions,
	timeoutMs = TIMEOUT_MS,
	extraHeaders: Record<string, string> = {},
) {
	const body: Record<string, unknown> = {
		model,
		messages: [{ role: "user", content: "Create hello.py that prints hi using the write_to_file tool." }],
		tools: [WRITE_TOOL],
	}
	if (!opts.minimal) {
		body.max_tokens = opts.maxTokens
		body.temperature = 0
		if (opts.toolChoice) body.tool_choice = opts.toolChoice
		if (REASONING_MODEL.test(model)) {
			// Keep the thinking short so tool-call tokens are actually produced.
			// Gemini 2.5 accepts "none"; 3.x/4.x only go down to "minimal".
			body.reasoning_effort = /gemini-2\.5/.test(model) ? "none" : /gemini/.test(model) ? "minimal" : "low"
		}
	}
	const response = await fetch(url, {
		method: "POST",
		headers: { "Content-Type": "application/json", ...extraHeaders, Authorization: `Bearer ${key}` },
		body: JSON.stringify(body),
		signal: AbortSignal.timeout(Math.max(1000, timeoutMs)),
	})
	// Read the raw text first: several providers return 400 with a body shape we
	// don't model, and losing it turns a fixable error into a bare "HTTP 400".
	const text = await response.text().catch(() => "")
	let parsed: unknown
	try {
		parsed = JSON.parse(text)
	} catch {
		/* keep raw text for the message */
	}
	// Some gateways return `[{ "error": ... }]` or `{ "error": ... }`.
	const obj = (Array.isArray(parsed) ? parsed[0] : parsed) as
		| {
				choices?: Array<{ message?: { tool_calls?: unknown[]; content?: string }; finish_reason?: string }>
				error?: { message?: string; status?: string; code?: number | string }
		  }
		| undefined
	const json = (obj ?? {}) as {
		choices?: Array<{ message?: { tool_calls?: unknown[]; content?: string }; finish_reason?: string }>
		error?: { message?: string; status?: string; code?: number | string }
	}
	const bodyCode = Number(json.error?.code ?? 0)
	const detail = json.error?.message || json.error?.status || (text ? text.replace(/\s+/g, " ").slice(0, 200) : "")
	return { response, json, detail, bodyCode }
}

function hasToolCall(json: Awaited<ReturnType<typeof postChat>>["json"]): boolean {
	const calls = json.choices?.[0]?.message?.tool_calls
	return Array.isArray(calls) && calls.length > 0
}

/** Provider-declared attribution/gateway headers (never credentials). */
function providerHeaders(provider: string, key: string): Record<string, string> {
	const profile = getProvider(provider)
	return {
		...(profile?.extraHeaders ?? {}),
		...(profile?.apiKeyHeader ? { [profile.apiKeyHeader]: key } : {}),
	}
}

/**
 * Dify app keys authenticate against the app's `/parameters` endpoint, not an
 * OpenAI `/chat/completions` endpoint. Tool use is configured inside Dify, so
 * the key can still be saved (and rotated) without the strict tool probe.
 */
async function testDifyKey(baseUrl: string, key: string, note: string): Promise<KeyTestResult> {
	try {
		const res = await fetch(`${baseUrl.replace(/\/$/, "")}/parameters`, {
			headers: { Authorization: `Bearer ${key}` },
			signal: AbortSignal.timeout(TIMEOUT_MS),
		})
		if (!res.ok) {
			const detail = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 180)
			return {
				ok: false,
				provider: "dify",
				model: "dify-workflow",
				toolSupport: false,
				message: `Dify key rejected (${res.status})${detail ? `: ${detail}` : ""}.${note}`,
			}
		}
		return {
			ok: true,
			provider: "dify",
			model: "dify-workflow",
			toolSupport: false,
			message: `Dify app key accepted. Tool use is configured in your Dify app.${note}`,
		}
	} catch (error) {
		return {
			ok: false,
			provider: "dify",
			model: "dify-workflow",
			toolSupport: false,
			message: `Could not reach Dify: ${error instanceof Error ? error.message : String(error)}.${note}`,
		}
	}
}

/** AskSage uses its own token endpoint; validate it without spending a query. */
async function testAskSageKey(baseUrl: string, key: string, note: string): Promise<KeyTestResult> {
	try {
		const res = await fetch(`${baseUrl.replace(/\/$/, "")}/count-monthly-tokens`, {
			method: "POST",
			headers: { "Content-Type": "application/json", "x-access-tokens": key },
			body: JSON.stringify({ app_name: "vdevai" }),
			signal: AbortSignal.timeout(TIMEOUT_MS),
		})
		if (res.status === 401 || res.status === 403) {
			const detail = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 180)
			return {
				ok: false,
				provider: "asksage",
				model: "claude-4-sonnet",
				toolSupport: false,
				message: `AskSage key rejected (${res.status})${detail ? `: ${detail}` : ""}.${note}`,
			}
		}
		if (!res.ok) {
			const detail = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 180)
			return {
				ok: false,
				provider: "asksage",
				model: "claude-4-sonnet",
				toolSupport: false,
				message: `AskSage validation failed (${res.status})${detail ? `: ${detail}` : ""}.${note}`,
			}
		}
		return {
			ok: true,
			provider: "asksage",
			model: "claude-4-sonnet",
			toolSupport: false,
			message: `AskSage key accepted.${note}`,
		}
	} catch (error) {
		return {
			ok: false,
			provider: "asksage",
			model: "claude-4-sonnet",
			toolSupport: false,
			message: `Could not reach AskSage: ${error instanceof Error ? error.message : String(error)}.${note}`,
		}
	}
}

export interface KeyTestOptions {
	/** Custom endpoints: origin (e.g. http://localhost:1234/v1). */
	baseUrl?: string
	/** Custom endpoints: model id to probe. */
	model?: string
}

export async function testProviderKey(key: string, providerHint?: string, options: KeyTestOptions = {}): Promise<KeyTestResult> {
	// Pasted keys often carry a "✓" badge / smart quotes / zero-width chars,
	// which make fetch throw a ByteString conversion error before any request.
	const trimmed = sanitizeApiKey(key)
	const cleaned = hadToSanitize(key)
	const note = cleaned ? " (removed invalid characters from the key)" : ""
	const provider = (providerHint || inferProviderFromKey(trimmed) || "").toLowerCase()
	if (!trimmed) {
		return { ok: false, provider, model: "", toolSupport: false, message: "API key is empty" }
	}
	const profile = getProvider(provider)
	if (!profile) {
		return {
			ok: false,
			provider,
			model: "",
			toolSupport: false,
			message: "Pick a supported provider or use OpenAI Compatible (Custom endpoint).",
		}
	}
	// Providers whose API is not an OpenAI-compatible chat endpoint.
	const customBase = options.baseUrl?.trim().replace(/\/$/, "")
	if (profile.transport === "dify") {
		if (!customBase) {
			return {
				ok: false,
				provider,
				model: "dify-workflow",
				toolSupport: false,
				message: "Dify needs its app API URL (for example https://api.dify.ai/v1).",
			}
		}
		return testDifyKey(customBase, trimmed, note)
	}
	if (profile.transport === "asksage") {
		return testAskSageKey(customBase || profile.baseUrl, trimmed, note)
	}
	// LiteLLM and custom endpoints supply their own origin/model; all other
	// providers use their profile origin.
	const usesCustomBase = provider === "custom" || Boolean(profile.requiresBaseUrl)
	const baseUrl = usesCustomBase ? customBase : profile.baseUrl
	const url = baseUrl ? `${baseUrl}/chat/completions` : undefined
	const defaultModel = usesCustomBase ? options.model?.trim() : DEFAULT_MODEL[provider]
	if (!url || !defaultModel) {
		return {
			ok: false,
			provider,
			model: "",
			toolSupport: false,
			message: usesCustomBase
				? `${profile.label} needs a base URL and a model id (e.g. http://localhost:1234/v1 + your model).`
				: `Pick a supported provider or use OpenAI Compatible (Custom endpoint).`,
		}
	}

	// Data-driven prefix check: catches "pasted an OpenRouter key into Groq"
	// before spending a network round-trip on a guaranteed 401.
	if (!keyMatchesProvider(provider, trimmed)) {
		const help = keyHelpUrl(provider)
		return {
			ok: false,
			provider,
			model: "",
			toolSupport: false,
			message: `This doesn't look like a ${provider} key (wrong prefix). Copy it again from ${help ?? "the provider dashboard"}.${note}`,
		}
	}

	// Generic credential probe: validates auth and harvests balance/limits.
	const probe = await probeProvider(provider, trimmed, customBase)
	const balanceNote = probe.balance ? ` · ${probe.balance}` : ""
	const help = keyHelpUrl(provider)
	if (!probe.ok && (probe.status === 401 || probe.status === 403 || probe.status === 402)) {
		return {
			ok: false,
			provider,
			model: "",
			toolSupport: false,
			message: `Key rejected (${probe.status})${probe.detail ? `: ${probe.detail.slice(0, 160)}` : ""}.${help ? ` Check ${help}.` : ""}${note}`,
		}
	}
	if (!probe.ok && probe.status === 0) {
		return {
			ok: false,
			provider,
			model: "",
			toolSupport: false,
			message: `Could not reach ${provider}${probe.detail ? `: ${probe.detail}` : ""}.${note}`,
		}
	}

	// Ask the provider which models it actually serves, so a retired id (Groq's
	// llama-3.3-70b is now Enterprise-only -> 404) does not fail the key test.
	const startedAt = Date.now()
	const requestHeaders = providerHeaders(provider, trimmed)
	let step = "discovering the model list"
	const remaining = () => TEST_BUDGET_MS - (Date.now() - startedAt)
	const stepTimeout = () => Math.min(TIMEOUT_MS, Math.max(1500, remaining()))
	let model = usesCustomBase ? defaultModel : ((await resolveModelId(provider, trimmed, defaultModel)) ?? defaultModel)

	try {
		const probe: ProbeOptions = { maxTokens: 768, toolChoice: "auto" }
		step = `waiting for ${model}`
		let { response, json, detail, bodyCode } = await postChat(url, trimmed, model, probe, stepTimeout(), requestHeaders)

		// Model vanished between discovery and call: rediscover once.
		const modelMissing = response.status === 404 && /model/i.test(detail ?? "")
		if (modelMissing) {
			invalidateModelCache(provider, trimmed)
			step = "re-discovering after a 404"
			const retryModel = await resolveModelId(provider, trimmed, undefined)
			if (retryModel && retryModel !== model) {
				model = retryModel
				step = `waiting for ${model}`
				;({ response, json, detail, bodyCode } = await postChat(
					url,
					trimmed,
					model,
					probe,
					stepTimeout(),
					requestHeaders,
				))
			}
		}

		// 400 usually means an optional parameter the provider rejects
		// (tool_choice=required, reasoning_effort, temperature on some models).
		// Retry with the bare minimum before failing the key.
		if (response.status === 400) {
			step = `retrying ${model} without optional parameters`
			const bare = await postChat(
				url,
				trimmed,
				model,
				{ maxTokens: 256, toolChoice: null, minimal: true },
				stepTimeout(),
				requestHeaders,
			)
			if (bare.response.ok) {
				;({ response, json, detail, bodyCode } = bare)
			} else if (bare.detail) {
				detail = bare.detail
				bodyCode = bare.bodyCode
			}
		}

		// No credit / spend limit reached: retry once with a free variant when the
		// provider declares one — free models usually bypass paid balance.
		const freeModel = getProvider(provider)?.freeModels?.[0]
		const outOfCredit =
			response.status === 402 ||
			/(limit exceeded|insufficient|quota|credit|balance)/i.test(detail ?? "") ||
			bodyCode === 402
		if (outOfCredit && freeModel && freeModel !== model) {
			const freeProbe = await postChat(url, trimmed, freeModel, probe, stepTimeout(), requestHeaders)
			if (freeProbe.response.ok) {
				model = freeModel
				;({ response, json, detail, bodyCode } = freeProbe)
			}
		}
		if (response.status === 401 || response.status === 403) {
			// Surface the provider's own wording — it distinguishes invalid keys,
			// disabled keys, spend limits and missing credits. Keep the manage URL
			// the provider embeds, it is the fastest path for the user.
			const why = detail ? `: ${detail.slice(0, 240)}` : ""
			return {
				ok: false,
				provider,
				model,
				toolSupport: false,
				message: `Key rejected (${response.status})${why}${
					/limit|quota|credit/i.test(detail ?? "") ? " (key-level spend limit, not an invalid key)" : ""
				}.${help ? ` Check ${help}.` : ""}${note}`,
			}
		}

		if (!response.ok) {
			// 503/429/5xx (often wrapped as 400 by gateways) means the MODEL is busy
			// or throttled — the key itself authenticated fine. Try a sibling model,
			// then accept the key so it can be used once demand drops.
			// 413 means the key is fine but the probe request is too large for its cap:
			// accept the key, the pool will size requests to it at runtime.
			const transient =
				response.status === 413 ||
				/request too large|tokens per minute/i.test(detail ?? "") ||
				[408, 409, 429, 500, 502, 503, 504, 529].includes(response.status) ||
				[429, 500, 502, 503, 504, 529].includes(bodyCode) ||
				/high demand|overload|temporarily|try again/i.test(detail ?? "")
			if (transient) {
				const alternates = (getProvider(provider)?.models ?? []).map((m) => m.id).filter((id) => id !== model)
				for (const alt of alternates) {
					if (remaining() < 8000) break
					step = `waiting for alternate model ${alt}`
					const altProbe = await postChat(url, trimmed, alt, probe, stepTimeout(), requestHeaders)
					if (altProbe.response.ok && hasToolCall(altProbe.json)) {
						return {
							ok: true,
							provider,
							model: alt,
							toolSupport: true,
							message: `Key works — ${model} is busy, ${alt} supports tool calls (agent-ready).${note}`,
						}
					}
				}
				return {
					ok: true,
					provider,
					model,
					toolSupport: false,
					message: `Key accepted — ${model} is temporarily unavailable (${response.status === 400 ? `upstream ${bodyCode}` : response.status}: ${detail.slice(0, 120)}). Saved; the agent retries and rotates automatically.${note}`,
				}
			}
			return {
				ok: false,
				provider,
				model,
				toolSupport: false,
				message: `HTTP ${response.status}${detail ? `: ${detail.slice(0, 180)}` : ""}${note}`,
			}
		}

		let toolSupport = hasToolCall(json)
		let verified = ""

		// The model may have chosen prose over the tool. Force one call before
		// concluding it cannot do tools (reasoning models also need headroom,
		// hence the 1024-token budget above).
		if (!toolSupport) {
			step = `forcing a tool call on ${model}`
			const forced = await postChat(
				url,
				trimmed,
				model,
				{ maxTokens: 512, toolChoice: "required" },
				stepTimeout(),
				requestHeaders,
			)
			if (forced.response.ok && hasToolCall(forced.json)) {
				toolSupport = true
				verified = " (forced tool_choice=required)"
			}
		}

		// Last resort: try the provider's other catalog models, but only while the
		// overall budget allows — otherwise the UI button looks hung.
		if (!toolSupport && remaining() > 6000) {
			const alternates = (getProvider(provider)?.models ?? []).map((m) => m.id).filter((id) => id !== model)
			for (const alt of alternates) {
				if (remaining() < 4000) break
				step = `waiting for alternate model ${alt}`
				const altProbe = await postChat(url, trimmed, alt, probe, stepTimeout(), requestHeaders)
				if (altProbe.response.ok && hasToolCall(altProbe.json)) {
					model = alt
					toolSupport = true
					verified = " (verified on an alternate model)"
					break
				}
			}
		}

		return {
			ok: true,
			provider,
			model,
			toolSupport,
			message: toolSupport
				? `Key works — ${model} supports tool calls (agent-ready)${verified}.${balanceNote}${note}`
				: `Key works, but ${model} returned no tool call. It may spend the budget on reasoning; the agent needs a tool-capable model.${balanceNote}${note}`,
		}
	} catch (error) {
		const elapsed = Math.round((Date.now() - startedAt) / 1000)
		const raw = error instanceof Error ? error.message : String(error)
		const timedOut = /timeout|timed out|aborted/i.test(raw)
		return {
			ok: false,
			provider,
			model,
			toolSupport: false,
			message: timedOut
				? `Timed out after ${elapsed}s while ${step}. Free-tier reasoning models can be slow — retry, or pick a faster model.${note}`
				: `Request failed: ${raw}${note}`,
		}
	}
}
