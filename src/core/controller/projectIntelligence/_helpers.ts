/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import crypto from "crypto"
import { resolveProjectIntelligenceBudget } from "@/custom/project-intelligence"
import type { Controller } from ".."

/** Banner id used in the existing `dismissedBanners` global-state list. */
const PI_BANNER_PREFIX = "project-intelligence-init"
const MAX_DISMISSED_ENTRIES = 50

/** Primary workspace root, or undefined when no folder is open. */
export async function getWorkspaceCwd(controller: Controller): Promise<string | undefined> {
	const manager = controller.getWorkspaceManager() ?? (await controller.ensureWorkspaceManager())
	return manager?.getPrimaryRoot()?.path
}

/** Character budget for the injected block (smaller for pooled free keys). */
export function getProjectIntelligenceCharBudget(controller: Controller): number {
	const apiConfiguration = controller.stateManager.getApiConfiguration()
	const mode = controller.stateManager.getGlobalSettingsKey("mode")
	const provider = (mode === "plan" ? apiConfiguration.planModeApiProvider : apiConfiguration.actModeApiProvider) as
		| string
		| undefined
	return resolveProjectIntelligenceBudget(provider)
}

export function isProjectIntelligenceEnabled(controller: Controller): boolean {
	return controller.stateManager.getGlobalSettingsKey("projectIntelligenceEnabled") ?? true
}

function bannerIdFor(cwd: string): string {
	const hash = crypto.createHash("sha1").update(cwd).digest("hex").slice(0, 10)
	return `${PI_BANNER_PREFIX}:${hash}`
}

export function isProjectIntelligenceBannerDismissed(controller: Controller, cwd: string): boolean {
	const entries = controller.stateManager.getGlobalStateKey("dismissedBanners") ?? []
	const id = bannerIdFor(cwd)
	return entries.some((entry) => entry.bannerId === id)
}

/** Per-repository dismissal persisted in existing workspace-independent state. */
export function markProjectIntelligenceBannerDismissed(controller: Controller, cwd: string): void {
	const entries = controller.stateManager.getGlobalStateKey("dismissedBanners") ?? []
	const id = bannerIdFor(cwd)
	if (entries.some((entry) => entry.bannerId === id)) {
		return
	}
	const updated = [...entries, { bannerId: id, dismissedAt: Date.now() }].slice(-MAX_DISMISSED_ENTRIES)
	controller.stateManager.setGlobalState("dismissedBanners", updated)
}

const indexingTasks = new Map<string, string>()

export function markIndexingStarted(cwd: string, taskId: string | undefined): void {
	if (taskId) {
		indexingTasks.set(cwd, taskId)
		return
	}
	indexingTasks.delete(cwd)
}

/** Clears the "indexing" flag once the init task wrote `.project-ai/`. */
export function markIndexingFinished(cwd: string): void {
	indexingTasks.delete(cwd)
}

export function isIndexing(controller: Controller, cwd: string): boolean {
	const taskId = indexingTasks.get(cwd)
	if (!taskId) {
		return false
	}
	const task = controller.task
	if (task?.taskId !== taskId || task.taskState.abort) {
		indexingTasks.delete(cwd)
		return false
	}
	// At a completion/resume ask the indexing run is done (files written or the
	// user cancelled), so the badge must stop reporting "Indexing…".
	const last = task.messageStateHandler.getClineMessages().at(-1)
	const terminalAsks = new Set(["completion_result", "resume_task", "resume_completed_task", "api_req_failed"])
	if (last?.type === "ask" && terminalAsks.has(last.ask ?? "")) {
		indexingTasks.delete(cwd)
		return false
	}
	return true
}

/** True while a task is actively doing work (so we never clear it silently). */
export function hasActiveTask(controller: Controller): boolean {
	const task = controller.task
	if (!task) {
		return false
	}
	if (task.taskState.isStreaming || task.taskState.isWaitingForFirstChunk) {
		return true
	}
	const last = task.messageStateHandler.getClineMessages().at(-1)
	return last?.type === "ask" && last.ask !== "completion_result" && last.ask !== "resume_task"
}
