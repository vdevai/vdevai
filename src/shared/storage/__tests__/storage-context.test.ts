import { afterEach, beforeEach, describe, it } from "mocha"
import "should"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import sinon from "sinon"
import { createStorageContext } from "../storage-context"
import { getClineHomeDir, resolveVdevaiDataDir, resolveVdevaiHomeDir } from "../storage-paths"

describe("VdevAI storage isolation", () => {
	let sandbox: sinon.SinonSandbox
	let homeDir: string

	beforeEach(() => {
		sandbox = sinon.createSandbox()
		homeDir = fs.mkdtempSync(path.join(os.tmpdir(), "vdevai-storage-isolation-"))
		sandbox.stub(os, "homedir").returns(homeDir)
		delete process.env.VDEVAI_DIR
		delete process.env.CLINE_DIR
	})

	afterEach(() => {
		sandbox.restore()
		delete process.env.VDEVAI_DIR
		delete process.env.CLINE_DIR
		fs.rmSync(homeDir, { recursive: true, force: true })
	})

	it("defaults to ~/.vdevai/data and never ~/.cline/data", () => {
		const context = createStorageContext({ workspacePath: path.join(homeDir, "workspace") })

		context.dataDir.should.equal(path.join(homeDir, ".vdevai", "data"))
		context.dataDir.should.not.equal(path.join(homeDir, ".cline", "data"))
		fs.existsSync(path.join(homeDir, ".cline")).should.be.false()
	})

	it("ignores CLINE_DIR even when it points at Cline's store", () => {
		process.env.CLINE_DIR = path.join(homeDir, ".cline")
		const context = createStorageContext({ workspacePath: path.join(homeDir, "workspace") })

		context.dataDir.should.equal(path.join(homeDir, ".vdevai", "data"))
		fs.existsSync(path.join(homeDir, ".cline")).should.be.false()
	})

	it("honors VDEVAI_DIR", () => {
		const customHome = path.join(homeDir, "custom-vdevai")
		process.env.VDEVAI_DIR = customHome

		resolveVdevaiHomeDir().should.equal(customHome)
		resolveVdevaiDataDir().should.equal(path.join(customHome, "data"))
	})

	it("honors an explicit vdevaiDir override", () => {
		const override = path.join(homeDir, "explicit-vdevai")
		const context = createStorageContext({ vdevaiDir: override })

		context.dataDir.should.equal(path.join(override, "data"))
	})

	it("rejects a home directory inside ~/.cline", () => {
		const clineHome = getClineHomeDir()

		for (const unsafe of [clineHome, path.join(clineHome, "data")]) {
			;(() => resolveVdevaiHomeDir(unsafe)).should.throw(/Cline's data directory/)
		}
	})

	it("rejects VDEVAI_DIR when it points into ~/.cline", () => {
		process.env.VDEVAI_DIR = path.join(getClineHomeDir(), "vdevai")

		;(() => createStorageContext()).should.throw(/Cline's data directory/)
	})

	it("rejects an explicit workspace storage directory inside ~/.cline", () => {
		;(() => createStorageContext({ workspaceStorageDir: path.join(getClineHomeDir(), "workspace") })).should.throw(
			/Cline's data directory/,
		)
	})
})
