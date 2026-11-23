/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { EmptyRequest } from "@shared/proto/cline/common"
import { ProjectIntelligenceFile, ProjectIntelligenceStatus } from "@shared/proto/cline/project_intelligence"
import { getProjectIntelligenceStatus as readProjectIntelligenceStatus } from "@/custom/project-intelligence"
import { Logger } from "@/shared/services/Logger"
import type { Controller } from ".."
import {
	getProjectIntelligenceCharBudget,
	getWorkspaceCwd,
	isIndexing,
	isProjectIntelligenceBannerDismissed,
	isProjectIntelligenceEnabled,
} from "./_helpers"

/** Reads `.project-ai/` state for the chat badge and the init banner. */
export async function getProjectIntelligenceStatus(
	controller: Controller,
	_request: EmptyRequest,
): Promise<ProjectIntelligenceStatus> {
	return buildStatus(controller)
}

export async function buildStatus(controller: Controller, bypassCache = false): Promise<ProjectIntelligenceStatus> {
	const cwd = await getWorkspaceCwd(controller)
	const enabled = isProjectIntelligenceEnabled(controller)
	const charBudget = getProjectIntelligenceCharBudget(controller)

	try {
		const status = await readProjectIntelligenceStatus(cwd, { enabled, charBudget, bypassCache })
		return ProjectIntelligenceStatus.create({
			enabled: status.enabled,
			isProject: status.isProject,
			initialized: status.initialized,
			bannerDismissed: cwd ? isProjectIntelligenceBannerDismissed(controller, cwd) : true,
			indexing: cwd ? isIndexing(controller, cwd) : false,
			files: status.files.map((file) =>
				ProjectIntelligenceFile.create({
					name: file.name,
					fileName: file.fileName,
					chars: file.chars,
					updatedAt: Math.round(file.updatedAt),
				}),
			),
			totalChars: status.totalChars,
			charBudget: status.charBudget,
			workspaceRoot: cwd ?? "",
		})
	} catch (error) {
		Logger.error("[ProjectIntelligence] Failed to read status:", error)
		return ProjectIntelligenceStatus.create({
			enabled,
			isProject: false,
			initialized: false,
			bannerDismissed: true,
			indexing: false,
			files: [],
			totalChars: 0,
			charBudget,
			workspaceRoot: cwd ?? "",
		})
	}
}
