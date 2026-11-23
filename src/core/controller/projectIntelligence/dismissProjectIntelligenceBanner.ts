/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { Empty, type EmptyRequest } from "@shared/proto/cline/common"
import type { Controller } from ".."
import { getWorkspaceCwd, markProjectIntelligenceBannerDismissed } from "./_helpers"

/**
 * Persists the dismissal per repository (stored in the existing
 * `dismissedBanners` global list) so the banner does not reappear on reload.
 */
export async function dismissProjectIntelligenceBanner(controller: Controller, _request: EmptyRequest): Promise<Empty> {
	const cwd = await getWorkspaceCwd(controller)
	if (cwd) {
		markProjectIntelligenceBannerDismissed(controller, cwd)
	}
	return Empty.create()
}
