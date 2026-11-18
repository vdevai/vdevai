/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */
import type { EmptyRequest } from "@shared/proto/cline/common"
import type { LicenseState } from "@shared/proto/cline/omniroute"
import { LicenseManager } from "@/custom/licensing/LicenseManager"
import type { Controller } from ".."
import { licenseView } from "./_helpers"

/** Removes the stored license and returns to the free tier. */
export async function deactivateLicense(_c: Controller, _r: EmptyRequest): Promise<LicenseState> {
	await LicenseManager.peek()?.deactivate()
	return licenseView()
}
