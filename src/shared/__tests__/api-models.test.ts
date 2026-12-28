import { expect } from "chai"
import {
	anthropicModels,
	bedrockModels,
	claudeCodeModels,
	geminiModels,
	openAiCodexModels,
	openAiNativeModels,
	vertexModels,
} from "../api"

describe("shared/api new frontier models", () => {
	it("adds Claude Fable 5.2 to the Anthropic catalog", () => {
		const model = anthropicModels["claude-fable-5.2"]
		expect(model, "claude-fable-5.2 should exist").to.exist
		expect(model.contextWindow).to.equal(1_000_000)
		expect(model.maxTokens).to.equal(128_000)
		expect(model.supportsReasoning).to.equal(true)
		expect(model.supportsPromptCache).to.equal(true)
	})

	it("mirrors Claude Fable 5.2 into Claude Code without images/cache", () => {
		const model = claudeCodeModels["claude-fable-5.2"]
		expect(model, "claude-fable-5.2 should exist in claudeCodeModels").to.exist
		expect(model.supportsImages).to.equal(false)
		expect(model.supportsPromptCache).to.equal(false)
	})

	it("exposes Claude Fable 5.2 on Bedrock with a global endpoint", () => {
		const model = bedrockModels["anthropic.claude-fable-5.2"]
		expect(model, "anthropic.claude-fable-5.2 should exist").to.exist
		expect(model.supportsGlobalEndpoint).to.equal(true)
	})

	it("adds Gemini 4 Neon to both Gemini and Vertex catalogs", () => {
		const gemini = geminiModels["gemini-4-neon"]
		expect(gemini, "gemini-4-neon should exist in geminiModels").to.exist
		expect(gemini.contextWindow).to.equal(1_048_576)
		expect(gemini.thinkingConfig?.geminiThinkingLevel).to.equal("high")

		const vertex = vertexModels["gemini-4-neon"]
		expect(vertex, "gemini-4-neon should exist in vertexModels").to.exist
		expect(vertex.supportsGlobalEndpoint).to.equal(true)
	})

	it("adds Claude Fable 5.2 to the Vertex catalog", () => {
		expect(vertexModels["claude-fable-5.2"], "claude-fable-5.2 should exist in vertexModels").to.exist
	})

	it("adds GPT-6.3 Astra to the OpenAI native catalog", () => {
		const model = openAiNativeModels["gpt-6.3-astra"]
		expect(model, "gpt-6.3-astra should exist in openAiNativeModels").to.exist
		expect(model.contextWindow).to.equal(1_050_000)
		expect(model.supportsReasoning).to.equal(true)
		expect(model.tiers?.length).to.equal(2)
	})

	it("adds GPT-6.3 Astra to the ChatGPT subscription (Codex) catalog as free", () => {
		const model = openAiCodexModels["gpt-6.3-astra"]
		expect(model, "gpt-6.3-astra should exist in openAiCodexModels").to.exist
		expect(model.inputPrice).to.equal(0)
		expect(model.outputPrice).to.equal(0)
	})
})
