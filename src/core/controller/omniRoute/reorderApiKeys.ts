/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */
import type { ApiKeyPool, ReorderApiKeysRequest } from "@shared/proto/cline/omniroute"
import { LicenseManager } from "@/custom/licensing/LicenseManager"
import type { Controller } from ".."
import { poolView } from "./_helpers"

/** Pro-only: sets the auto-failover order of the pool. */
export async function reorderApiKeys(_c: Controller, r: ReorderApiKeysRequest): Promise<ApiKeyPool> {
	await LicenseManager.peek()?.reorderApiKeys(r.ids ?? [])
	return poolView()
}
