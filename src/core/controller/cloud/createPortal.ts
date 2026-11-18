/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { type EmptyRequest, String as ProtoString } from "@shared/proto/cline/common"
import * as vscode from "vscode"
import { CloudAuthManager } from "@/custom/cloud/CloudAuthManager"
import type { Controller } from ".."

export async function createPortal(_c: Controller, _r: EmptyRequest): Promise<ProtoString> {
	const manager = CloudAuthManager.peek()
	if (!manager) {
		throw new Error("VdevAI Cloud is not initialized")
	}

	const { portalUrl } = await manager.createPortal()
	if (!portalUrl) {
		throw new Error("The payment provider did not return a customer portal URL")
	}
	await vscode.env.openExternal(vscode.Uri.parse(portalUrl))
	return ProtoString.create({ value: portalUrl })
}
