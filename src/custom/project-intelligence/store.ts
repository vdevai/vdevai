/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import fs from "fs/promises"
import * as path from "path"
import { Logger } from "@/shared/services/Logger"
import {
	PI_BULLET_MAX_CHARS,
	PI_DIR_NAME,
	PI_FILE_BUDGETS,
	PI_FILE_NAMES,
	PI_FILE_ORDER,
	PI_PROGRESS_MAX_BULLETS,
	type PiFileName,
} from "./constants"

export interface PiFileInfo {
	name: PiFileName
	fileName: string
	chars: number
	updatedAt: number
}

export interface PiSnapshot {
	overview: string
	patterns: string
	progress: string
	totalChars: number
	files: PiFileInfo[]
	/** Per-section budget actually used after applying the global cap. */
	sectionBudgets: Record<PiFileName, number>
}

export function getProjectIntelligenceDir(cwd: string): string {
	return path.join(cwd, PI_DIR_NAME)
}

export function getProjectIntelligenceFilePath(cwd: string, name: PiFileName): string {
	return path.join(getProjectIntelligenceDir(cwd), PI_FILE_NAMES[name])
}

async function readTextIfExists(filePath: string): Promise<string> {
	try {
		return await fs.readFile(filePath, "utf8")
	} catch {
		return ""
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

/**
 * Truncate markdown at a line boundary, always keeping the leading heading.
 * Deterministic and cheap: used for every section before it reaches a prompt.
 */
export function truncateMarkdown(text: string, maxChars: number): string {
	const trimmed = text.trim()
	if (!trimmed) {
		return ""
	}
	if (maxChars <= 0) {
		return ""
	}
	if (trimmed.length <= maxChars) {
		return trimmed
	}

	const lines = trimmed.split("\n")
	const kept: string[] = []
	let used = 0
	for (const line of lines) {
		const cost = line.length + 1
		if (used + cost > Math.max(40, maxChars - 24)) {
			break
		}
		kept.push(line)
		used += cost
	}
	if (kept.length === 0) {
		return trimmed.slice(0, Math.max(0, maxChars - 3)).trimEnd() + "…"
	}
	return kept.join("\n").trimEnd() + "\n- …"
}

const BULLET_LINE_RE = /^\s*[-*+]\s+(.*)$/

/** Normalises blank lines and keeps a blank line before `##` headings. */
function normalizeBlankLines(lines: string[]): string[] {
	const out: string[] = []
	for (const line of lines) {
		if (/^#{1,6}\s/.test(line) && out.length && out[out.length - 1].trim() !== "") {
			out.push("")
		}
		if (line.trim() === "" && (!out.length || out[out.length - 1].trim() === "")) {
			continue
		}
		out.push(line)
	}
	while (out.length && out[out.length - 1].trim() === "") {
		out.pop()
	}
	return out
}

/** Drops bullets beyond `maxBullets` (keeps the newest, which are first). */
function capBulletLines(lines: string[], maxBullets: number): string[] {
	let kept = 0
	return lines.filter((line) => {
		if (!BULLET_LINE_RE.test(line)) {
			return true
		}
		kept += 1
		return kept <= maxBullets
	})
}

/** Normalises a bullet for de-duplication (ignores dates, case, punctuation). */
export function normalizeBulletKey(bullet: string): string {
	return bullet
		.toLowerCase()
		.replace(/^\d{4}-\d{2}-\d{2}\s*:\s*/, "")
		.replace(/^[-*+]\s+/, "")
		.replace(/\s+/g, " ")
		.replace(/[.!;:,]+$/, "")
		.trim()
}

export function cleanBullet(bullet: string): string {
	const collapsed = bullet
		.replace(/^[-*+]\s+/, "")
		.replace(/[\r\n\t]+/g, " ")
		.replace(/\s+/g, " ")
		.trim()
	if (collapsed.length <= PI_BULLET_MAX_CHARS) {
		return collapsed
	}
	return collapsed.slice(0, PI_BULLET_MAX_CHARS - 1).trimEnd() + "…"
}

export function formatDate(ts: number): string {
	const date = new Date(ts)
	const month = `${date.getUTCMonth() + 1}`.padStart(2, "0")
	const day = `${date.getUTCDate()}`.padStart(2, "0")
	return `${date.getUTCFullYear()}-${month}-${day}`
}

export interface MergeBulletsOptions {
	/** Prefix new bullets with an ISO date. */
	dated?: boolean
	maxBullets?: number
	maxChars?: number
	/** Timestamp used for dated bullets (defaults to now). */
	now?: number
}

/**
 * Prepends new bullets, de-duplicates against existing ones and enforces the
 * rolling cap. Pure function: no fs, no LLM.
 */
export function mergeBullets(markdown: string, newBullets: string[], options: MergeBulletsOptions = {}): string {
	const { dated = false, maxBullets = PI_PROGRESS_MAX_BULLETS, maxChars = 1_500, now = Date.now() } = options
	const normalized = markdown.replace(/\r\n/g, "\n").trim()
	const lines = normalized ? normalized.split("\n") : ["# Progress"]

	const existingKeys = new Set<string>()
	for (const line of lines) {
		const match = BULLET_LINE_RE.exec(line)
		if (match?.[1]) {
			existingKeys.add(normalizeBulletKey(match[1]))
		}
	}

	const additions: string[] = []
	for (const bullet of newBullets) {
		const withDate = dated && !/^\d{4}-\d{2}-\d{2}\s*:/.test(bullet) ? `${formatDate(now)}: ${bullet}` : bullet
		const cleaned = cleanBullet(withDate)
		const key = normalizeBulletKey(cleaned)
		if (!key || existingKeys.has(key) || additions.some((existing) => normalizeBulletKey(existing) === key)) {
			continue
		}
		additions.push(cleaned)
	}

	if (!additions.length) {
		return truncateMarkdown(capBulletLines(normalizeBlankLines(lines), maxBullets).join("\n"), maxChars)
	}

	// Insert right after the document heading so new (newest) entries come first
	// while every existing heading and section is preserved.
	let insertAt = 0
	if (/^#{1,6}\s/.test(lines[0]?.trim() ?? "")) {
		insertAt = 1
		while (insertAt < lines.length && lines[insertAt].trim() === "") {
			insertAt += 1
		}
	}

	const merged = normalizeBlankLines([
		...lines.slice(0, insertAt),
		...additions.map((bullet) => `- ${bullet}`),
		...lines.slice(insertAt),
	])

	return truncateMarkdown(capBulletLines(merged, maxBullets).join("\n"), maxChars)
}

/** Enforces the rolling caps on `progress.md` (newest entries are kept). */
export function enforceRollingProgress(
	progress: string,
	maxChars = PI_FILE_BUDGETS.progress,
	maxBullets = PI_PROGRESS_MAX_BULLETS,
): string {
	const normalized = progress.replace(/\r\n/g, "\n").trim()
	const lines = normalized ? normalized.split("\n") : ["# Progress"]
	const capped = capBulletLines(normalizeBlankLines(lines), maxBullets)
	const rendered = capped.length ? capped.join("\n") : "# Progress"
	return truncateMarkdown(rendered, maxChars)
}

/** Applies the per-file cap to any `.project-ai` document. */
export function enforceFileBudget(name: PiFileName, content: string): string {
	const budget = PI_FILE_BUDGETS[name]
	if (name === "progress") {
		return enforceRollingProgress(content, budget)
	}
	return truncateMarkdown(content, budget)
}

/**
 * Scales the per-file budgets down when a provider only allows a small prompt
 * (pooled free keys). Ratios are preserved so `overview` keeps the most space.
 */
export function resolveSectionBudgets(totalBudget: number): Record<PiFileName, number> {
	const sum = PI_FILE_ORDER.reduce((acc, name) => acc + PI_FILE_BUDGETS[name], 0)
	if (totalBudget >= sum) {
		return { ...PI_FILE_BUDGETS }
	}
	const scaled = {} as Record<PiFileName, number>
	for (const name of PI_FILE_ORDER) {
		scaled[name] = Math.max(200, Math.floor((PI_FILE_BUDGETS[name] / sum) * totalBudget))
	}
	return scaled
}

function truncatedTo(text: string, budget: number): string {
	if (!text) {
		return ""
	}
	if (text.length <= budget) {
		return text
	}
	return truncateMarkdown(text, budget)
}

/**
 * Reads the snapshot, applying per-section and global caps. Returns `undefined`
 * when the directory is missing or every file is empty.
 */
export async function readProjectIntelligence(cwd: string, totalBudget: number): Promise<PiSnapshot | undefined> {
	const sectionBudgets = resolveSectionBudgets(totalBudget)
	const contents = {} as Record<PiFileName, string>
	const files: PiFileInfo[] = []

	await Promise.all(
		PI_FILE_ORDER.map(async (name) => {
			const filePath = getProjectIntelligenceFilePath(cwd, name)
			const raw = await readTextIfExists(filePath)
			if (!raw) {
				contents[name] = ""
				return
			}
			const capped = enforceFileBudget(name, raw)
			contents[name] = truncatedTo(capped, sectionBudgets[name])
			try {
				const stat = await fs.stat(filePath)
				files.push({ name, fileName: PI_FILE_NAMES[name], chars: capped.length, updatedAt: stat.mtimeMs })
			} catch {
				files.push({ name, fileName: PI_FILE_NAMES[name], chars: capped.length, updatedAt: 0 })
			}
		}),
	)

	const hasAny = PI_FILE_ORDER.some((name) => contents[name].trim().length > 0)
	if (!hasAny) {
		return undefined
	}

	files.sort((a, b) => PI_FILE_ORDER.indexOf(a.name) - PI_FILE_ORDER.indexOf(b.name))
	const totalChars = PI_FILE_ORDER.reduce((acc, name) => acc + contents[name].length, 0)

	return {
		overview: contents.overview,
		patterns: contents.patterns,
		progress: contents.progress,
		totalChars,
		files,
		sectionBudgets,
	}
}

/**
 * Writes `.project-ai/*.md` atomically. Only the files that are provided are
 * touched; failures are logged and swallowed so a task never breaks because
 * writing the snapshot failed.
 */
export async function writeProjectIntelligenceFiles(
	cwd: string,
	files: Partial<Record<PiFileName, string>>,
): Promise<PiFileInfo[]> {
	const dir = getProjectIntelligenceDir(cwd)
	const written: PiFileInfo[] = []

	try {
		await fs.mkdir(dir, { recursive: true })
	} catch (error) {
		Logger.warn("[ProjectIntelligence] Failed to create .project-ai directory:", error)
		return written
	}

	for (const name of PI_FILE_ORDER) {
		const content = files[name]
		if (content === undefined) {
			continue
		}
		const finalContent = enforceFileBudget(name, content)
		if (!finalContent.trim()) {
			continue
		}
		const filePath = getProjectIntelligenceFilePath(cwd, name)
		const tmpPath = `${filePath}.${process.pid}.tmp`
		try {
			await fs.writeFile(tmpPath, finalContent.endsWith("\n") ? finalContent : `${finalContent}\n`, "utf8")
			await fs.rename(tmpPath, filePath)
			const stat = await fs.stat(filePath)
			written.push({ name, fileName: PI_FILE_NAMES[name], chars: finalContent.length, updatedAt: stat.mtimeMs })
		} catch (error) {
			Logger.warn(`[ProjectIntelligence] Failed to write ${PI_FILE_NAMES[name]}:`, error)
			try {
				await fs.rm(tmpPath, { force: true })
			} catch {
				// best effort
			}
		}
	}

	return written
}

/**
 * Merges progress/pattern bullets into the existing files on disk.
 * Local-only: no LLM request is made. Returns the files that were written.
 */
export async function mergeIntoProjectIntelligence(
	cwd: string,
	update: { progress?: string[]; patterns?: string[] },
	options: { now?: number } = {},
): Promise<PiFileInfo[]> {
	const now = options.now ?? Date.now()
	const files: Partial<Record<PiFileName, string>> = {}

	// Never create `.project-ai/` implicitly: only maintain an initialized repo.
	if (!(await directoryExists(getProjectIntelligenceDir(cwd)))) {
		return []
	}

	if (update.progress?.length) {
		const existing = await readTextIfExists(getProjectIntelligenceFilePath(cwd, "progress"))
		const base = existing.trim() ? existing : "# Progress"
		const merged = mergeBullets(base, update.progress, {
			dated: true,
			maxBullets: PI_PROGRESS_MAX_BULLETS,
			maxChars: PI_FILE_BUDGETS.progress,
			now,
		})
		if (merged.trim()) {
			files.progress = merged
		}
	}

	if (update.patterns?.length) {
		const existing = await readTextIfExists(getProjectIntelligenceFilePath(cwd, "patterns"))
		const base = existing.trim() ? existing : "# Patterns\n\n## Conventions"
		const merged = mergeBullets(base, update.patterns, {
			dated: false,
			maxBullets: 40,
			maxChars: PI_FILE_BUDGETS.patterns,
		})
		if (merged.trim()) {
			files.patterns = merged
		}
	}

	if (!Object.keys(files).length) {
		return []
	}
	return writeProjectIntelligenceFiles(cwd, files)
}
