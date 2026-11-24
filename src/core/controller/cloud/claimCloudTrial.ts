/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { CloudState } from "@shared/proto/cline/cloud"
import type { EmptyRequest } from "@shared/proto/cline/common"
import { CloudAuthManager } from "@/custom/cloud/CloudAuthManager"
import type { Controller } from ".."
import { SIGNED_OUT_STATE, toCloudState } from "./_helpers"

/** Claims the one-time GitHub-gated free-trial credits for the signed-in user. */
export async function claimCloudTrial(_c: Controller, _r: EmptyRequest): Promise<CloudState> {
	const manager = CloudAuthManager.peek()
	return toCloudState(manager ? await manager.claimTrial() : SIGNED_OUT_STATE)
}
