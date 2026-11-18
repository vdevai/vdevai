/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */
import type { StringRequest } from "@shared/proto/cline/common"
import type { LicenseState } from "@shared/proto/cline/omniroute"
import { LicenseManager } from "@/custom/licensing/LicenseManager"
import type { Controller } from ".."
import { licenseView } from "./_helpers"

/** Verifies and stores a Pro license key offline (Ed25519). */
export async function activateLicense(_c: Controller, r: StringRequest): Promise<LicenseState> {
	await LicenseManager.peek()?.activate(r.value ?? "")
	return licenseView()
}
