#!/usr/bin/env node
/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 *
 * Nightly / preview publish. Produces `vdevai-nightly` ("VdevAI (Nightly)")
 * with a timestamp version so it can be installed side by side with the stable
 * extension, then publishes the packaged artifact to the registries whose
 * tokens are present.
 *
 *   npm run publish:marketplace:nightly                  # package + publish
 *   npm run publish:marketplace:nightly -- --dry-run     # package only
 *   npm run publish:marketplace:nightly -- --pre-release # pre-release channel
 *
 * Deliberately does NOT rewrite contributed command ids. The extension
 * registers `vdevai.*` at runtime from src/custom/brand.ts; renaming ids in
 * package.json alone would leave every command unregistered. (The upstream
 * script this replaces rewrote them, and also renamed the package to
 * `cline-nightly`, which would have published a Cline-branded extension.)
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const packageJsonPath = path.join(root, "package.json")
// Keep the backup outside the repository: a file next to package.json would be
// packaged into the nightly VSIX (vsce only honours .vscodeignore, and a stray
// root file has shipped before).
const backupPath = path.join(os.tmpdir(), "vdevai-nightly-package.json")

const NIGHTLY_NAME = "vdevai-nightly"
const NIGHTLY_DISPLAY_NAME = "VdevAI (Nightly)"
const NIGHTLY_VSIX = "vdevai-nightly.vsix"

const args = process.argv.slice(2)
const dryRun = args.includes("--dry-run") || args.includes("-n")
const preRelease = args.includes("--pre-release")

const log = (message) => console.log(`[nightly] ${message}`)

function nextVersion(current) {
	const [major = "1", minor = "0"] = String(current).split(".")
	const timestamp = Math.floor(Date.now() / 1000)
	return `${major}.${minor}.${timestamp}`
}

function publish(packagePath) {
	const targets = []
	if (process.env.VSCE_PAT?.trim()) targets.push("marketplace")
	if (process.env.OVSX_PAT?.trim()) targets.push("openvsx")
	if (targets.length === 0) {
		log("no VSCE_PAT / OVSX_PAT set — artifact left in dist/ for a manual upload")
		return
	}
	for (const target of targets) {
		log(`publishing ${target}`)
		execFileSync(
			process.execPath,
			[path.join(root, "scripts", "publish-marketplace.mjs"), "--target", target, "--package", packagePath, ...(preRelease ? ["--pre-release"] : [])],
			{ cwd: root, stdio: "inherit", env: { ...process.env, VSCE_PAT: process.env.VSCE_PAT, OVSX_PAT: process.env.OVSX_PAT } },
		)
	}
}

function restore() {
	if (fs.existsSync(backupPath)) {
		fs.copyFileSync(backupPath, packageJsonPath)
		fs.unlinkSync(backupPath)
	}
}

fs.copyFileSync(packageJsonPath, backupPath)
process.on("exit", restore)
process.on("SIGINT", () => {
	restore()
	process.exit(130)
})

try {
	const original = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"))
	const version = nextVersion(original.version)
	const nightly = {
		...original,
		name: NIGHTLY_NAME,
		displayName: NIGHTLY_DISPLAY_NAME,
		version,
	}
	nightly.contributes = {
		...original.contributes,
		viewsContainers: original.contributes?.viewsContainers
			? {
					...original.contributes.viewsContainers,
					activitybar: (original.contributes.viewsContainers.activitybar ?? []).map((container) => ({
						...container,
						title: NIGHTLY_DISPLAY_NAME,
					})),
				}
			: undefined,
	}
	fs.writeFileSync(packageJsonPath, `${JSON.stringify(nightly, null, "\t")}\n`)
	log(`packaging ${NIGHTLY_NAME}@${version}`)

	const vsixPath = path.join(root, "dist", NIGHTLY_VSIX)
	fs.rmSync(vsixPath, { force: true })
	execFileSync(path.join(root, "node_modules", ".bin", "vsce"), ["package", "--no-dependencies", "--allow-package-all-secrets", "--out", vsixPath], {
		cwd: root,
		stdio: "inherit",
		env: { ...process.env, npm_config_script_shell: "/bin/true" },
	})
	log(`artifact: ${path.relative(root, vsixPath)}`)

	restore()
	if (dryRun) {
		log("dry run: packaged only")
	} else {
		publish(vsixPath)
	}
} finally {
	restore()
}
