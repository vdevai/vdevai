#!/usr/bin/env node
/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 *
 * Publishes the artifact that was already packaged and verified — never a
 * fresh build. Uploading the same file to both registries keeps the Marketplace
 * and Open VSX installs byte-identical.
 *
 *   node scripts/publish-marketplace.mjs --target marketplace
 *   node scripts/publish-marketplace.mjs --target openvsx --pre-release
 *   node scripts/publish-marketplace.mjs --target both --package dist/vdevai-1.0.0.vsix
 *
 * Tokens are read from VSCE_PAT / OVSX_PAT. The default operator flow is a
 * manual browser upload, so a missing token is a skip, not a failure, unless
 * --require-token is passed.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"))
const args = process.argv.slice(2)
const valueOf = (flag, fallback) => {
	const index = args.indexOf(flag)
	return index >= 0 ? args[index + 1] : fallback
}

const target = valueOf("--target", "both")
const preRelease = args.includes("--pre-release")
const requireToken = args.includes("--require-token")
const dryRun = args.includes("--dry-run")
const vsixPath = path.resolve(root, valueOf("--package", path.join("dist", `vdevai-${pkg.version}.vsix`)))

if (!["marketplace", "openvsx", "both"].includes(target)) {
	console.error('Usage: --target <marketplace|openvsx|both>')
	process.exit(2)
}

function run(command, commandArgs, extraEnv = {}) {
	execFileSync(command, commandArgs, { cwd: root, stdio: "inherit", env: { ...process.env, ...extraEnv } })
}

// 1. Never publish an artifact we have not proved is a production build.
run(process.execPath, [path.join(root, "scripts", "verify-vsix.mjs"), "--package", vsixPath])

const size = (fs.statSync(vsixPath).size / 1024 / 1024).toFixed(1)
console.log(`artifact: ${path.relative(root, vsixPath)} (${size} MB)`)
if (dryRun) {
	console.log("dry run: verification passed, nothing was uploaded")
	process.exit(0)
}

let published = 0
const skipped = []

if (target === "marketplace" || target === "both") {
	const token = process.env.VSCE_PAT?.trim()
	if (!token) {
		skipped.push(["VS Code Marketplace", "VSCE_PAT"])
	} else {
		const commandArgs = ["exec", "--", "vsce", "publish", "--packagePath", vsixPath, "--skip-duplicate"]
		if (preRelease) commandArgs.push("--pre-release")
		run("npm", commandArgs, { VSCE_PAT: token })
		published++
	}
}

if (target === "openvsx" || target === "both") {
	const token = process.env.OVSX_PAT?.trim()
	if (!token) {
		skipped.push(["Open VSX", "OVSX_PAT"])
	} else {
		const commandArgs = ["--yes", "ovsx@latest", "publish", vsixPath, "-p", token]
		if (preRelease) commandArgs.push("--pre-release")
		run("npx", commandArgs)
		published++
	}
}

for (const [registry, variable] of skipped) {
	const message = `${registry}: ${variable} is not set, skipping`
	if (requireToken) {
		console.error(`✖ ${message} (--require-token)`)
		process.exit(1)
	}
	console.log(`- ${message} (upload ${path.basename(vsixPath)} manually)`)
}

if (published === 0 && !requireToken) {
	console.log("nothing was published; the verified VSIX is ready for a manual upload")
}
