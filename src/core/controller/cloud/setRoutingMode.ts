/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { CloudState } from "@shared/proto/cline/cloud"
import type { StringRequest } from "@shared/proto/cline/common"
import { CloudAuthManager } from "@/custom/cloud/CloudAuthManager"
import type { Controller } from ".."
import { SIGNED_OUT_STATE, toCloudState } from "./_helpers"

export async function setRoutingMode(_c: Controller, r: StringRequest): Promise<CloudState> {
	const manager = CloudAuthManager.peek()
	return toCloudState(manager ? await manager.setRoutingMode(r.value ?? "auto") : SIGNED_OUT_STATE)
}
