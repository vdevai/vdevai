import { expect } from "chai"
import { describe, it } from "mocha"
import { getProvider, PROVIDERS, SELECTABLE_PROVIDERS } from "../capabilities"

describe("pool provider registry", () => {
	it("resolves every selectable provider", () => {
		for (const id of SELECTABLE_PROVIDERS) {
			expect(getProvider(id), `missing profile for ${id}`).to.not.equal(undefined)
		}
	})

	it("keeps non-API-key / multi-credential providers out of rotation", () => {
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
			expect(SELECTABLE_PROVIDERS as readonly string[]).to.not.include(excluded)
		}
	})

	it("normalizes registry ids for case-sensitive provider ids", () => {
		expect(getProvider("nousResearch")?.id).to.equal("nousresearch")
		expect(PROVIDERS.nousresearch.label).to.equal("NousResearch")
	})
})
