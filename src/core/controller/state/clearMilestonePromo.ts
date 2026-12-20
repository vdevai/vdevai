import { Empty } from "@/shared/proto/cline/common"
import { Logger } from "@/shared/services/Logger"
import type { Controller } from ".."

/** Sentinel value used by the webview to mark the promo for a given milestone. */
const PROMO_PREFIX = "milestone-promo:"

/**
 * Marks a milestone promo as shown/closed by clearing `pendingMilestonePromo`
 * and recording `lastShownMilestonePromo` so the same milestone is never shown
 * again. Reuses `dismissBanner` (StringRequest) to avoid a new RPC.
 *
 * @param request.value `"milestone-promo:<milestone>"`.
 */
export async function clearMilestonePromo(controller: Controller, request: { value?: string }): Promise<Empty> {
	const value = request.value ?? ""
	if (!value.startsWith(PROMO_PREFIX)) {
		return {}
	}
	const milestone = Number(value.slice(PROMO_PREFIX.length))
	if (!Number.isInteger(milestone) || milestone <= 0) {
		return {}
	}
	try {
		const state = controller.stateManager
		state.setGlobalState("lastShownMilestonePromo", milestone)
		state.setGlobalState("pendingMilestonePromo", undefined)
		await controller.postStateToWebview()
	} catch (error) {
		Logger.error("[MilestonePromo] Failed to clear pending promo:", error)
	}
	return {}
}
