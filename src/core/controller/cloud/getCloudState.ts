/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { CloudState } from "@shared/proto/cline/cloud"
import type { EmptyRequest } from "@shared/proto/cline/common"
import { CloudAuthManager } from "@/custom/cloud/CloudAuthManager"
import type { Controller } from ".."
import { SIGNED_OUT_STATE, toCloudState } from "./_helpers"

export async function getCloudState(_c: Controller, _r: EmptyRequest): Promise<CloudState> {
	const manager = CloudAuthManager.peek()
	return toCloudState(manager ? await manager.getState() : SIGNED_OUT_STATE)
}
