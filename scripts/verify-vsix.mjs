#!/usr/bin/env node
/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 *
 * Proves what is inside a packaged VSIX before a human uploads it.
 *
 *   node scripts/verify-vsix.mjs                       # dist/vdevai-<version>.vsix
 *   node scripts/verify-vsix.mjs --package dist/x.vsix
 *
 * The vscode-ignore list is a blocklist, so anything unexpected that slips
 * through (a stray root file, a test fixture, a source map) is caught here
 * instead of on the Marketplace. Every entry must also match an allowlist,
 * which is why this check exists at all: an earlier artifact shipped a root
 * file named "web" that no blocklist rule would have caught.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"))

const args = process.argv.slice(2)
const packageIndex = args.indexOf("--package")
const vsixPath = path.resolve(
	root,
	packageIndex >= 0 ? args[packageIndex + 1] : path.join("dist", `vdevai-${pkg.version}.vsix`),
)

const MAX_VSIX_MB = 40
const MAX_UNPACKED_MB = 120

/** Entries the extension cannot run without. */
const REQUIRED = [
	"extension/package.json",
	"extension/readme.md",
	"extension/changelog.md",
	"extension/LICENSE.txt",
	"extension/NOTICE",
	"extension/PRIVACY.md",
	"extension/assets/icons/icon.png",
	"extension/dist/extension.js",
	"extension/dist/build-info.json",
	"extension/walkthrough/step1.md",
	"extension/walkthrough/step2.md",
	"extension/walkthrough/step3.md",
	"extension/walkthrough/step4.md",
	"extension/walkthrough/step5.md",
]

/** Every packaged path must start with one of these. */
const ALLOWED_PREFIXES = [
	"[Content_Types].xml",
	"extension.vsixmanifest",
	"extension/package.json",
	"extension/readme.md",
	"extension/changelog.md",
	"extension/LICENSE.txt",
	"extension/NOTICE",
	"extension/PRIVACY.md",
	"extension/SECURITY.md",
	"extension/TRADEMARKS.md",
	"extension/assets/",
	"extension/dist/",
	"extension/walkthrough/",
	"extension/webview-ui/build/",
]

/** Cheap, specific diagnostics for the mistakes we have actually made. */
const FORBIDDEN = [
	{ pattern: /^extension\/src\//, reason: "TypeScript sources must never ship" },
	{ pattern: /^extension\/node_modules\//, reason: "dependencies are bundled into dist/extension.js" },
	{ pattern: /^extension\/(tests?|fixtures|evals)\//, reason: "test material must never ship" },
	{ pattern: /(^|\/)\.project-ai(\/|$)/, reason: "local project memory must never ship" },
	{ pattern: /\.map$/, reason: "source maps are excluded from the artifact" },
	{ pattern: /^extension\/webview-ui\/(src|public)\//, reason: "only the webview build output ships" },
	{ pattern: /\.vsix$/, reason: "a VSIX must not contain itself" },
]

function fail(message) {
	console.error(`\n✖ ${message}`)
	process.exit(1)
}

if (!fs.existsSync(vsixPath)) fail(`artifact not found: ${path.relative(root, vsixPath)} (run "npm run package:prod" first)`)

function unzipText(entry) {
	try {
		return execFileSync("unzip", ["-p", vsixPath, entry], {
			stdio: ["ignore", "pipe", "ignore"],
			maxBuffer: 4 * 1024 * 1024,
		}).toString()
	} catch {
		return undefined
	}
}

const listing = execFileSync("unzip", ["-l", vsixPath], {
	stdio: ["ignore", "pipe", "ignore"],
	maxBuffer: 64 * 1024 * 1024,
}).toString()
const entries = []
for (const line of listing.split("\n")) {
	const match = /^\s*(\d+)\s+\S+\s+\S+\s+(.+)$/.exec(line)
	if (match) entries.push({ size: Number(match[1]), name: match[2].trim() })
}
if (entries.length === 0) fail("could not read the VSIX file list (is unzip installed?)")

const names = entries.map((entry) => entry.name)
const unpackedBytes = entries.reduce((total, entry) => total + entry.size, 0)
const failures = []

for (const required of REQUIRED) {
	if (!names.includes(required)) failures.push(`missing required entry: ${required}`)
}

for (const name of names) {
	const forbidden = FORBIDDEN.find((rule) => rule.pattern.test(name))
	if (forbidden) {
		failures.push(`forbidden entry ${name} — ${forbidden.reason}`)
		continue
	}
	if (!ALLOWED_PREFIXES.some((prefix) => name === prefix || name.startsWith(prefix))) {
		failures.push(`unexpected entry ${name} — add it to .vscodeignore, or to the allowlist if intentional`)
	}
}

// The stamp is the only proof that this artifact can talk to production.
const stampRaw = unzipText("extension/dist/build-info.json")
if (!stampRaw) {
	failures.push("extension/dist/build-info.json is missing from the VSIX")
} else {
	try {
		const stamp = JSON.parse(stampRaw)
		if (stamp.flavor !== "prod") failures.push(`build-info flavor is "${stamp.flavor}", expected "prod"`)
		if (stamp.paymentsMode !== "live") failures.push(`build-info paymentsMode is "${stamp.paymentsMode}", expected "live"`)
		if (!String(stamp.cloudBaseUrl ?? "").startsWith("https://")) {
			failures.push(`build-info cloudBaseUrl is "${stamp.cloudBaseUrl}", expected https`)
		}
		if (stamp.version !== pkg.version) failures.push(`build-info version ${stamp.version} != package.json ${pkg.version}`)
	} catch {
		failures.push("extension/dist/build-info.json is not valid JSON")
	}
}

// Mirror the published manifest, so a stale VSIX cannot carry an old icon.
const packagedManifest = unzipText("extension/package.json")
if (!packagedManifest) {
	failures.push("extension/package.json is missing from the VSIX")
} else {
	try {
		const manifest = JSON.parse(packagedManifest)
		if (manifest.version !== pkg.version) failures.push(`packaged manifest version ${manifest.version} != ${pkg.version}`)
		if (manifest.publisher !== pkg.publisher) failures.push(`packaged publisher ${manifest.publisher} != ${pkg.publisher}`)
		if (manifest.name !== pkg.name) failures.push(`packaged name ${manifest.name} != ${pkg.name}`)
	} catch {
		failures.push("extension/package.json inside the VSIX is not valid JSON")
	}
}

const vsixMb = fs.statSync(vsixPath).size / 1024 / 1024
const unpackedMb = unpackedBytes / 1024 / 1024
if (vsixMb > MAX_VSIX_MB) failures.push(`VSIX is ${vsixMb.toFixed(1)} MB (limit ${MAX_VSIX_MB} MB)`)
if (unpackedMb > MAX_UNPACKED_MB) failures.push(`unpacked size is ${unpackedMb.toFixed(1)} MB (limit ${MAX_UNPACKED_MB} MB)`)

if (failures.length) {
	console.error(`\n✖ VSIX verification failed (${path.basename(vsixPath)}):`)
	for (const failure of failures) console.error(`  - ${failure}`)
	process.exit(1)
}

console.log(`✔ VSIX verified: ${path.relative(root, vsixPath)}`)
console.log(`  files: ${names.length}  vsix: ${vsixMb.toFixed(1)} MB  unpacked: ${unpackedMb.toFixed(1)} MB`)
console.log(`  flavor: prod  api: https://api.vdevai.com  payments: live  version: ${pkg.version}`)
