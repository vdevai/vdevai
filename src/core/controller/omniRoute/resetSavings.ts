/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */
import type { Empty, EmptyRequest } from "@shared/proto/cline/common"
import { SavingsTracker } from "@/custom/savings/SavingsTracker"
import type { Controller } from ".."

/** Clears the local savings rollup. */
export async function resetSavings(_c: Controller, _r: EmptyRequest): Promise<Empty> {
	await SavingsTracker.peek()?.reset()
	return {}
}
