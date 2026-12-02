/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import fs from "fs/promises"
import * as path from "path"
import { Logger } from "@/shared/services/Logger"
import { PI_MANIFEST_FILES } from "./constants"
import { buildLocalSkeleton } from "./skeleton"
import { getProjectIntelligenceDir, getProjectIntelligenceFilePath, writeProjectIntelligenceFiles } from "./store"
import { invalidateProjectIntelligenceStatusCache } from "./workspaceDetector"

export type OverviewRefreshReason = "disabled" | "not-initialized" | "fresh" | "stale" | "missing" | "error"

export interface OverviewRefreshResult {
	refreshed: boolean
	reason: OverviewRefreshReason
}

interface LevelTwoSection {
	title: string
	lines: string[]
}

interface ParsedOverview {
	preamble: string[]
	sections: LevelTwoSection[]
}

const LEVEL_TWO_HEADING_RE = /^##\s+(.+?)\s*$/
const TOP_LEVEL_BULLET_RE = /^-\s+(.+?)\s*:/

function normalize(markdown: string): string {
	return markdown.replace(/\r\n/g, "\n").trim()
}

/** Splits an overview into its `# Overview` preamble and `##` sections. */
function parseOverview(markdown: string): ParsedOverview {
	const preamble: string[] = []
	const sections: LevelTwoSection[] = []
	let current: LevelTwoSection | undefined

	for (const line of normalize(markdown).split("\n")) {
		const heading = LEVEL_TWO_HEADING_RE.exec(line.trim())
		if (heading) {
			current = { title: heading[1].trim(), lines: [] }
			sections.push(current)
			continue
		}
		if (current) {
			current.lines.push(line)
		} else {
			preamble.push(line)
		}
	}

	return { preamble, sections }
}

/** Turns a skeleton section body into a flat overview bullet block. */
function flatBlock(label: string, body: string): string {
	const bodyLines = normalize(body)
		.split("\n")
		.filter((line) => line.trim().length > 0)
	return bodyLines.length ? `- ${label}:\n${bodyLines.map((line) => `  ${line}`).join("\n")}` : `- ${label}:`
}

function replaceFlatBlocks(existing: string, skeletonSections: Map<string, string>): string {
	const canonical: Record<string, string> = {
		stack: "Stack",
		layout: "Layout",
		commands: "Commands",
		"entry points": "Entry points",
	}
	const lines = normalize(existing).split("\n")
	const output: string[] = []
	const replaced = new Set<string>()

	for (let index = 0; index < lines.length; index++) {
		const line = lines[index]
		const bullet = TOP_LEVEL_BULLET_RE.exec(line.trim())
		const key = bullet?.[1]?.trim().toLowerCase()
		if (!bullet || !key || !canonical[key] || !skeletonSections.has(key)) {
			output.push(line)
			continue
		}

		const body = skeletonSections.get(key) ?? ""
		output.push(flatBlock(canonical[key], body))
		replaced.add(key)

		// Consume the old block: nested bullets and prose until the next
		// top-level bullet or heading.
		while (index + 1 < lines.length) {
			const nextRaw = lines[index + 1]
			const next = nextRaw.trim()
			if (next === "" || /^#{1,2}\s+/.test(next) || /^-\s+/.test(nextRaw)) {
				break
			}
			index += 1
		}
	}

	for (const [key, body] of skeletonSections) {
		if (replaced.has(key)) {
			continue
		}
		const label = canonical[key]
		if (label) {
			output.push("", flatBlock(label, body))
		}
	}

	return output.join("\n").trim()
}

/**
 * Merges the deterministic overview skeleton into an existing overview while
 * preserving non-deterministic sections the model or user added. Supports both
 * the `## Stack` skeleton format and the flat `- Stack:` format used by
 * `/init-pi` responses.
 */
export function mergeOverviewSkeleton(existing: string, skeletonOverview: string): string {
	const skeleton = normalize(skeletonOverview)
	if (!normalize(existing)) {
		return skeleton
	}

	const skeletonParsed = parseOverview(skeleton)
	const skeletonSections = new Map<string, string>()
	const canonical = new Map<string, string>()
	for (const section of skeletonParsed.sections) {
		const key = section.title.toLowerCase()
		skeletonSections.set(key, section.lines.join("\n").trim())
		canonical.set(key, section.title)
	}
	const parsed = parseOverview(existing)

	if (parsed.sections.some((section) => canonical.has(section.title.toLowerCase()))) {
		const sections = parsed.sections.map((section) => {
			const key = section.title.toLowerCase()
			if (!skeletonSections.has(key)) {
				return section
			}
			return { title: canonical.get(key) ?? section.title, lines: skeletonSections.get(key)!.split("\n") }
		})
		const present = new Set(sections.map((section) => section.title.toLowerCase()))
		for (const [key, body] of skeletonSections) {
			if (!present.has(key)) {
				sections.push({ title: canonical.get(key) ?? key, lines: body.split("\n") })
			}
		}

		const preamble = parsed.preamble.join("\n").trim()
		const body = sections.map((section) => `## ${section.title}\n${normalize(section.lines.join("\n"))}`).join("\n\n")
		return [preamble, body].filter(Boolean).join("\n\n").trim()
	}

	const flat = replaceFlatBlocks(existing, skeletonSections)
	if (flat !== normalize(existing)) {
		return flat
	}

	// Unknown custom format: append the deterministic snapshot once. The next
	// refresh sees `## Stack` and uses the section merge above, so it does not
	// append repeatedly.
	return `${normalize(existing)}\n\n${skeleton}`.trim()
}

async function mtime(filePath: string): Promise<number | undefined> {
	try {
		const stat = await fs.stat(filePath)
		return stat.mtimeMs
	} catch {
		return undefined
	}
}

async function directoryExists(dir: string): Promise<boolean> {
	try {
		const stat = await fs.stat(dir)
		return stat.isDirectory()
	} catch {
		return false
	}
}

/** Newest mtime among supported manifests and lockfiles. */
export async function newestManifestMtime(cwd: string): Promise<number | undefined> {
	let newest: number | undefined
	for (const file of PI_MANIFEST_FILES) {
		const value = await mtime(path.join(cwd, file))
		if (value !== undefined && (newest === undefined || value > newest)) {
			newest = value
		}
	}
	return newest
}

/** True when `.project-ai/overview.md` is missing or older than a manifest. */
export async function isProjectIntelligenceOverviewStale(cwd: string): Promise<boolean> {
	if (!(await directoryExists(getProjectIntelligenceDir(cwd)))) {
		return false
	}
	const overviewMtime = await mtime(getProjectIntelligenceFilePath(cwd, "overview"))
	if (overviewMtime === undefined) {
		return true
	}
	const manifestMtime = await newestManifestMtime(cwd)
	return manifestMtime !== undefined && manifestMtime > overviewMtime
}

/**
 * Deterministic, zero-token refresh of `overview.md`. Runs on task start only
 * when the folder already exists; it never creates `.project-ai/` implicitly
 * and never changes patterns.md/progress.md.
 */
export async function refreshProjectIntelligenceOverviewIfStale(
	cwd: string | undefined,
	options: { enabled?: boolean; now?: number } = {},
): Promise<OverviewRefreshResult> {
	if (options.enabled === false) {
		return { refreshed: false, reason: "disabled" }
	}
	if (!cwd) {
		return { refreshed: false, reason: "not-initialized" }
	}
	if (!(await directoryExists(getProjectIntelligenceDir(cwd)))) {
		return { refreshed: false, reason: "not-initialized" }
	}

	try {
		const stale = await isProjectIntelligenceOverviewStale(cwd)
		if (!stale) {
			return { refreshed: false, reason: "fresh" }
		}

		const overviewPath = getProjectIntelligenceFilePath(cwd, "overview")
		const existing = await fs.readFile(overviewPath, "utf8").catch(() => "")
		const skeleton = await buildLocalSkeleton(cwd, { now: options.now })
		const next = mergeOverviewSkeleton(existing, skeleton.overview)
		const written = await writeProjectIntelligenceFiles(cwd, { overview: next })
		if (!written.length) {
			return { refreshed: false, reason: "error" }
		}
		invalidateProjectIntelligenceStatusCache(cwd)
		return { refreshed: true, reason: existing.trim() ? "stale" : "missing" }
	} catch (error) {
		Logger.warn("[ProjectIntelligence] Failed to refresh overview:", error)
		return { refreshed: false, reason: "error" }
	}
}
