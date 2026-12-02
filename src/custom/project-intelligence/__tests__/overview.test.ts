import { expect } from "chai"
import fs from "fs/promises"
import { afterEach, beforeEach, describe, it } from "mocha"
import os from "os"
import * as path from "path"
import {
	isProjectIntelligenceOverviewStale,
	mergeOverviewSkeleton,
	newestManifestMtime,
	refreshProjectIntelligenceOverviewIfStale,
} from "../overview"
import { readProjectIntelligence, writeProjectIntelligenceFiles } from "../store"

const SKELETON = `# Overview

## Stack
- Node.js
- TypeScript

## Layout
- \`src/\` — source code

## Commands
- build: \`npm run build\`

## Entry points
- \`src/index.ts\``

describe("Project Intelligence overview refresh", () => {
	let cwd: string

	beforeEach(async () => {
		cwd = await fs.mkdtemp(path.join(os.tmpdir(), "vdev-pi-overview-"))
	})

	afterEach(async () => {
		await fs.rm(cwd, { recursive: true, force: true })
	})

	it("replaces section bodies while preserving custom sections", () => {
		const existing = `# Overview

## Stack
- Old stack

## Notes
- Keep this custom note

## Commands
- old: \`old\``

		const merged = mergeOverviewSkeleton(existing, SKELETON)
		expect(merged).to.contain("## Stack")
		expect(merged).to.contain("Node.js")
		expect(merged).to.not.contain("Old stack")
		expect(merged).to.contain("Keep this custom note")
		expect(merged).to.contain("## Commands")
		expect(merged).to.contain("npm run build")
		expect(merged).to.not.contain("old: `old`")
	})

	it("refreshes the flat overview format produced by /init-pi", () => {
		const existing = `# Overview
- Stack: Old stack
- Layout:
  - old layout
- Commands:
  - old: \`old\`
- Entry points:
  - old.ts
## Notes
- Custom note`

		const merged = mergeOverviewSkeleton(existing, SKELETON)
		expect(merged).to.contain("Node.js")
		expect(merged).to.contain("`src/`")
		expect(merged).to.contain("npm run build")
		expect(merged).to.contain("Custom note")
		expect(merged).to.not.contain("Old stack")
		expect(merged).to.not.contain("old.ts")
	})

	it("returns the skeleton unchanged for an empty overview", () => {
		expect(mergeOverviewSkeleton("", SKELETON)).to.equal(SKELETON)
	})

	it("does nothing when the folder is not initialized", async () => {
		const result = await refreshProjectIntelligenceOverviewIfStale(cwd)
		expect(result).to.deep.equal({ refreshed: false, reason: "not-initialized" })
		let exists = true
		try {
			await fs.stat(path.join(cwd, ".project-ai"))
		} catch {
			exists = false
		}
		expect(exists).to.equal(false)
	})

	it("creates a missing overview when the folder already exists", async () => {
		await fs.mkdir(path.join(cwd, ".project-ai"))
		await fs.writeFile(path.join(cwd, "package.json"), JSON.stringify({ scripts: { build: "tsc" } }), "utf8")

		const result = await refreshProjectIntelligenceOverviewIfStale(cwd, { now: Date.UTC(2026, 10, 20) })
		expect(result).to.deep.equal({ refreshed: true, reason: "missing" })

		const snapshot = await readProjectIntelligence(cwd, 6_000)
		expect(snapshot?.overview).to.contain("# Overview")
		expect(snapshot?.overview).to.contain("npm run build")
	})

	it("detects a newer manifest and refreshes overview.md", async () => {
		await fs.writeFile(path.join(cwd, "package.json"), JSON.stringify({ scripts: { build: "tsc", test: "mocha" } }), "utf8")
		await writeProjectIntelligenceFiles(cwd, { overview: "# Overview\n- custom" })
		const overviewPath = path.join(cwd, ".project-ai", "overview.md")
		const old = new Date("2020-01-01T00:00:00Z")
		await fs.utimes(overviewPath, old, old)

		expect(await newestManifestMtime(cwd)).to.be.a("number")
		expect(await isProjectIntelligenceOverviewStale(cwd)).to.equal(true)

		const result = await refreshProjectIntelligenceOverviewIfStale(cwd, { now: Date.UTC(2026, 10, 20) })
		expect(result).to.deep.equal({ refreshed: true, reason: "stale" })

		const overview = await fs.readFile(overviewPath, "utf8")
		expect(overview).to.contain("npm run build")
		expect(overview).to.contain("custom")
		expect(await isProjectIntelligenceOverviewStale(cwd)).to.equal(false)
	})

	it("leaves a fresh overview alone", async () => {
		await fs.writeFile(path.join(cwd, "package.json"), "{}", "utf8")
		await writeProjectIntelligenceFiles(cwd, { overview: "# Overview\n- current" })
		const overviewPath = path.join(cwd, ".project-ai", "overview.md")
		const future = new Date(Date.now() + 60_000)
		await fs.utimes(overviewPath, future, future)

		const before = await fs.readFile(overviewPath, "utf8")
		const result = await refreshProjectIntelligenceOverviewIfStale(cwd)
		expect(result).to.deep.equal({ refreshed: false, reason: "fresh" })
		expect(await fs.readFile(overviewPath, "utf8")).to.equal(before)
	})
})
