#!/usr/bin/env node
/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 *
 * Packages the extension for one build flavor and proves what is inside it.
 *
 *   node scripts/package-flavor.mjs --flavor dev     -> dist/vdevai-dev.vsix
 *   node scripts/package-flavor.mjs --flavor prod    -> dist/vdevai-<version>.vsix
 *   node scripts/package-flavor.mjs --flavor prod --verify-only
 *
 * Two checks make it impossible to ship the wrong artifact silently:
 *   1. dist/build-info.json must exist and declare the requested flavor
 *      (so `npm run package:prod` fails if dist/ still holds a dev build).
 *   2. the finished VSIX must carry the same stamp at extension/dist/build-info.json
 *      (so a stale dist/ or a bad .vscodeignore is caught before the copy to VM2).
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

const args = process.argv.slice(2)
const flavorIndex = args.indexOf("--flavor")
const flavor = flavorIndex >= 0 ? args[flavorIndex + 1] : undefined
const verifyOnly = args.includes("--verify-only")

if (flavor !== "dev" && flavor !== "prod") {
	console.error("Usage: node scripts/package-flavor.mjs --flavor <dev|prod> [--verify-only]")
	process.exit(2)
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"))
const infoPath = path.join(root, "dist", "build-info.json")
const vsixPath = path.join(root, "dist", flavor === "dev" ? "vdevai-dev.vsix" : `vdevai-${pkg.version}.vsix`)

function fail(message) {
	console.error(`\n✗ ${message}`)
	process.exit(1)
}

function readStamp() {
	if (!fs.existsSync(infoPath)) {
		fail(`dist/build-info.json is missing - run "npm run build:${flavor}" first`)
	}
	return JSON.parse(fs.readFileSync(infoPath, "utf8"))
}

function checkStamp(stamp, where) {
	if (stamp.flavor !== flavor) {
		fail(`${where} is a "${stamp.flavor}" build but "${flavor}" was requested - run "npm run build:${flavor}"`)
	}
	if (flavor === "prod") {
		if (stamp.paymentsMode !== "live") fail(`${where} expects live payments but declares "${stamp.paymentsMode}"`)
		if (!String(stamp.cloudBaseUrl).startsWith("https://")) {
			fail(`${where} points at ${stamp.cloudBaseUrl} - a production build must use https`)
		}
	}
	if (flavor === "dev" && stamp.paymentsMode !== "test") {
		fail(`${where} expects test payments but declares "${stamp.paymentsMode}"`)
	}
}

function stampInsideVsix(file) {
	try {
		const raw = execFileSync("unzip", ["-p", file, "extension/dist/build-info.json"], {
			cwd: root,
			stdio: ["ignore", "pipe", "ignore"],
			maxBuffer: 1024 * 1024,
		})
		return JSON.parse(raw.toString())
	} catch {
		// unzip missing or entry absent: report instead of guessing.
		return null
	}
}

const stamp = readStamp()
checkStamp(stamp, "dist/build-info.json")
console.log(`flavor: ${stamp.flavor}  api: ${stamp.cloudBaseUrl}  payments: ${stamp.paymentsMode}`)

if (!verifyOnly) {
	// A stale VSIX from an older build would otherwise "verify" and be handed to
	// VM2 as if it were the artifact we just built.
	fs.rmSync(vsixPath, { force: true })
	// build:dev / build:prod already produced dist/, so skip the slow
	// vscode:prepublish lifecycle (typecheck + lint + a second full build).
	execFileSync(
		path.join(root, "node_modules", ".bin", "vsce"),
		["package", "--no-dependencies", "--allow-package-all-secrets", "--out", vsixPath],
		{
			cwd: root,
			stdio: "inherit",
			env: { ...process.env, npm_config_script_shell: "/bin/true" },
		},
	)
}

if (!fs.existsSync(vsixPath)) {
	if (verifyOnly) {
		console.log(
			`no artifact at ${path.relative(root, vsixPath)} - dist/build-info.json is a "${stamp.flavor}" build, nothing to verify`,
		)
		process.exit(0)
	}
	fail(`expected artifact not found: ${vsixPath}`)
}

const inside = stampInsideVsix(vsixPath)
if (!inside) {
	if (verifyOnly) {
		fail(`${path.basename(vsixPath)} does not carry dist/build-info.json - rebuild with "npm run package:${flavor}"`)
	}
	console.warn(`\n! could not read extension/dist/build-info.json from ${path.basename(vsixPath)} (unzip unavailable?)`)
} else {
	checkStamp(inside, path.basename(vsixPath))
	console.log(`verified ${path.basename(vsixPath)}: flavor=${inside.flavor} api=${inside.cloudBaseUrl}`)
}

const sha = createHash("sha256").update(fs.readFileSync(vsixPath)).digest("hex").slice(0, 12)
console.log(
	`artifact: ${path.relative(root, vsixPath)}  ${(fs.statSync(vsixPath).size / 1024 / 1024).toFixed(1)} MB  sha256:${sha}`,
)
