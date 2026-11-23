/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import fs from "fs/promises"
import * as path from "path"
import { PI_DIR_NAME, PI_FILE_NAMES, PI_FILE_ORDER, PI_PROJECT_MARKERS, type PiFileName } from "./constants"
import { getProjectIntelligenceDir, type PiFileInfo } from "./store"

export interface ProjectIntelligenceStatus {
	/** Setting value (on by default). */
	enabled: boolean
	/** The workspace looks like a real project (manifest or source directory). */
	isProject: boolean
	/** `.project-ai/` exists and has at least one non-empty file. */
	initialized: boolean
	files: PiFileInfo[]
	totalChars: number
	charBudget: number
}

interface CachedFsStatus {
	isProject: boolean
	initialized: boolean
	files: PiFileInfo[]
	totalChars: number
}

const STATUS_TTL_MS = 1_500
const statusCache = new Map<string, { at: number; value: CachedFsStatus }>()

/** Drops cached filesystem status (call after our own writes). */
export function invalidateProjectIntelligenceStatusCache(cwd?: string): void {
	if (cwd) {
		statusCache.delete(cwd)
		return
	}
	statusCache.clear()
}

async function pathExists(target: string): Promise<boolean> {
	try {
		await fs.access(target)
		return true
	} catch {
		return false
	}
}

/**
 * True when the directory contains a project marker (`package.json`,
 * `pyproject.toml`, `Cargo.toml`, `go.mod`, `src/`, …).
 */
export async function isProjectDirectory(cwd?: string): Promise<boolean> {
	if (!cwd) {
		return false
	}
	try {
		for (const marker of PI_PROJECT_MARKERS) {
			if (await pathExists(path.join(cwd, marker))) {
				return true
			}
		}
	} catch {
		return false
	}
	return false
}

async function readFileStatuses(cwd: string): Promise<CachedFsStatus> {
	const files: PiFileInfo[] = []
	let totalChars = 0

	await Promise.all(
		PI_FILE_ORDER.map(async (name) => {
			const filePath = path.join(getProjectIntelligenceDir(cwd), PI_FILE_NAMES[name])
			try {
				const [stat, content] = await Promise.all([fs.stat(filePath), fs.readFile(filePath, "utf8")])
				if (!content.trim()) {
					return
				}
				files.push({ name, fileName: PI_FILE_NAMES[name], chars: content.length, updatedAt: stat.mtimeMs })
				totalChars += content.length
			} catch {
				// missing file: not initialized yet
			}
		}),
	)

	files.sort((a, b) => PI_FILE_ORDER.indexOf(a.name) - PI_FILE_ORDER.indexOf(b.name))

	return {
		isProject: await isProjectDirectory(cwd),
		initialized: files.length > 0,
		files,
		totalChars,
	}
}

async function getFsStatus(cwd: string, bypassCache = false): Promise<CachedFsStatus> {
	const cached = statusCache.get(cwd)
	if (!bypassCache && cached && Date.now() - cached.at < STATUS_TTL_MS) {
		return cached.value
	}
	const value = await readFileStatuses(cwd)
	statusCache.set(cwd, { at: Date.now(), value })
	return value
}

/**
 * Status for the chat badge / banner. Cheap: at most 3 file stats per TTL
 * window and no directory walk.
 */
export async function getProjectIntelligenceStatus(
	cwd: string | undefined,
	options: { enabled: boolean; charBudget: number; bypassCache?: boolean },
): Promise<ProjectIntelligenceStatus> {
	if (!cwd) {
		return {
			enabled: options.enabled,
			isProject: false,
			initialized: false,
			files: [],
			totalChars: 0,
			charBudget: options.charBudget,
		}
	}

	const fsStatus = await getFsStatus(cwd, options.bypassCache)
	return {
		enabled: options.enabled,
		isProject: fsStatus.isProject,
		initialized: fsStatus.initialized,
		files: fsStatus.files,
		totalChars: fsStatus.totalChars,
		charBudget: options.charBudget,
	}
}

/** Reads the three section files straight from disk (uncapped). */
export async function readRawProjectIntelligenceFiles(cwd: string): Promise<Partial<Record<PiFileName, string>>> {
	const result: Partial<Record<PiFileName, string>> = {}
	await Promise.all(
		PI_FILE_ORDER.map(async (name) => {
			try {
				const content = await fs.readFile(path.join(getProjectIntelligenceDir(cwd), PI_FILE_NAMES[name]), "utf8")
				if (content.trim()) {
					result[name] = content
				}
			} catch {
				// missing: skip
			}
		}),
	)
	return result
}

/** True when `.project-ai/` exists (even if empty). */
export async function projectIntelligenceDirExists(cwd?: string): Promise<boolean> {
	if (!cwd) {
		return false
	}
	return pathExists(path.join(cwd, PI_DIR_NAME))
}
