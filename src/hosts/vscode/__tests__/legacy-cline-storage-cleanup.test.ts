import { afterEach, beforeEach, describe, it } from "mocha"
import "should"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { createStorageContext, type StorageContext } from "../../../shared/storage/storage-context"
import { cleanupLegacyClineGlobalState } from "../legacy-cline-storage-cleanup"

describe("legacy Cline storage cleanup", () => {
	let tempDir: string
	let clineHome: string
	let clineStatePath: string
	let storage: StorageContext

	beforeEach(() => {
		tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "vdevai-cline-cleanup-"))
		clineHome = path.join(tempDir, ".cline")
		clineStatePath = path.join(clineHome, "data", "globalState.json")
		fs.mkdirSync(path.dirname(clineStatePath), { recursive: true })
		storage = createStorageContext({ vdevaiDir: path.join(tempDir, ".vdevai") })
	})

	afterEach(() => {
		fs.rmSync(tempDir, { recursive: true, force: true })
	})

	const writeClineState = (value: Record<string, unknown>) => {
		fs.writeFileSync(clineStatePath, JSON.stringify(value, null, 2))
	}

	const readClineState = () => JSON.parse(fs.readFileSync(clineStatePath, "utf8"))

	it("removes only unambiguous VdevAI keys and VdevAI provider selections", async () => {
		writeClineState({
			clineVersion: "4.1.28",
			autoApprovalSettings: { enabled: true },
			planModeClineModelId: "anthropic/claude-sonnet-4",
			verboseModeEnabled: false,
			projectIntelligenceEnabled: true,
			cloudRoutingMode: "auto",
			autoFailoverEnabled: true,
			omniRouteBaseUrl: "http://127.0.0.1:9999",
			planModeApiProvider: "omniroute",
			actModeApiProvider: "cline",
			"vdevai:internal": true,
		})

		const result = await cleanupLegacyClineGlobalState(storage, { clineHomeDir: clineHome })
		const cleaned = readClineState()

		result.cleaned.should.be.true()
		result.removedKeys.should.containEql("verboseModeEnabled")
		result.removedKeys.should.containEql("planModeApiProvider")
		result.removedKeys.should.containEql("omniRouteBaseUrl")

		// Cline-owned data survives.
		cleaned.clineVersion.should.equal("4.1.28")
		cleaned.autoApprovalSettings.should.eql({ enabled: true })
		cleaned.planModeClineModelId.should.equal("anthropic/claude-sonnet-4")
		cleaned.actModeApiProvider.should.equal("cline")

		// VdevAI-only keys are gone.
		;(cleaned.verboseModeEnabled === undefined).should.be.true()
		;(cleaned.projectIntelligenceEnabled === undefined).should.be.true()
		;(cleaned.cloudRoutingMode === undefined).should.be.true()
		;(cleaned.planModeApiProvider === undefined).should.be.true()

		// VdevAI-owned values are recovered into VdevAI's isolated store.
		;(storage.globalState.get("planModeApiProvider") as string).should.equal("omniroute")
		;(storage.globalState.get("verboseModeEnabled") as boolean).should.equal(false)
		;(storage.globalState.get("omniRouteBaseUrl") as string).should.equal("http://127.0.0.1:9999")

		// Removed values are recoverable from VdevAI's own store, never logged.
		const report = storage.globalState.get<{
			removedValues: Record<string, unknown>
			migratedKeys: string[]
		}>("__legacyClineStorageCleanup")
		const removedValues = report!.removedValues as Record<string, string | boolean>
		removedValues.planModeApiProvider.should.equal("omniroute")
		removedValues.verboseModeEnabled.should.equal(false)
		report!.migratedKeys.should.containEql("planModeApiProvider")
	})

	it("does not modify a clean Cline store", async () => {
		const original = {
			clineVersion: "4.1.28",
			planModeApiProvider: "cline",
			actModeApiProvider: "openrouter",
			autoApprovalSettings: { enabled: false },
		}
		writeClineState(original)

		const result = await cleanupLegacyClineGlobalState(storage, { clineHomeDir: clineHome })

		result.cleaned.should.be.false()
		readClineState().should.eql(original)
		;(storage.globalState.get("__legacyClineStorageCleanup") === undefined).should.be.true()
	})

	it("runs at most once", async () => {
		writeClineState({ verboseModeEnabled: true })

		await cleanupLegacyClineGlobalState(storage, { clineHomeDir: clineHome })
		const second = await cleanupLegacyClineGlobalState(storage, { clineHomeDir: clineHome })

		second.alreadyClean.should.be.true()
		second.cleaned.should.be.false()
	})

	it("marks completion when Cline has no global state file", async () => {
		fs.rmSync(clineHome, { recursive: true, force: true })

		const result = await cleanupLegacyClineGlobalState(storage, { clineHomeDir: clineHome })

		result.cleaned.should.be.false()
		fs.existsSync(clineHome).should.be.false()
		;(storage.globalState.get<number>("__legacyClineStorageCleanupVersion") as number).should.equal(1)
	})
})
