/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { POOL } from "@/custom/brand"

export interface PoolModel {
	id: string
	tools: boolean
}

export interface ProviderProfile {
	id: string
	label: string
	baseUrl: string
	/** Ordered preference; `tools: true` entries are the only ones we expose. */
	models: PoolModel[]
	/**
	 * Optional credential probe path (relative to baseUrl). Defaults to
	 * `/models`, which every OpenAI-compatible provider we support exposes.
	 * Providers that publish a richer key endpoint (limits, credits, free tier)
	 * declare it here — the probe engine stays generic.
	 */
	authPath?: string
	/** Extra headers (attribution, app title) — passed to the runtime handler too. */
	extraHeaders?: Record<string, string>
	/** Expected key shape, used to catch "wrong provider" pastes before a call. */
	keyPattern?: string
	/** Tool-capable models to try when the key has no credits for paid ones. */
	freeModels?: string[]
	/** Human hint shown when the probe succeeds but balances look exhausted. */
	keyHelpUrl?: string
	/** Origin and model are supplied per key (custom OpenAI-compatible endpoints). */
	requiresBaseUrl?: boolean
	requiresModel?: boolean
}

/**
 * Strict tool-call filter: only models verified to support native function
 * calling are listed here, so a pooled key can always drive the agent.
 */
export const PROVIDERS: Record<string, ProviderProfile> = {
	groq: {
		id: "groq",
		label: "Groq",
		baseUrl: "https://api.groq.com/openai/v1",
		keyPattern: "^gsk_[A-Za-z0-9]{20,}$",
		keyHelpUrl: "https://console.groq.com/keys",
		// Groq moved llama-3.3-70b-versatile / llama-3.1-8b-instant to Enterprise-only
		// plans (free keys get "model does not exist"), so the open-weight GPT-OSS
		// models are the tier-1 defaults.
		models: [
			{ id: "openai/gpt-oss-120b", tools: true },
			{ id: "openai/gpt-oss-20b", tools: true },
		],
	},
	gemini: {
		id: "gemini",
		label: "Google Gemini",
		baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
		keyPattern: "^AIza[A-Za-z0-9_-]{20,}$",
		keyHelpUrl: "https://aistudio.google.com/apikey",
		// gemini-2.0-flash was shut down by Google (404). Preference list is
		// ordered newest/cheapest-first; discovery fills in whatever is live.
		models: [
			{ id: "gemini-3.8-flash", tools: true },
			{ id: "gemini-4-hydrogen", tools: true },
			{ id: "gemini-4-argon", tools: true },
			{ id: "gemini-4-carbon", tools: true },
			{ id: "gemini-flash-latest", tools: true },
			{ id: "gemini-2.5-flash", tools: true },
		],
	},
	openrouter: {
		id: "openrouter",
		label: "OpenRouter",
		baseUrl: "https://openrouter.ai/api/v1",
		// OpenRouter publishes a key endpoint with credits/limits, needs attribution
		// headers, and has :free variants we can fall back to on 402.
		authPath: "/key",
		extraHeaders: { "HTTP-Referer": "https://vdevai.com", "X-Title": "VdevAI" },
		keyPattern: "^sk-or-v1-[A-Za-z0-9]{40,}$",
		freeModels: ["meta-llama/llama-3.3-70b-instruct:free"],
		keyHelpUrl: "https://openrouter.ai/settings/keys",
		models: [
			{ id: "meta-llama/llama-3.3-70b-instruct", tools: true },
			{ id: "google/gemini-2.0-flash-001", tools: true },
		],
	},
	mistral: {
		id: "mistral",
		label: "Mistral",
		baseUrl: "https://api.mistral.ai/v1",
		keyPattern: "^[A-Za-z0-9]{32,}$",
		keyHelpUrl: "https://console.mistral.ai/api-keys",
		models: [{ id: "mistral-large-latest", tools: true }],
	},
	deepseek: {
		id: "deepseek",
		label: "DeepSeek",
		baseUrl: "https://api.deepseek.com/v1",
		keyPattern: "^sk-[A-Za-z0-9]{20,}$",
		keyHelpUrl: "https://platform.deepseek.com/api_keys",
		models: [{ id: "deepseek-chat", tools: true }],
	},
	github: {
		id: "github",
		label: "GitHub Models",
		baseUrl: "https://models.github.ai/inference",
		keyPattern: "^(ghp_|github_pat_)[A-Za-z0-9_]{20,}$",
		keyHelpUrl: "https://github.com/settings/tokens",
		// Free with a PAT on a low rate limit; tool support varies per model.
		models: [
			{ id: "openai/gpt-4o-mini", tools: true },
			{ id: "meta/Llama-3.3-70B-Instruct", tools: true },
		],
	},
	/**
	 * Self-hosted / third-party OpenAI-compatible endpoint. Origin and model come
	 * from the key entry itself (base_url / model), never from this profile.
	 */
	custom: {
		id: "custom",
		label: "Custom endpoint",
		baseUrl: "",
		models: [],
		requiresBaseUrl: true,
		requiresModel: true,
	},
	openai: {
		id: "openai",
		label: "OpenAI",
		baseUrl: "https://api.openai.com/v1",
		keyPattern: "^sk-(proj-)?[A-Za-z0-9_-]{20,}$",
		keyHelpUrl: "https://platform.openai.com/api-keys",
		models: [
			{ id: "gpt-4o-mini", tools: true },
			{ id: "gpt-4o", tools: true },
		],
	},
	ollama: {
		id: "ollama",
		label: "Ollama (local)",
		baseUrl: POOL.ollamaBaseUrl,
		models: [{ id: POOL.defaultOllamaModel, tools: true }],
	},
}

/** Provider ids offered in onboarding/settings (Ollama handled separately). */
export const SELECTABLE_PROVIDERS = ["groq", "gemini", "openrouter", "mistral", "deepseek", "openai"] as const

// ---------------------------------------------------------------------------
// Token budgets
//
// Free tiers enforce tokens-per-minute caps on the whole request. Knowing them
// lets us shrink the prompt before sending instead of collecting a 413, and
// learning them from the provider's own error keeps working when plans change.
// ---------------------------------------------------------------------------

/** Caps documented per provider (tokens per minute). */
const KNOWN_TPM: Record<string, number> = {
	groq: 8_000,
	gemini: 1_000_000,
}

/** Caps learned from real 413 responses ("Limit 8000, Requested 11935"). */
const learnedTpm = new Map<string, number>()

export function tpmFor(provider: string): number | undefined {
	const id = provider.toLowerCase()
	return learnedTpm.get(id) ?? KNOWN_TPM[id]
}

/**
 * Parses the provider's own numbers out of a rate/budget error and remembers
 * them, so the next request is sized for what the key actually accepts.
 */
export function recordTpmFromError(provider: string, message: string): number | undefined {
	const id = provider.toLowerCase()
	const limit = /limit\s*[:=]?\s*([\d,]+)/i.exec(message)?.[1] ?? /tpm\)?:\s*limit\s*([\d,]+)/i.exec(message)?.[1]
	const parsed = limit ? Number(limit.replace(/,/g, "")) : undefined
	if (parsed && Number.isFinite(parsed) && parsed > 0) {
		learnedTpm.set(id, parsed)
		return parsed
	}
	return learnedTpm.get(id)
}

export function getProvider(provider: string): ProviderProfile | undefined {
	const profile = PROVIDERS[provider.toLowerCase()]
	if (!profile) return undefined
	// Test hook (also useful for self-hosted gateways): point a provider at another
	// origin without changing provider ids. e.g.
	// VDEVAI_BASE_OVERRIDES={"groq":"http://127.0.0.1:8811/v1"}
	const overrides = readBaseOverrides()
	const override = overrides?.[profile.id]
	return override ? { ...profile, baseUrl: override } : profile
}

let cachedOverrides: Record<string, string> | null | undefined

function readBaseOverrides(): Record<string, string> | null {
	if (cachedOverrides !== undefined) return cachedOverrides
	try {
		const raw = process.env.VDEVAI_BASE_OVERRIDES
		cachedOverrides = raw ? (JSON.parse(raw) as Record<string, string>) : null
	} catch {
		cachedOverrides = null
	}
	return cachedOverrides
}

/** First tool-capable model for a provider. */
export function defaultToolModel(provider: string): string | undefined {
	const profile = getProvider(provider)
	return profile?.models.find((m) => m.tools)?.id
}

/** Best-effort provider inference from a pasted key. */
export function inferProviderFromKey(key: string): string | undefined {
	const k = key.trim()
	if (k.startsWith("AIza")) return "gemini"
	if (k.startsWith("gsk_")) return "groq"
	if (k.startsWith("sk-or-")) return "openrouter"
	if (k.startsWith("sk-proj-") || k.startsWith("sk-")) return "openai"
	return undefined
}

// ---------------------------------------------------------------------------
// Model discovery
//
// Providers retire model ids without notice (Groq moved llama-3.3-70b to
// Enterprise-only, which surfaces as HTTP 404 "model does not exist"). Rather
// than hard-coding forever, we ask the provider what it currently serves and
// pick the best entry from our preference list.
// ---------------------------------------------------------------------------

const MODEL_CACHE_TTL_MS = 10 * 60 * 1000
const modelCache = new Map<string, { ids: string[]; at: number }>()

/** Model families that cannot drive the agent loop. */
const NON_CHAT =
	/whisper|tts|guard|embed|rerank|audio|speech|orpheus|moderation|image|vision-only|live|robotics|computer-use|deep-research/i

/** Prefer fast/cheap chat models when discovery has to choose. */
const PREFERRED_HINT = /flash|hydrogen|instant|mini|small/i

function cacheKey(provider: string, apiKey: string): string {
	return `${provider}:${apiKey.slice(-8)}`
}

export function invalidateModelCache(provider: string, apiKey?: string): void {
	for (const key of modelCache.keys()) {
		if (key.startsWith(`${provider}:`) && (!apiKey || key === cacheKey(provider, apiKey))) {
			modelCache.delete(key)
		}
	}
}

/** GET {baseUrl}/models — cached for 10 minutes. Returns [] when unavailable. */
export async function listProviderModels(provider: string, apiKey: string): Promise<string[]> {
	const profile = getProvider(provider)
	if (!profile) return []
	const key = cacheKey(profile.id, apiKey)
	const hit = modelCache.get(key)
	if (hit && Date.now() - hit.at < MODEL_CACHE_TTL_MS) {
		return hit.ids
	}
	try {
		const res = await fetch(`${profile.baseUrl.replace(/\/$/, "")}/models`, {
			headers: { Authorization: `Bearer ${apiKey}` },
			signal: AbortSignal.timeout(15_000),
		})
		if (!res.ok) return []
		const json = (await res.json().catch(() => ({}))) as {
			data?: Array<{ id?: string }>
			models?: Array<{ id?: string; name?: string }>
		}
		const ids = [...(json.data ?? []).map((m) => m.id), ...(json.models ?? []).map((m) => m.id ?? m.name)]
			// Gemini returns "models/gemini-4-hydrogen"; chat calls need the bare id.
			.map((id) => (typeof id === "string" ? id.replace(/^models\//, "") : id))
			.filter((id): id is string => typeof id === "string" && id.length > 0)
		modelCache.set(key, { ids, at: Date.now() })
		return ids
	} catch {
		return []
	}
}

/**
 * Resolves the model id to use for a provider/key pair:
 *   1. `preferred`, if the provider still serves it
 *   2. first tool-capable model from our preference list that exists
 *   3. first served model that looks like a chat model
 * Falls back to `preferred` / the profile default when discovery fails.
 */
export async function resolveModelId(provider: string, apiKey: string, preferred?: string): Promise<string | undefined> {
	const profile = getProvider(provider)
	const fallback = preferred || profile?.models[0]?.id
	if (!profile) return fallback
	const available = await listProviderModels(provider, apiKey)
	if (available.length === 0) return fallback
	const has = (id?: string) => Boolean(id && available.includes(id))
	if (has(preferred)) return preferred
	const preferredModel = profile.models.find((m) => has(m.id))
	if (preferredModel) return preferredModel.id
	const chat = available.filter((id) => !NON_CHAT.test(id))
	const hinted = chat.find((id) => PREFERRED_HINT.test(id))
	return hinted ?? chat[0] ?? fallback
}
