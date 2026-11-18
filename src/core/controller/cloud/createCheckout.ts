/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { String as ProtoString, type StringRequest } from "@shared/proto/cline/common"
import * as vscode from "vscode"
import { CloudAuthManager } from "@/custom/cloud/CloudAuthManager"
import type { Controller } from ".."

const PLANS = new Set(["starter", "pro", "max"])

export async function createCheckout(_c: Controller, r: StringRequest): Promise<ProtoString> {
	const plan = (r.value ?? "").toLowerCase()
	if (!PLANS.has(plan)) {
		throw new Error("Unknown plan. Use starter, pro or max.")
	}

	const manager = CloudAuthManager.peek()
	if (!manager) {
		throw new Error("VdevAI Cloud is not initialized")
	}

	const { checkoutUrl } = await manager.createCheckout(plan)
	if (!checkoutUrl) {
		throw new Error("The payment provider did not return a checkout URL")
	}
	await vscode.env.openExternal(vscode.Uri.parse(checkoutUrl))
	return ProtoString.create({ value: checkoutUrl })
}
