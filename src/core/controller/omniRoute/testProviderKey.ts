/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { TestProviderKeyRequest, TestProviderKeyResult } from "@shared/proto/cline/omniroute"
import { testProviderKey as runKeyTest } from "@/custom/pool/providerKeyTest"
import type { Controller } from ".."

/**
 * Validates a BYOK key against its provider (not the gateway, whose admin API
 * requires a dashboard session) and reports whether native tool calls work.
 */
export async function testProviderKey(_c: Controller, r: TestProviderKeyRequest): Promise<TestProviderKeyResult> {
	const result = await runKeyTest(r.key ?? "", r.provider, { baseUrl: r.baseUrl, model: r.model })
	return {
		ok: result.ok,
		provider: result.provider,
		model: result.model,
		toolSupport: result.toolSupport,
		message: result.message,
	}
}
