#!/usr/bin/env node
/*
 * Copyright 2026 OmniAgent contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 *
 * Brand/manifest consistency check. Run with: npm run verify:brand
 *
 * Guards the side-by-side promise: the VS Code extension id, every contributed
 * command id, the view id and the activity bar container must all match
 * src/custom/brand.ts. Fails the build if anyone reintroduces a `cline.` id.
 */
import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"))
const brandSource = readFileSync(resolve(root, "src/custom/brand.ts"), "utf8")

const failures = []
const expect = (label, actual, expected) => {
	if (actual !== expected) {
		failures.push(`${label}: expected "${expected}", got "${actual}"`)
	}
}

// Pull the few constants we need without a TS build step.
const pick = (key) => {
	const match = brandSource.match(new RegExp(`${key}:\\s*"([^"]+)"`))
	return match?.[1]
}

expect("package.json name", pkg.name, pick("name"))
expect("package.json publisher", pkg.publisher, pick("publisher"))
expect("package.json displayName", pkg.displayName, pick("displayName"))
expect("package.json icon", pkg.icon, "assets/icons/icon.png")

const commands = pkg.contributes?.commands?.map((c) => c.command) ?? []
const badCommands = commands.filter((id) => !id.startsWith(`${pkg.name}.`))
if (badCommands.length) {
	failures.push(`command ids not namespaced under "${pkg.name}.": ${badCommands.join(", ")}`)
}

const views = Object.values(pkg.contributes?.views ?? {}).flat()
for (const view of views) {
	expect("view id", view.id, `${pkg.name}.SidebarProvider`)
}

const containers = Object.values(pkg.contributes?.viewsContainers ?? {}).flat()
for (const container of containers) {
	if (!container.id.startsWith(pkg.name)) {
		failures.push(`view container id not namespaced: ${container.id}`)
	}
}

// No leftover upstream identifiers anywhere in the manifest.
const manifest = JSON.stringify(pkg)
for (const needle of ["cline.", "claude-dev", "saoudrizwan", "app.cline.bot", "api.cline.bot"]) {
	if (manifest.includes(needle)) {
		failures.push(`package.json still contains upstream identifier "${needle}"`)
	}
}

if (failures.length) {
	console.error("✖ Brand verification failed:")
	for (const failure of failures) {
		console.error(`  - ${failure}`)
	}
	process.exit(1)
}
console.log(`✔ Brand verified: ${pkg.publisher}.${pkg.name} @ ${pkg.version} (${commands.length} commands)`)
