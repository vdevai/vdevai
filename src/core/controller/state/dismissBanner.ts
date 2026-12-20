import { BannerService } from "@/services/banner/BannerService"
import type { StringRequest } from "@/shared/proto/cline/common"
import { Empty } from "@/shared/proto/cline/common"
import { Logger } from "@/shared/services/Logger"
import type { Controller } from ".."
import { clearMilestonePromo } from "./clearMilestonePromo"

/** Prefix the webview uses to flag a milestone-promo dismissal. */
const PROMO_PREFIX = "milestone-promo:"

/**
 * Dismisses a banner and sends telemetry.
 *
 * Also doubles as the "milestone promo shown/closed" hook: when
 * `request.value` starts with `"milestone-promo:"` the pending promo is cleared
 * and recorded instead of being treated as a remote banner id. This lets the
 * webview acknowledge a promo without a dedicated RPC.
 *
 * @param controller The controller instance
 * @param request The request containing the banner ID to dismiss
 * @returns Empty response
 */
export async function dismissBanner(controller: Controller, request: StringRequest): Promise<Empty> {
	const bannerId = request.value

	if (!bannerId) {
		return {}
	}

	if (bannerId.startsWith(PROMO_PREFIX)) {
		return clearMilestonePromo(controller, request)
	}

	try {
		await BannerService.get().dismissBanner(bannerId)
		await controller.postStateToWebview()
	} catch (error) {
		Logger.error("Failed to dismiss banner:", error)
	}
	return {}
}
