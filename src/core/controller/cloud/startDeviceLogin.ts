/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { DeviceLoginChallenge } from "@shared/proto/cline/cloud"
import type { EmptyRequest } from "@shared/proto/cline/common"
import { CloudAuthManager } from "@/custom/cloud/CloudAuthManager"
import type { Controller } from ".."
import { toDeviceChallenge } from "./_helpers"

export async function startDeviceLogin(_c: Controller, _r: EmptyRequest): Promise<DeviceLoginChallenge> {
	const manager = CloudAuthManager.peek()
	if (!manager) {
		throw new Error("VdevAI Cloud is not initialized")
	}
	return toDeviceChallenge(await manager.startDeviceLogin())
}
