/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { InitializeProjectIntelligenceRequest, ProjectIntelligenceStatus } from "@shared/proto/cline/project_intelligence"
import {
	buildLocalSkeleton,
	invalidateProjectIntelligenceStatusCache,
	PI_FILE_ORDER,
	type PiFileName,
	readRawProjectIntelligenceFiles,
	writeProjectIntelligenceFiles,
} from "@/custom/project-intelligence"
import { Logger } from "@/shared/services/Logger"
import type { Controller } from ".."
import { getWorkspaceCwd, hasActiveTask, isProjectIntelligenceEnabled, markIndexingStarted } from "./_helpers"
import { buildStatus } from "./getProjectIntelligenceStatus"

/**
 * Initializes (or refreshes) `.project-ai/`:
 * 1. writes a deterministic local skeleton (zero tokens) for missing files,
 * 2. starts one read-only indexing task that returns the three files in a
 *    single `<pi_init>` block which the extension writes atomically.
 */
export async function initializeProjectIntelligence(
	controller: Controller,
	request: InitializeProjectIntelligenceRequest,
): Promise<ProjectIntelligenceStatus> {
	const cwd = await getWorkspaceCwd(controller)
	if (!cwd) {
		throw new Error("Open a workspace folder before initializing Project Intelligence.")
	}
	if (!isProjectIntelligenceEnabled(controller)) {
		Logger.log("[ProjectIntelligence] Initialize ignored: feature disabled")
		return buildStatus(controller, true)
	}
	if (hasActiveTask(controller)) {
		throw new Error("Finish or cancel the current task before initializing Project Intelligence.")
	}

	const existing = await readRawProjectIntelligenceFiles(cwd)
	const alreadyInitialized = Object.keys(existing).length > 0

	if (!alreadyInitialized || request.refresh === false) {
		const skeleton = await buildLocalSkeleton(cwd)
		const files: Partial<Record<PiFileName, string>> = {}
		for (const name of PI_FILE_ORDER) {
			if (!existing[name]) {
				files[name] = skeleton[name]
			}
		}
		if (Object.keys(files).length) {
			await writeProjectIntelligenceFiles(cwd, files)
			invalidateProjectIntelligenceStatusCache(cwd)
		}
	}

	await controller.initTask("/init-pi")
	markIndexingStarted(cwd, controller.task?.taskId)

	return buildStatus(controller, true)
}
