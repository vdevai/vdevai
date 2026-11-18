/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */
import type { AddApiKeyRequest, ApiKeyPool } from "@shared/proto/cline/omniroute"
import { LicenseManager } from "@/custom/licensing/LicenseManager"
import type { Controller } from ".."
import { poolView } from "./_helpers"

/**
 * Adds a key to the pool. The free-tier cap is enforced here (server side);
 * the returned pool carries `maxApiKeys` so the UI can show the upgrade prompt.
 */
export async function addApiKey(_c: Controller, r: AddApiKeyRequest): Promise<ApiKeyPool> {
	await LicenseManager.peek()?.addApiKey(r.provider, r.key, r.label, r.baseUrl, r.model)
	return poolView()
}
