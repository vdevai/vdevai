/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import fs from "fs/promises"
import * as path from "path"
import { PI_ENTRY_POINT_CANDIDATES, PI_IGNORED_DIRS } from "./constants"
import { formatDate } from "./store"

export interface LocalSkeleton {
	overview: string
	patterns: string
	progress: string
}

const FRAMEWORK_LABELS: Record<string, string> = {
	react: "React",
	"react-dom": "React",
	next: "Next.js",
	vue: "Vue",
	nuxt: "Nuxt",
	svelte: "Svelte",
	"@sveltejs/kit": "SvelteKit",
	angular: "Angular",
	"@angular/core": "Angular",
	express: "Express",
	fastify: "Fastify",
	koa: "Koa",
	"@nestjs/core": "NestJS",
	electron: "Electron",
	vscode: "VS Code extension",
	jest: "Jest",
	vitest: "Vitest",
	mocha: "Mocha",
	playwright: "Playwright",
	"@playwright/test": "Playwright",
	tailwindcss: "Tailwind CSS",
	prisma: "Prisma",
	"@prisma/client": "Prisma",
	"drizzle-orm": "Drizzle ORM",
	typescript: "TypeScript",
	esbuild: "esbuild",
	vite: "Vite",
	webpack: "Webpack",
	rollup: "Rollup",
	graphql: "GraphQL",
	trpc: "tRPC",
	"@trpc/server": "tRPC",
}

const DIR_NOTES: Record<string, string> = {
	src: "source code",
	app: "application code",
	lib: "library code",
	pages: "routes/pages",
	components: "UI components",
	api: "API layer",
	server: "server code",
	test: "tests",
	tests: "tests",
	docs: "documentation",
	"webview-ui": "React sidebar UI",
	cli: "CLI package",
	proto: "protobuf contracts",
	scripts: "build/test scripts",
	evals: "evaluation fixtures",
	assets: "static assets",
	walkthrough: "onboarding content",
}

async function readText(filePath: string): Promise<string> {
	try {
		return await fs.readFile(filePath, "utf8")
	} catch {
		return ""
	}
}

async function fileExists(filePath: string): Promise<boolean> {
	try {
		await fs.access(filePath)
		return true
	} catch {
		return false
	}
}

function readJson(text: string): Record<string, any> | undefined {
	if (!text.trim()) {
		return undefined
	}
	try {
		return JSON.parse(text)
	} catch {
		return undefined
	}
}

function unique(values: string[]): string[] {
	return [...new Set(values.filter(Boolean))]
}

function bulletList(values: string[]): string {
	return values.length ? values.map((value) => `- ${value}`).join("\n") : "- (none detected)"
}

async function listTopLevelDirs(cwd: string): Promise<string[]> {
	try {
		const entries = await fs.readdir(cwd, { withFileTypes: true })
		return entries
			.filter((entry) => entry.isDirectory())
			.map((entry) => entry.name)
			.filter((name) => !PI_IGNORED_DIRS.has(name) && !name.startsWith("."))
			.sort((a, b) => a.localeCompare(b))
			.slice(0, 20)
	} catch {
		return []
	}
}

async function findEntryPoints(cwd: string): Promise<string[]> {
	const found: string[] = []
	for (const candidate of PI_ENTRY_POINT_CANDIDATES) {
		if (await fileExists(path.join(cwd, candidate))) {
			found.push(candidate)
			if (found.length >= 5) {
				break
			}
		}
	}
	return found
}

interface ManifestFacts {
	stack: string[]
	frameworks: string[]
	name?: string
	commands: string[]
	dependencies: string[]
}

async function detectPackageManager(cwd: string): Promise<string> {
	if (await fileExists(path.join(cwd, "pnpm-lock.yaml"))) return "pnpm"
	if (await fileExists(path.join(cwd, "yarn.lock"))) return "yarn"
	if (await fileExists(path.join(cwd, "bun.lockb"))) return "bun"
	return "npm"
}

async function readNodeFacts(cwd: string): Promise<ManifestFacts | undefined> {
	const text = await readText(path.join(cwd, "package.json"))
	const pkg = readJson(text)
	if (!pkg) {
		return undefined
	}

	const deps = Object.keys({ ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) })
	const frameworks = unique(deps.map((dep) => FRAMEWORK_LABELS[dep]).filter(Boolean))
	const packageManager = await detectPackageManager(cwd)
	const run = (script: string) => (packageManager === "npm" ? `npm run ${script}` : `${packageManager} ${script}`)
	const scripts: Record<string, string> = pkg.scripts ?? {}

	const commands: string[] = [packageManager === "npm" ? "npm install" : `${packageManager} install`]
	for (const script of ["build", "test", "lint", "check-types", "typecheck", "format", "dev", "start"]) {
		if (typeof scripts[script] === "string") {
			commands.push(`${script}: \`${run(script)}\``)
		}
	}

	const stack = ["Node.js"]
	if ((await fileExists(path.join(cwd, "tsconfig.json"))) || deps.includes("typescript")) {
		stack.push("TypeScript")
	} else if (typeof pkg.type === "string" && pkg.type === "module") {
		stack.push("ESM")
	}

	return {
		stack,
		frameworks,
		name: typeof pkg.name === "string" ? pkg.name : undefined,
		commands,
		dependencies: deps,
	}
}

function readPythonFacts(pyproject: string): ManifestFacts {
	const facts: ManifestFacts = { stack: ["Python"], frameworks: [], commands: [], dependencies: [] }
	const nameMatch = /^\s*name\s*=\s*"([^"]+)"/m.exec(pyproject)
	if (nameMatch) {
		facts.name = nameMatch[1]
	}

	const depsBlock = /dependencies\s*=\s*\[([\s\S]*?)\]/m.exec(pyproject)
	if (depsBlock?.[1]) {
		facts.dependencies = [...depsBlock[1].matchAll(/"([A-Za-z0-9_.-]+)/g)].map((m) => m[1] as string)
	}
	for (const [dep, label] of Object.entries({
		django: "Django",
		flask: "Flask",
		fastapi: "FastAPI",
		pytest: "pytest",
		ruff: "Ruff",
		sqlalchemy: "SQLAlchemy",
		pydantic: "Pydantic",
	})) {
		if (facts.dependencies.some((value) => value.toLowerCase().includes(dep))) {
			facts.frameworks.push(label)
		}
	}

	facts.commands = ["install: `pip install -e .`", "test: `pytest`", "lint: `ruff check .`"]
	return facts
}

function readCargoFacts(cargo: string): ManifestFacts {
	const facts: ManifestFacts = { stack: ["Rust"], frameworks: [], commands: [], dependencies: [] }
	const nameMatch = /^\s*name\s*=\s*"([^"]+)"/m.exec(cargo)
	if (nameMatch) {
		facts.name = nameMatch[1]
	}
	const depsSection = /\[dependencies\]([\s\S]*?)(?:\n\[|$)/.exec(cargo)
	if (depsSection?.[1]) {
		facts.dependencies = [...depsSection[1].matchAll(/^([A-Za-z0-9_-]+)\s*=/gm)].map((m) => m[1] as string)
	}
	facts.commands = ["build: `cargo build`", "test: `cargo test`", "lint: `cargo clippy`"]
	return facts
}

function readGoFacts(goMod: string): ManifestFacts {
	const facts: ManifestFacts = { stack: ["Go"], frameworks: [], commands: [], dependencies: [] }
	const moduleMatch = /^module\s+(\S+)/m.exec(goMod)
	if (moduleMatch) {
		facts.name = moduleMatch[1]
	}
	const versionMatch = /^go\s+(\S+)/m.exec(goMod)
	if (versionMatch) {
		facts.stack = [`Go ${versionMatch[1]}`]
	}
	const requires = [...goMod.matchAll(/^\s*(?:require\s+)?([a-z0-9.-]+\.[a-z]{2,}\/[^\s]+)\s+v\d/gm)].map((m) => m[1] as string)
	facts.dependencies = unique(requires).slice(0, 12)
	facts.commands = ["build: `go build ./...`", "test: `go test ./...`"]
	return facts
}

async function collectFacts(cwd: string): Promise<ManifestFacts> {
	const merged: ManifestFacts = { stack: [], frameworks: [], commands: [], dependencies: [] }
	const add = (facts?: ManifestFacts) => {
		if (!facts) {
			return
		}
		merged.stack.push(...facts.stack)
		merged.frameworks.push(...facts.frameworks)
		merged.commands.push(...facts.commands)
		merged.dependencies.push(...facts.dependencies)
		merged.name = merged.name ?? facts.name
	}

	add(await readNodeFacts(cwd))
	const pyprojectPath = path.join(cwd, "pyproject.toml")
	if (await fileExists(pyprojectPath)) {
		add(readPythonFacts(await readText(pyprojectPath)))
	}
	const cargoPath = path.join(cwd, "Cargo.toml")
	if (await fileExists(cargoPath)) {
		add(readCargoFacts(await readText(cargoPath)))
	}
	const goModPath = path.join(cwd, "go.mod")
	if (await fileExists(goModPath)) {
		add(readGoFacts(await readText(goModPath)))
	}

	merged.stack = unique(merged.stack)
	merged.frameworks = unique(merged.frameworks)
	merged.commands = unique(merged.commands)
	merged.dependencies = unique(merged.dependencies)
	return merged
}

/**
 * Builds a deterministic skeleton from manifests and the directory listing.
 * Runs in milliseconds and costs zero tokens, so initialization always produces
 * something useful even when the model is rate-limited.
 */
export async function buildLocalSkeleton(cwd: string, options: { now?: number } = {}): Promise<LocalSkeleton> {
	const now = options.now ?? Date.now()
	const facts = await collectFacts(cwd)
	const dirs = await listTopLevelDirs(cwd)
	const entryPoints = await findEntryPoints(cwd)

	const stackLine = facts.stack.length ? facts.stack.join(" · ") : "not detected"
	const frameworkLine = facts.frameworks.length ? facts.frameworks.join(", ") : "none detected"

	const overview = [
		"# Overview",
		"",
		"_Generated locally by VdevAI Project Intelligence. Keep under 2,000 characters._",
		"",
		"## Stack",
		`- ${stackLine}`,
		`- Frameworks/tools: ${frameworkLine}`,
		"",
		"## Layout",
		dirs.length ? bulletList(dirs.map((dir) => `\`${dir}/\`${DIR_NOTES[dir] ? ` — ${DIR_NOTES[dir]}` : ""}`)) : "- (empty)",
		"",
		"## Commands",
		facts.commands.length ? bulletList(facts.commands) : "- (not detected)",
		"",
		"## Entry points",
		entryPoints.length ? bulletList(entryPoints.map((entry) => `\`${entry}\``)) : "- (not detected)",
	].join("\n")

	const patterns = [
		"# Patterns",
		"",
		"_Architecture, conventions and gotchas. Keep under 2,500 characters._",
		"",
		"## Architecture",
		"- (fill in during /init-pi)",
		"",
		"## Conventions",
		"- (fill in during /init-pi)",
		"",
		"## Gotchas",
		"- (fill in during /init-pi)",
	].join("\n")

	const progress = [
		"# Progress",
		"",
		`- ${formatDate(now)}: Project Intelligence initialized from local manifests. Run /init-pi to enrich.`,
	].join("\n")

	return { overview, patterns, progress }
}
