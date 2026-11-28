/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { BUILD_FLAVOR, checkCheckoutMode } from "@shared/build/flavor"
import { String as ProtoString, type StringRequest } from "@shared/proto/cline/common"
import * as vscode from "vscode"
import { CloudAuthManager } from "@/custom/cloud/CloudAuthManager"
import type { Controller } from ".."

const PLANS = new Set(["pro"])

export async function createCheckout(_c: Controller, r: StringRequest): Promise<ProtoString> {
	const plan = (r.value ?? "").toLowerCase()
	if (!PLANS.has(plan)) {
		throw new Error("Unknown plan. Use pro.")
	}

	const manager = CloudAuthManager.peek()
	if (!manager) {
		throw new Error("VdevAI Cloud is not initialized")
	}

	const { checkoutUrl } = await manager.createCheckout(plan)
	if (!checkoutUrl) {
		throw new Error("The payment provider did not return a checkout URL")
	}

	// Catch an environment mismatch before the browser opens: a test-mode
	// checkout on a production build takes no money and never activates a plan.
	const modeCheck = checkCheckoutMode(checkoutUrl, BUILD_FLAVOR)
	if (modeCheck.level === "warn") {
		void vscode.window.showWarningMessage(`VdevAI: ${modeCheck.message}`)
	}

	await vscode.env.openExternal(vscode.Uri.parse(checkoutUrl))
	return ProtoString.create({ value: checkoutUrl })
}
