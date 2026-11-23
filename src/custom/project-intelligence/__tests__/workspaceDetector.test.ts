import { expect } from "chai"
import fs from "fs/promises"
import { afterEach, beforeEach, describe, it } from "mocha"
import os from "os"
import * as path from "path"
import { writeProjectIntelligenceFiles } from "../store"
import {
	getProjectIntelligenceStatus,
	invalidateProjectIntelligenceStatusCache,
	isProjectDirectory,
	projectIntelligenceDirExists,
} from "../workspaceDetector"

describe("Project Intelligence workspace detection", () => {
	let cwd: string

	beforeEach(async () => {
		cwd = await fs.mkdtemp(path.join(os.tmpdir(), "vdev-pi-detect-"))
		invalidateProjectIntelligenceStatusCache()
	})

	afterEach(async () => {
		await fs.rm(cwd, { recursive: true, force: true })
	})

	it("recognises a node project", async () => {
		await fs.writeFile(path.join(cwd, "package.json"), "{}", "utf8")
		expect(await isProjectDirectory(cwd)).to.equal(true)
	})

	it("recognises python, rust and go projects", async () => {
		await fs.writeFile(path.join(cwd, "pyproject.toml"), "", "utf8")
		expect(await isProjectDirectory(cwd)).to.equal(true)

		await fs.rm(path.join(cwd, "pyproject.toml"))
		await fs.writeFile(path.join(cwd, "Cargo.toml"), "", "utf8")
		expect(await isProjectDirectory(cwd)).to.equal(true)

		await fs.rm(path.join(cwd, "Cargo.toml"))
		await fs.writeFile(path.join(cwd, "go.mod"), "", "utf8")
		expect(await isProjectDirectory(cwd)).to.equal(true)
	})

	it("recognises a source directory without a manifest", async () => {
		await fs.mkdir(path.join(cwd, "src"))
		expect(await isProjectDirectory(cwd)).to.equal(true)
	})

	it("is not a project when empty", async () => {
		expect(await isProjectDirectory(cwd)).to.equal(false)
		expect(await projectIntelligenceDirExists(cwd)).to.equal(false)
	})

	it("reports status and caches the filesystem scan", async () => {
		await fs.writeFile(path.join(cwd, "package.json"), "{}", "utf8")
		await writeProjectIntelligenceFiles(cwd, { overview: "# Overview\n- Stack: TypeScript" })

		const status = await getProjectIntelligenceStatus(cwd, { enabled: true, charBudget: 6_000 })
		expect(status.enabled).to.equal(true)
		expect(status.isProject).to.equal(true)
		expect(status.initialized).to.equal(true)
		expect(status.files.map((file) => file.name)).to.deep.equal(["overview"])

		// Cached: removing the directory is not observed until invalidation.
		await fs.rm(path.join(cwd, ".project-ai"), { recursive: true, force: true })
		const cached = await getProjectIntelligenceStatus(cwd, { enabled: true, charBudget: 6_000 })
		expect(cached.initialized).to.equal(true)

		invalidateProjectIntelligenceStatusCache(cwd)
		const fresh = await getProjectIntelligenceStatus(cwd, { enabled: true, charBudget: 6_000 })
		expect(fresh.initialized).to.equal(false)
	})

	it("reports disabled state without scanning when there is no workspace", async () => {
		const status = await getProjectIntelligenceStatus(undefined, { enabled: false, charBudget: 2_000 })
		expect(status).to.deep.equal({
			enabled: false,
			isProject: false,
			initialized: false,
			files: [],
			totalChars: 0,
			charBudget: 2_000,
		})
	})
})
