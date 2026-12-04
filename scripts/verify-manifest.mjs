#!/usr/bin/env node
/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 *
 * Marketplace manifest gate. Runs without a build, so CI can fail a PR in
 * seconds when packaging metadata drifts.
 *
 *   node scripts/verify-manifest.mjs
 *
 * Checks the fields the VS Code Marketplace and Open VSX actually read:
 * identity, version/changelog agreement, gallery metadata, icon geometry,
 * categories, keywords and the activation events that ship to users.
 */

import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"))
const failures = []
const check = (condition, message) => {
	if (!condition) failures.push(message)
}

// Values accepted by the Marketplace. Anything else is silently dropped there,
// so a typo would cost ranking without ever erroring.
const ALLOWED_CATEGORIES = new Set([
	"AI",
	"Azure",
	"Chat",
	"Data Science",
	"Debuggers",
	"Education",
	"Extension Packs",
	"Formatters",
	"Keymaps",
	"Language Packs",
	"Linters",
	"Machine Learning",
	"Notebooks",
	"Other",
	"Programming Languages",
	"SCM Providers",
	"Snippets",
	"Testing",
	"Themes",
	"Visualization",
])

// ── identity ────────────────────────────────────────────────────────────────
check(/^[a-z0-9][a-z0-9-]*$/.test(pkg.name ?? ""), `name "${pkg.name}" must be lowercase, no spaces`)
check(Boolean(pkg.publisher), "publisher is required")
check(Boolean(pkg.displayName?.trim()), "displayName is required")
check(Boolean(pkg.description?.trim()), "description is required")
check((pkg.description ?? "").length <= 120, "description should stay within 120 characters for search results")
check(Number(pkg.publisher.length) > 0, "publisher must not be empty")

// ── version / changelog ─────────────────────────────────────────────────────
check(/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(pkg.version ?? ""), `version "${pkg.version}" is not semver`)
const changelogPath = path.join(root, "CHANGELOG.md")
const changelog = fs.existsSync(changelogPath) ? fs.readFileSync(changelogPath, "utf8") : ""
check(changelog.includes(`## [${pkg.version}]`), `CHANGELOG.md has no "## [${pkg.version}]" section (Marketplace renders this as Release notes)`)

// ── engines ─────────────────────────────────────────────────────────────────
const engine = pkg.engines?.vscode ?? ""
check(/^\^\d+\.\d+\.\d+$/.test(engine), `engines.vscode "${engine}" must be a ^x.y.z range`)
check(!engine.includes("*"), "engines.vscode cannot be '*'")

// ── links ───────────────────────────────────────────────────────────────────
for (const field of ["homepage"]) {
	check(String(pkg[field] ?? "").startsWith("https://"), `${field} must be an absolute https URL`)
}
check(String(pkg.repository?.url ?? "").startsWith("https://"), "repository.url must be an absolute https URL")
check(String(pkg.bugs?.url ?? "").startsWith("https://"), "bugs.url must be an absolute https URL")

// ── gallery ─────────────────────────────────────────────────────────────────
check(Boolean(pkg.galleryBanner?.color), "galleryBanner.color is missing")
check(/^#[0-9a-fA-F]{6}$/.test(pkg.galleryBanner?.color ?? ""), "galleryBanner.color must be a 6-digit hex colour")
check(["dark", "light"].includes(pkg.galleryBanner?.theme), "galleryBanner.theme must be 'dark' or 'light'")

const iconPath = path.join(root, pkg.icon ?? "")
check(Boolean(pkg.icon) && fs.existsSync(iconPath), `icon "${pkg.icon}" does not exist`)
if (fs.existsSync(iconPath)) {
	check(pkg.icon.toLowerCase().endsWith(".png"), "icon must be a PNG (SVG is rejected by vsce)")
	const header = fs.readFileSync(iconPath).subarray(0, 24)
	const isPng = header.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
	check(isPng, "icon is not a valid PNG file")
	if (isPng) {
		const width = header.readUInt32BE(16)
		const height = header.readUInt32BE(20)
		check(width >= 128 && height >= 128, `icon is ${width}x${height}; the Marketplace needs at least 128x128`)
		check(width === height, `icon should be square, found ${width}x${height}`)
	}
}

// ── categories / keywords ───────────────────────────────────────────────────
const categories = pkg.categories ?? []
check(categories.length > 0 && categories.length <= 3, "use 1-3 categories; extra ones dilute ranking")
for (const category of categories) {
	check(ALLOWED_CATEGORIES.has(category), `category "${category}" is not a Marketplace category`)
}
const keywords = pkg.keywords ?? []
check(keywords.length >= 5 && keywords.length <= 30, `keywords must be 5-30 entries (found ${keywords.length}; the Marketplace rejects more than 30)`)
check(new Set(keywords).size === keywords.length, "keywords contain duplicates")
for (const keyword of keywords) {
	check(keyword === keyword.toLowerCase(), `keyword "${keyword}" should be lowercase`)
}

// ── activation ──────────────────────────────────────────────────────────────
for (const event of pkg.activationEvents ?? []) {
	check(!/(^|:)\.?env$|evals\.env/.test(event), `activation event "${event}" looks like a development leftover`)
}

// ── files that must ship ────────────────────────────────────────────────────
for (const file of ["README.md", "CHANGELOG.md", "LICENSE", "NOTICE", "PRIVACY.md"]) {
	check(fs.existsSync(path.join(root, file)), `${file} is missing from the repository root`)
}

if (failures.length) {
	console.error("✖ Manifest verification failed:")
	for (const failure of failures) console.error(`  - ${failure}`)
	process.exit(1)
}

console.log(
	`✔ Manifest verified: ${pkg.publisher}.${pkg.name}@${pkg.version} ` +
		`(${categories.length} categories, ${keywords.length} keywords, engine ${engine})`,
)
