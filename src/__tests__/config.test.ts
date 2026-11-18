import { afterEach, beforeEach, describe, it } from "mocha"
import "should"
import fs from "fs/promises"
import os from "os"
import path from "path"
import sinon from "sinon"
import { ClineEndpoint, ClineEnv, Environment } from "../config"

describe("VdevAI local-only endpoint configuration", () => {
	let sandbox: sinon.SinonSandbox
	let tempDir: string

	beforeEach(async () => {
		sandbox = sinon.createSandbox()
		tempDir = path.join(os.tmpdir(), `vdevai-config-test-${Date.now()}-${Math.random().toString(36).slice(2)}`)
		await fs.mkdir(path.join(tempDir, ".cline"), { recursive: true })
		sandbox.stub(os, "homedir").returns(tempDir)
		;(ClineEndpoint as any)._instance = null
		;(ClineEndpoint as any)._initialized = false
	})

	afterEach(async () => {
		sandbox.restore()
		;(ClineEndpoint as any)._instance = null
		;(ClineEndpoint as any)._initialized = false
		await fs.rm(tempDir, { recursive: true, force: true })
	})

	it("initializes with empty hosted URLs and selfHosted environment", async () => {
		await ClineEndpoint.initialize(tempDir)

		ClineEndpoint.isInitialized().should.be.true()
		ClineEndpoint.isSelfHosted().should.be.true()
		ClineEndpoint.isBundledConfig().should.be.false()

		const config = ClineEndpoint.config
		config.environment.should.equal(Environment.selfHosted)
		config.appBaseUrl.should.equal("")
		config.apiBaseUrl.should.equal("")
		config.mcpBaseUrl.should.equal("")
	})

	it("ignores a side-by-side Cline endpoints.json", async () => {
		await fs.writeFile(
			path.join(tempDir, ".cline", "endpoints.json"),
			JSON.stringify({
				appBaseUrl: "https://app.cline.bot",
				apiBaseUrl: "https://api.cline.bot",
				mcpBaseUrl: "https://mcp.cline.bot",
			}),
		)

		await ClineEndpoint.initialize(tempDir)
		ClineEndpoint.config.apiBaseUrl.should.equal("")
		ClineEndpoint.config.appBaseUrl.should.equal("")
		ClineEndpoint.config.mcpBaseUrl.should.equal("")
	})

	it("cannot be switched to another environment", async () => {
		await ClineEndpoint.initialize(tempDir)

		for (const env of ["local", "staging", "production", Environment.selfHosted]) {
			ClineEnv.setEnvironment(env)
			ClineEnv.getEnvironment().environment.should.equal(Environment.selfHosted)
		}

		ClineEnv.config().environment.should.equal(Environment.selfHosted)
	})

	it("is idempotent", async () => {
		await ClineEndpoint.initialize(tempDir)
		await ClineEndpoint.initialize("/another/path")
		ClineEndpoint.isInitialized().should.be.true()
	})

	it("throws when config is read before initialization", () => {
		;(() => ClineEndpoint.config).should.throw(/not initialized/)
	})
})
