/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */
import type { EmptyRequest } from "@shared/proto/cline/common"
import type { ApiKeyPool } from "@shared/proto/cline/omniroute"
import type { Controller } from ".."
import { poolView } from "./_helpers"

/** Returns the redacted API key pool. */
export async function getApiKeyPool(_c: Controller, _r: EmptyRequest): Promise<ApiKeyPool> {
	return poolView()
}
