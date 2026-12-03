import { expect } from "chai"
import { beforeEach, describe, it } from "mocha"
import type { ApiProviderInfo } from "@/core/api"
import { getSystemPrompt } from "../index"
import { PromptRegistry } from "../registry/PromptRegistry"
import type { SystemPromptContext } from "../types"

const makeContext = (providerInfo: ApiProviderInfo): SystemPromptContext => ({
	cwd: "/test/project",
	ide: "TestIde",
	supportsBrowserUse: true,
	clineWebToolsEnabled: true,
	focusChainSettings: { enabled: true, remindClineInterval: 6 },
	browserSettings: { viewport: { width: 1280, height: 720 } },
	isTesting: true,
	enableNativeToolCalls: true,
	providerInfo,
})

const makeProviderInfo = (providerId: string, modelId: string, customPrompt?: "compact"): ApiProviderInfo => ({
	providerId,
	model: { id: modelId, info: { supportsPromptCache: false } as any },
	customPrompt,
	mode: "act",
})

describe("assistant narration prompt requirement", () => {
	beforeEach(() => {
		PromptRegistry.dispose()
	})

	it("requires a short chat update before tool calls for OmniRoute's compact/XS prompt", async () => {
		const { systemPrompt } = await getSystemPrompt(
			makeContext(makeProviderInfo("omniroute", "deepseek/deepseek-v4.1-flash-1017", "compact")),
		)

		expect(systemPrompt).to.include("Chat updates (REQUIRED):")
		expect(systemPrompt).to.include("before the first tool call in each response")
		expect(systemPrompt).to.include("you MUST write one short sentence")
		expect(systemPrompt).to.include("tool calls alone leave the assistant transcript blank")
	})

	it("requires a short chat update before tool calls for the generic prompt", async () => {
		const { systemPrompt } = await getSystemPrompt(makeContext(makeProviderInfo("openai", "gpt-3")))

		expect(systemPrompt).to.include("COMMUNICATION (REQUIRED):")
		expect(systemPrompt).to.include("Before the first tool call in each assistant turn")
		expect(systemPrompt).to.include("you MUST write one short sentence")
	})
})
