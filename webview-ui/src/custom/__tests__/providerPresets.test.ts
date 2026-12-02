/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { describe, expect, it } from "vitest"
import { DEFAULT_KEY_ROTATION_PROVIDERS, PROVIDER_PRESETS } from "../brand"

const ids = PROVIDER_PRESETS.map((preset) => preset.id)

describe("key rotation provider presets", () => {
	it("starts with the five requested default rows", () => {
		expect(DEFAULT_KEY_ROTATION_PROVIDERS.map((preset) => preset.id)).toEqual([
			"deepseek",
			"anthropic",
			"gemini",
			"openai",
			"openrouter",
		])
		expect(DEFAULT_KEY_ROTATION_PROVIDERS.map((preset) => preset.label)).toEqual([
			"DeepSeek",
			"Anthropic",
			"Google Gemini",
			"OpenAI",
			"OpenRouter",
		])
	})

	it("offers every requested API-key provider exactly once", () => {
		expect(new Set(ids).size).toBe(ids.length)
		expect(ids).toEqual(
			expect.arrayContaining([
				"groq",
				"mistral",
				"xai",
				"cerebras",
				"together",
				"fireworks",
				"qwen",
				"moonshot",
				"sambanova",
				"minimax",
				"doubao",
				"zai",
				"huggingface",
				"nebius",
				"baseten",
				"nousResearch",
				"wandb",
				"vercel-ai-gateway",
				"requesty",
				"aihubmix",
				"hicap",
				"litellm",
				"dify",
				"asksage",
				"huawei-cloud-maas",
				"github",
				"custom",
			]),
		)
	})

	it("keeps non-API-key and multi-credential providers out of rotation", () => {
		for (const excluded of [
			"vdevai-cloud",
			"openai-codex",
			"vscode-lm",
			"claude-code",
			"qwen-code",
			"ollama",
			"lmstudio",
			"oca",
			"bedrock",
			"vertex",
			"sapaicore",
		]) {
			expect(ids).not.toContain(excluded)
		}
	})
})
