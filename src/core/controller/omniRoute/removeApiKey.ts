/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */
import type { StringRequest } from "@shared/proto/cline/common"
import type { ApiKeyPool } from "@shared/proto/cline/omniroute"
import { LicenseManager } from "@/custom/licensing/LicenseManager"
import type { Controller } from ".."
import { poolView } from "./_helpers"

/** Removes a key from the pool. */
export async function removeApiKey(_c: Controller, r: StringRequest): Promise<ApiKeyPool> {
	await LicenseManager.peek()?.removeApiKey(r.value ?? "")
	return poolView()
}
