import { expect } from "chai"
import fs from "fs/promises"
import { afterEach, beforeEach, describe, it } from "mocha"
import os from "os"
import * as path from "path"
import { buildLocalSkeleton } from "../skeleton"

describe("Project Intelligence local skeleton", () => {
	let cwd: string

	beforeEach(async () => {
		cwd = await fs.mkdtemp(path.join(os.tmpdir(), "vdev-pi-skeleton-"))
	})

	afterEach(async () => {
		await fs.rm(cwd, { recursive: true, force: true })
	})

	it("describes a node project from package.json", async () => {
		await fs.writeFile(
			path.join(cwd, "package.json"),
			JSON.stringify({
				name: "demo",
				scripts: { build: "tsc", test: "mocha", lint: "biome lint" },
				dependencies: { react: "^18.0.0", express: "^4.0.0" },
				devDependencies: { typescript: "^5.0.0", mocha: "^10.0.0" },
			}),
			"utf8",
		)
		await fs.writeFile(path.join(cwd, "tsconfig.json"), "{}", "utf8")
		await fs.mkdir(path.join(cwd, "src"))
		await fs.writeFile(path.join(cwd, "src", "index.ts"), "", "utf8")
		await fs.mkdir(path.join(cwd, "node_modules"))

		const skeleton = await buildLocalSkeleton(cwd, { now: Date.UTC(2026, 10, 20) })

		expect(skeleton.overview).to.contain("Node.js")
		expect(skeleton.overview).to.contain("TypeScript")
		expect(skeleton.overview).to.contain("React")
		expect(skeleton.overview).to.contain("Express")
		expect(skeleton.overview).to.contain("build: `npm run build`")
		expect(skeleton.overview).to.contain("test: `npm run test`")
		expect(skeleton.overview).to.contain("`src/`")
		expect(skeleton.overview).to.not.contain("node_modules")
		expect(skeleton.overview).to.contain("src/index.ts")

		expect(skeleton.patterns).to.contain("# Patterns")
		expect(skeleton.progress).to.contain("2026-11-20")
		expect(skeleton.progress).to.contain("initialized from local manifests")
	})

	it("describes a python project", async () => {
		await fs.writeFile(
			path.join(cwd, "pyproject.toml"),
			'[project]\nname = "demo"\ndependencies = ["fastapi>=0.1", "pytest>=8"]\n',
			"utf8",
		)
		const skeleton = await buildLocalSkeleton(cwd)
		expect(skeleton.overview).to.contain("Python")
		expect(skeleton.overview).to.contain("FastAPI")
		expect(skeleton.overview).to.contain("pytest")
	})

	it("describes a go project with its module and go version", async () => {
		await fs.writeFile(path.join(cwd, "go.mod"), "module example.com/demo\n\ngo 1.22\n", "utf8")
		const skeleton = await buildLocalSkeleton(cwd)
		expect(skeleton.overview).to.contain("Go 1.22")
		expect(skeleton.overview).to.contain("go test ./...")
	})

	it("still produces a usable skeleton for an empty directory", async () => {
		const skeleton = await buildLocalSkeleton(cwd)
		expect(skeleton.overview).to.contain("# Overview")
		expect(skeleton.overview).to.contain("not detected")
		expect(skeleton.patterns).to.contain("(fill in during /init-pi)")
	})
})
