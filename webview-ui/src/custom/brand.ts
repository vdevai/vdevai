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
	{ id: "gemini", label: "Gemini", keyPattern: "^AIza[A-Za-z0-9_-]{20,}$", freeTier: true },
	{ id: "github", label: "GitHub Models", keyPattern: "^(ghp_|github_pat_)[A-Za-z0-9_]{20,}$", freeTier: true },
	{ id: "groq", label: "Groq", keyPattern: "^gsk_[A-Za-z0-9]{20,}$", freeTier: true },
	{
		id: "openrouter",
		label: "OpenRouter",
		keyPattern: "^sk-or-v1-[A-Za-z0-9]{40,}$",
		freeTier: true,
		note: "Free models available. Paid models need credits — a key with a $0 spend limit returns 403 'Key limit exceeded'.",
	},
	{ id: "deepseek", label: "DeepSeek", keyPattern: "^sk-[A-Za-z0-9]{20,}$", freeTier: false, note: "Prepaid API." },
	{ id: "openai", label: "OpenAI", keyPattern: "^sk-(proj-)?[A-Za-z0-9_-]{20,}$", freeTier: false, note: "Requires billing." },
	{
		id: "custom",
		label: "Custom endpoint",
		keyPattern: "",
		freeTier: true,
		requiresBaseUrl: true,
		requiresModel: true,
		note: "Any OpenAI-compatible URL — LM Studio, remote Ollama, Cerebras, vLLM…",
	},
] as const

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
