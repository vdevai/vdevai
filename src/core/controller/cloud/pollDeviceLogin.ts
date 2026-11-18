/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { CloudState } from "@shared/proto/cline/cloud"
import type { StringRequest } from "@shared/proto/cline/common"
import { CloudAuthManager } from "@/custom/cloud/CloudAuthManager"
import type { Controller } from ".."
import { toCloudState } from "./_helpers"

export async function pollDeviceLogin(_c: Controller, r: StringRequest): Promise<CloudState> {
	const manager = CloudAuthManager.peek()
	if (!manager) {
		throw new Error("VdevAI Cloud is not initialized")
	}
	return toCloudState(await manager.pollDeviceLogin(r.value ?? ""))
}
