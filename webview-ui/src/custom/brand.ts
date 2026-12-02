/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

/** Webview-side mirror of the backend pool presets (must match provider ids). */
export const UI_BRAND = {
	displayName: "VdevAI",
	freeTierMaxApiKeys: -1,
	tagline: "Zero-login AI coding agent with your own keys",
	cloudAppUrl: "https://app.vdevai.com",
} as const

/** Providers offered in onboarding/settings (tool-capable models only). */
export type ProviderPreset = {
	id: string
	label: string
	keyPattern: string
	freeTier: boolean
	note?: string
	requiresBaseUrl?: boolean
	requiresModel?: boolean
	baseUrl?: string
	keyHelpUrl?: string
	freeModels?: string[]
}

/** Widened lookup: heterogeneous presets must not narrow to a literal union. */
export const getProviderPreset = (id: string): ProviderPreset | undefined =>
	(PROVIDER_PRESETS as readonly ProviderPreset[]).find((preset) => preset.id === id)

export const PROVIDER_PRESETS = [
	{ id: "deepseek", label: "DeepSeek", keyPattern: "^sk-[A-Za-z0-9]{20,}$", freeTier: false, note: "Prepaid API." },
	{ id: "anthropic", label: "Anthropic", keyPattern: "^sk-ant-", freeTier: false, note: "Claude API key." },
	{ id: "gemini", label: "Google Gemini", keyPattern: "^AIza[A-Za-z0-9_-]{20,}$", freeTier: true },
	{ id: "openai", label: "OpenAI", keyPattern: "^sk-(proj-)?[A-Za-z0-9_-]{20,}$", freeTier: false, note: "Requires billing." },
	{
		id: "openrouter",
		label: "OpenRouter",
		keyPattern: "^sk-or-v1-[A-Za-z0-9]{40,}$",
		freeTier: true,
		note: "Free models available. Paid models need credits.",
	},
	{ id: "groq", label: "Groq", keyPattern: "^gsk_[A-Za-z0-9]{20,}$", freeTier: true },
	{ id: "mistral", label: "Mistral", keyPattern: "", freeTier: false },
	{ id: "xai", label: "xAI", keyPattern: "^xai-", freeTier: false },
	{ id: "cerebras", label: "Cerebras", keyPattern: "^csk-", freeTier: false },
	{ id: "together", label: "Together", keyPattern: "", freeTier: false },
	{ id: "fireworks", label: "Fireworks AI", keyPattern: "", freeTier: false },
	{ id: "qwen", label: "Alibaba Qwen", keyPattern: "", freeTier: false },
	{ id: "moonshot", label: "Moonshot", keyPattern: "", freeTier: false },
	{ id: "sambanova", label: "SambaNova", keyPattern: "", freeTier: false },
	{ id: "minimax", label: "MiniMax", keyPattern: "", freeTier: false },
	{ id: "doubao", label: "Bytedance Doubao", keyPattern: "", freeTier: false },
	{ id: "zai", label: "Z AI", keyPattern: "", freeTier: false },
	{ id: "huggingface", label: "Hugging Face", keyPattern: "^hf_", freeTier: false },
	{ id: "nebius", label: "Nebius AI Studio", keyPattern: "", freeTier: false },
	{ id: "baseten", label: "Baseten", keyPattern: "", freeTier: false },
	{ id: "nousResearch", label: "NousResearch", keyPattern: "", freeTier: false },
	{ id: "wandb", label: "W&B Inference by CoreWeave", keyPattern: "", freeTier: false },
	{ id: "vercel-ai-gateway", label: "Vercel AI Gateway", keyPattern: "", freeTier: false },
	{ id: "requesty", label: "Requesty", keyPattern: "", freeTier: false },
	{ id: "aihubmix", label: "AIhubmix", keyPattern: "", freeTier: false },
	{ id: "hicap", label: "Hicap", keyPattern: "", freeTier: false },
	{
		id: "litellm",
		label: "LiteLLM",
		keyPattern: "",
		freeTier: false,
		requiresBaseUrl: true,
		requiresModel: true,
		note: "Self-hosted or hosted LiteLLM proxy. Enter its URL and a model id.",
	},
	{
		id: "dify",
		label: "Dify.ai",
		keyPattern: "",
		freeTier: false,
		requiresBaseUrl: true,
		note: "Use your Dify app URL (for example https://api.dify.ai/v1) and app API key.",
	},
	{ id: "asksage", label: "AskSage", keyPattern: "", freeTier: false },
	{ id: "huawei-cloud-maas", label: "Huawei Cloud MaaS", keyPattern: "", freeTier: false },
	{
		id: "github",
		label: "GitHub Models",
		keyPattern: "^(ghp_|github_pat_)[A-Za-z0-9_]{20,}$",
		freeTier: true,
	},
	{
		id: "custom",
		label: "OpenAI Compatible (Custom endpoint)",
		keyPattern: "",
		freeTier: true,
		requiresBaseUrl: true,
		requiresModel: true,
		note: "Any OpenAI-compatible URL — LM Studio, remote Ollama, vLLM…",
	},
] as const

/** The five rows shown before a user adds or saves anything. */
export const KEY_ROTATION_DEFAULT_PROVIDER_IDS = ["deepseek", "anthropic", "gemini", "openai", "openrouter"] as const

export const DEFAULT_KEY_ROTATION_PROVIDERS = KEY_ROTATION_DEFAULT_PROVIDER_IDS.map(
	(id) => PROVIDER_PRESETS.find((preset) => preset.id === id) as ProviderPreset,
)

/** True when the pasted key matches the provider's expected shape. */
export function keyLooksValid(providerId: string, key: string): boolean {
	const preset = PROVIDER_PRESETS.find((p) => p.id === providerId)
	if (!preset || !key.trim()) return true
	try {
		return new RegExp(preset.keyPattern).test(key.trim())
	} catch {
		return true
	}
}
