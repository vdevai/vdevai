#!/usr/bin/env node
/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 *
 * Release consistency gate: the git tag, package.json and CHANGELOG must agree,
 * and the Marketplace README must only reference absolute image URLs.
 *
 *   node scripts/verify-release.mjs --tag v1.0.0
 *   node scripts/verify-release.mjs            # uses GITHUB_REF_NAME or the tag on HEAD
 *   node scripts/verify-release.mjs --skip-tag # pre-tag local run
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"))
const args = process.argv.slice(2)
const skipTag = args.includes("--skip-tag")
const tagIndex = args.indexOf("--tag")

function resolveTag() {
	if (tagIndex >= 0) return args[tagIndex + 1]
	if (process.env.GITHUB_REF_NAME) return process.env.GITHUB_REF_NAME
	try {
		return execFileSync("git", ["describe", "--tags", "--exact-match"], {
			cwd: root,
			stdio: ["ignore", "pipe", "ignore"],
		})
			.toString()
			.trim()
	} catch {
		return undefined
	}
}

const failures = []
const changelog = fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8")
if (!changelog.includes(`## [${pkg.version}]`)) {
	failures.push(`CHANGELOG.md has no "## [${pkg.version}]" section`)
}

// The Marketplace renders README.md as HTML; relative image paths 404 there.
const readme = fs.readFileSync(path.join(root, "README.md"), "utf8")
const relativeImages = [
	...readme.matchAll(/!\[[^\]]*\]\(([^)\s]+)/g),
	...readme.matchAll(/<img[^>]+src="([^"]+)"/g),
]
	.map((match) => match[1])
	.filter((src) => !/^(https?:)?\/\//.test(src))
if (relativeImages.length > 0) {
	failures.push(`README.md uses relative image paths (broken on the Marketplace): ${relativeImages.join(", ")}`)
}

// Relative links 404 on the Marketplace as well: a `](./LICENSE)` resolves to
// marketplace.visualstudio.com/.../LICENSE. Point repo files at GitHub instead.
const relativeLinks = [...readme.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)]
	.map((match) => match[1])
	.filter((target) => !/^(https?:\/\/|mailto:|#)/.test(target))
if (relativeLinks.length > 0) {
	failures.push(
		`README.md uses relative links (404 on the Marketplace; use https://github.com/vdevai/vdevai/blob/main/…): ${relativeLinks.join(", ")}`,
	)
}

if (!skipTag) {
	const tag = resolveTag()
	if (!tag) {
		failures.push("no tag found for HEAD and --tag was not provided")
	} else if (tag.replace(/^v/, "") !== pkg.version) {
		failures.push(`tag ${tag} does not match package.json version ${pkg.version}`)
	} else {
		console.log(`tag ${tag} matches package.json ${pkg.version}`)
	}
}

if (failures.length) {
	console.error("✖ Release verification failed:")
	for (const failure of failures) console.error(`  - ${failure}`)
	process.exit(1)
}

console.log(`✔ Release verified: v${pkg.version} (changelog entry present, README images absolute)`)
