/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */
import type { EmptyRequest } from "@shared/proto/cline/common"
import type { OmniRouteStatus } from "@shared/proto/cline/omniroute"
import type { Controller } from ".."
import { currentStatus } from "./_helpers"

/** Returns the current local gateway status (and nudges a re-probe). */
export async function getStatus(_c: Controller, _r: EmptyRequest): Promise<OmniRouteStatus> {
	return currentStatus()
}
