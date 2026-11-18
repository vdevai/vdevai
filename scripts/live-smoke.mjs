#!/usr/bin/env node
/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 *
 * Live smoke test — only runs for providers whose key is in the environment.
 * Everything else is skipped, so this is safe in CI and for contributors with
 * no keys. This is the *only* place we talk to a real provider in tests.
 *
 *   GROQ_API_KEY=gsk_... GEMINI_API_KEY=AIza... npm run test:live
 */

import { execFileSync } from "node:child_process"
import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

const root = new URL("..", import.meta.url).pathname
const outDir = "/tmp/vdevai-contract"
mkdirSync(outDir, { recursive: true })

const out = join(outDir, "provider-key-test.mjs")
execFileSync(
	"npx",
	[
		"esbuild",
		"src/custom/pool/providerKeyTest.ts",
		"--bundle",
		"--platform=node",
		"--format=esm",
		"--alias:@=./src",
		`--outfile=${out}`,
		"--log-level=error",
	],
	{ cwd: root, stdio: "inherit" },
)
const { testProviderKey } = await import(pathToFileURL(out).href)

const targets = [
	{ provider: "groq", env: "GROQ_API_KEY" },
	{ provider: "gemini", env: "GEMINI_API_KEY" },
]

let ran = 0
let failed = 0
for (const { provider, env } of targets) {
	const key = process.env[env]
	if (!key) {
		console.log(`- ${provider}: skipped (${env} not set)`)
		continue
	}
	ran++
	process.stdout.write(`- ${provider}: `)
	const result = await testProviderKey(key, provider)
	if (result.ok) {
		console.log(`OK — ${result.model} toolSupport=${result.toolSupport}`)
		if (result.message) console.log(`    ${result.message}`)
	} else {
		failed++
		console.log(`FAILED — ${result.message}`)
	}
}

if (ran === 0) {
	console.log("\nno provider keys in env — nothing to do (this is expected in CI)")
	process.exit(0)
}
console.log(`\n${ran - failed}/${ran} live providers OK`)
process.exit(failed ? 1 : 0)
