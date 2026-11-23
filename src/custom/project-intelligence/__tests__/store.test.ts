import { expect } from "chai"
import fs from "fs/promises"
import { afterEach, beforeEach, describe, it } from "mocha"
import os from "os"
import * as path from "path"
import {
	enforceRollingProgress,
	getProjectIntelligenceFilePath,
	mergeBullets,
	readProjectIntelligence,
	resolveSectionBudgets,
	truncateMarkdown,
	writeProjectIntelligenceFiles,
} from "../store"

async function tmpProject(): Promise<string> {
	return fs.mkdtemp(path.join(os.tmpdir(), "vdev-pi-store-"))
}

describe("Project Intelligence storage", () => {
	let cwd: string

	beforeEach(async () => {
		cwd = await tmpProject()
	})

	afterEach(async () => {
		await fs.rm(cwd, { recursive: true, force: true })
	})

	it("returns undefined when .project-ai is missing", async () => {
		expect(await readProjectIntelligence(cwd, 6_000)).to.equal(undefined)
	})

	it("writes the three files atomically and reads them back", async () => {
		const written = await writeProjectIntelligenceFiles(cwd, {
			overview: "# Overview\n- Stack: TypeScript",
			patterns: "# Patterns\n## Conventions\n- Use tabs",
			progress: "# Progress\n- 2026-11-20: Initialized",
		})

		expect(written.map((file) => file.name)).to.deep.equal(["overview", "patterns", "progress"])
		const overview = await fs.readFile(getProjectIntelligenceFilePath(cwd, "overview"), "utf8")
		expect(overview).to.contain("TypeScript")

		const entries = await fs.readdir(path.join(cwd, ".project-ai"))
		expect(entries.some((entry) => entry.endsWith(".tmp"))).to.equal(false)

		const snapshot = await readProjectIntelligence(cwd, 6_000)
		expect(snapshot).to.not.equal(undefined)
		expect(snapshot?.files.length).to.equal(3)
		expect(snapshot?.totalChars).to.be.greaterThan(0)
	})

	it("applies per-file caps on write", async () => {
		const long = `# Overview\n${Array.from({ length: 400 }, (_, i) => `- line ${i} with some padding text`).join("\n")}`
		await writeProjectIntelligenceFiles(cwd, { overview: long })
		const written = await fs.readFile(getProjectIntelligenceFilePath(cwd, "overview"), "utf8")
		expect(written.length).to.be.lessThan(2_050)
	})

	it("reads only files that exist", async () => {
		await writeProjectIntelligenceFiles(cwd, { progress: "# Progress\n- a" })
		const snapshot = await readProjectIntelligence(cwd, 6_000)
		expect(snapshot?.files.map((file) => file.name)).to.deep.equal(["progress"])
	})

	it("scales section budgets when the global budget is tight", () => {
		const full = resolveSectionBudgets(6_000)
		expect(full.overview).to.equal(2_000)

		const pooled = resolveSectionBudgets(2_000)
		const total = pooled.overview + pooled.patterns + pooled.progress
		expect(total).to.be.lessThan(2_100)
		expect(pooled.overview).to.be.greaterThan(pooled.progress)
	})

	it("truncation keeps the heading and stays within budget", () => {
		const text = `# Overview\n${Array.from({ length: 100 }, () => "- bullet text here").join("\n")}`
		const truncated = truncateMarkdown(text, 200)
		expect(truncated.startsWith("# Overview")).to.equal(true)
		expect(truncated.length).to.be.lessThan(200)
	})
})

describe("Project Intelligence progress rolling trimmer", () => {
	it("keeps the newest bullets and drops duplicates", () => {
		const existing = "# Progress\n- older entry\n- Duplicate entry"
		const merged = mergeBullets(existing, ["newest entry", "duplicate entry"], {
			dated: true,
			now: Date.UTC(2026, 10, 20),
			maxBullets: 3,
		})
		const lines = merged.split("\n").filter((line) => line.startsWith("- "))
		expect(lines[0]).to.equal("- 2026-11-20: newest entry")
		expect(lines).to.include("- older entry")
		expect(lines.filter((line) => line.toLowerCase().includes("duplicate entry")).length).to.equal(1)
	})

	it("preserves section headings when merging pattern bullets", () => {
		const existing = "# Patterns\n\n## Architecture\n- Layers: core, ui\n\n## Conventions\n- Use tabs\n"
		const merged = mergeBullets(existing, ["Handlers implement IToolHandler"], { dated: false })
		expect(merged).to.contain("## Architecture")
		expect(merged).to.contain("## Conventions")
		expect(merged).to.contain("- Layers: core, ui")
		expect(merged).to.contain("- Use tabs")
		expect(merged).to.contain("- Handlers implement IToolHandler")
	})

	it("enforces bullet and character caps", () => {
		const progress = `# Progress\n${Array.from({ length: 40 }, (_, i) => `- entry ${i}`).join("\n")}`
		const trimmed = enforceRollingProgress(progress, 200, 5)
		const bullets = trimmed.split("\n").filter((line) => line.startsWith("- "))
		expect(bullets.length).to.be.at.most(5)
		expect(trimmed.length).to.be.at.most(200)
	})
})
