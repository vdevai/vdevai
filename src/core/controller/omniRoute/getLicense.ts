/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */
import type { EmptyRequest } from "@shared/proto/cline/common"
import type { LicenseState } from "@shared/proto/cline/omniroute"
import type { Controller } from ".."
import { licenseView } from "./_helpers"

/** Returns the cached tier (offline; no keychain or network access). */
export async function getLicense(_c: Controller, _r: EmptyRequest): Promise<LicenseState> {
	return licenseView()
}
