import { expect } from "chai"
import fs from "fs/promises"
import { afterEach, beforeEach, describe, it } from "mocha"
import os from "os"
import * as path from "path"
import { buildProjectIntelligenceContext, collectEditedFiles, flushProjectIntelligenceBeforeCompaction } from "../lifecycle"
import { formatProjectIntelligenceBlock, hasProjectIntelligenceBlock, resolveProjectIntelligenceBudget } from "../promptBlock"
import { mergeIntoProjectIntelligence, readProjectIntelligence, writeProjectIntelligenceFiles } from "../store"

describe("Project Intelligence prompt block", () => {
	it("uses the pooled budget for omniroute and compact prompts", () => {
		expect(resolveProjectIntelligenceBudget("anthropic")).to.equal(6_000)
		expect(resolveProjectIntelligenceBudget("omniroute")).to.equal(2_000)
		expect(resolveProjectIntelligenceBudget("anthropic", true)).to.equal(2_000)
	})

	it("formats headings, budget metadata and the maintenance instruction", async () => {
		const snapshot = await readFromFixture()
		const block = formatProjectIntelligenceBlock(snapshot)

		expect(block.startsWith("<project_intelligence")).to.equal(true)
		expect(block).to.contain('dir=".project-ai"')
		expect(block).to.contain("## Overview")
		expect(block).to.contain("## Patterns")
		expect(block).to.contain("## Progress")
		expect(block).to.contain("<pi_update>")
		// The section file's own `# Heading` must not be duplicated.
		expect((block.match(/Overview/g) ?? []).length).to.equal(1)
		expect(hasProjectIntelligenceBlock(block)).to.equal(true)
	})

	it("omits empty sections", async () => {
		const snapshot = await readFromFixture({ patterns: "" })
		const block = formatProjectIntelligenceBlock(snapshot)
		expect(block).to.not.contain("## Patterns")
		expect(block).to.contain("## Overview")
	})
})

describe("Project Intelligence lifecycle helpers", () => {
	let cwd: string

	beforeEach(async () => {
		cwd = await fs.mkdtemp(path.join(os.tmpdir(), "vdev-pi-life-"))
	})

	afterEach(async () => {
		await fs.rm(cwd, { recursive: true, force: true })
	})

	it("returns undefined when disabled or uninitialized", async () => {
		expect(await buildProjectIntelligenceContext(cwd, { enabled: false })).to.equal(undefined)
		expect(await buildProjectIntelligenceContext(cwd, { enabled: true })).to.equal(undefined)

		await writeProjectIntelligenceFiles(cwd, { overview: "# Overview\n- Stack: Go" })
		const block = await buildProjectIntelligenceContext(cwd, { enabled: true })
		expect(block).to.contain("Stack: Go")
	})

	it("collects edited files from tool messages and patch headers", () => {
		const files = collectEditedFiles([
			{ type: "say", say: "tool", text: JSON.stringify({ tool: "editedExistingFile", path: "src/a.ts" }) },
			{ type: "say", say: "tool", text: JSON.stringify({ tool: "applyPatch", content: "*** Update File: src/b.ts" }) },
			{ type: "say", say: "tool", text: JSON.stringify({ tool: "readFile", path: "src/read.ts" }) },
			{ type: "say", say: "tool", text: "not json" },
			{ type: "ask", say: "tool", text: JSON.stringify({ tool: "editedExistingFile", path: "src/c.ts" }) },
		])
		expect(files).to.deep.equal(["src/a.ts", "src/b.ts"])
	})

	it("flushes summary milestones into progress.md", async () => {
		await writeProjectIntelligenceFiles(cwd, { progress: "# Progress" })
		await flushProjectIntelligenceBeforeCompaction({
			cwd,
			summary: "4. Problem Solving:\n- Fixed the cache invalidation bug\n5. Pending Tasks:\n- Ship the badge",
			now: Date.UTC(2026, 10, 20),
		})
		const snapshot = await readProjectIntelligence(cwd, 6_000)
		expect(snapshot?.progress).to.contain("2026-11-20: Fixed the cache invalidation bug")
		expect(snapshot?.progress).to.contain("Ship the badge")
	})

	it("merges pattern updates without duplicating entries", async () => {
		await writeProjectIntelligenceFiles(cwd, { patterns: "# Patterns" })
		await mergeIntoProjectIntelligence(cwd, { patterns: ["Use tabs, never spaces"] })
		await mergeIntoProjectIntelligence(cwd, { patterns: ["use tabs, never spaces.", "Handlers implement IToolHandler"] })
		const snapshot = await readProjectIntelligence(cwd, 6_000)
		const occurrences = (snapshot?.patterns.match(/use tabs, never spaces/gi) ?? []).length
		expect(occurrences).to.equal(1)
		expect(snapshot?.patterns).to.contain("IToolHandler")
	})
})

async function readFromFixture(overrides: { patterns?: string } = {}) {
	const cwd = await fs.mkdtemp(path.join(os.tmpdir(), "vdev-pi-block-"))
	try {
		await writeProjectIntelligenceFiles(cwd, {
			overview: "# Overview\n- Stack: TypeScript",
			patterns: overrides.patterns ?? "# Patterns\n- Use tabs",
			progress: "# Progress\n- 2026-11-20: Started",
		})
		const snapshot = await readProjectIntelligence(cwd, 6_000)
		if (!snapshot) {
			throw new Error("snapshot missing")
		}
		return snapshot
	} finally {
		await fs.rm(cwd, { recursive: true, force: true })
	}
}
