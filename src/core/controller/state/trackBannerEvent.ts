import { BannerService } from "@/services/banner/BannerService"
import { getDistinctId } from "@/services/logging/distinctId"
import {
	MILESTONE_PROMO_BANNER_ID,
	parsePromoEventType,
	sendMilestonePromoEvent,
} from "@/services/milestonePromo/PromoEventService"
import { Empty } from "@/shared/proto/cline/common"
import type { TrackBannerEventRequest } from "@/shared/proto/cline/state"
import { Logger } from "@/shared/services/Logger"
import type { Controller } from ".."

/**
 * Tracks a banner event (e.g., dismiss, click).
 *
 * Milestone-promo funnel events are multiplexed through this same RPC to avoid
 * a proto regeneration: `bannerId === "milestone-promo"` with
 * `eventType = "<action>:<milestone>"` (e.g. `shown:5`, `clicked_signin:10`,
 * `closed:20`). They are forwarded to the cloud promo endpoint (privacy-safe:
 * distinctId, milestone, action, version only).
 *
 * @param controller The controller instance
 * @param request The request containing banner ID and event type
 * @returns Empty response
 */
export async function trackBannerEvent(_controller: Controller, request: TrackBannerEventRequest): Promise<Empty> {
	const { bannerId, eventType } = request
	if (!bannerId) {
		return {}
	}

	if (bannerId === MILESTONE_PROMO_BANNER_ID) {
		const promo = parsePromoEventType(eventType)
		if (!promo) {
			Logger.error("[MilestonePromo] Invalid event type:", eventType)
			return {}
		}
		try {
			await sendMilestonePromoEvent(getDistinctId(), promo.milestone, promo.action)
		} catch (error) {
			Logger.error("[MilestonePromo] Failed to track promo event:", error)
		}
		return {}
	}

	if (eventType !== "dismiss") {
		Logger.error("Unsupported event type ", eventType)
		return {}
	}
	try {
		await BannerService.get().sendBannerEvent(bannerId, eventType)
	} catch (error) {
		Logger.error("Failed to track banner event:", error)
	}
	return {}
}
