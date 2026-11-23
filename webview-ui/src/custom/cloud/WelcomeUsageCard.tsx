/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { CloudPlan, CloudState } from "@shared/proto/cline/cloud"
import { ArrowRightIcon, CloudIcon } from "lucide-react"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { UsageMeter } from "@/custom/cloud/UsageMeter"
import { estimateHoursRemaining } from "@/custom/cloud/useCloud"
import "./LiveFailoverCard.css"
import "./WelcomeUsageCard.css"

/** Paid-plan counterpart to the free rotation card: current usage, not an upsell. */
export const WelcomeUsageCard = ({ state, plan }: { state: CloudState; plan?: CloudPlan }) => {
	const { navigateToSettings } = useExtensionState()
	const planLabel = plan?.label ?? state.plan
	const price = plan?.priceUsd ? `$${plan.priceUsd.toFixed(2)}/mo` : ""

	return (
		<section className="vd-live-card vd-welcome-usage">
			<div className="vd-live-head">
				<div>
					<div className="vd-live-kicker">
						<CloudIcon className="size-3" /> VdevAI Cloud
					</div>
					<h2 className="vd-live-title">Usage</h2>
				</div>
				<span className="vd-usage-plan">{planLabel}</span>
			</div>

			<div className="vd-usage-meters">
				<UsageMeter
					hoursRemaining={estimateHoursRemaining(state.usage?.fiveHour?.remainingUsd, state.plan, 5, state.routingMode)}
					label="5-hour window"
					window={state.usage?.fiveHour}
				/>
				<UsageMeter
					hoursRemaining={estimateHoursRemaining(
						state.usage?.monthly?.remainingUsd,
						state.plan,
						Number.POSITIVE_INFINITY,
						state.routingMode,
					)}
					label="This month"
					window={state.usage?.monthly}
				/>
			</div>

			<div className="vd-usage-foot">
				<span>
					{planLabel}
					{price ? ` · ${price}` : ""} · AI credit ${Number(state.usage?.topupBalanceUsd ?? 0).toFixed(2)}
				</span>
				<button onClick={() => navigateToSettings("cloud")} type="button">
					Manage plan <ArrowRightIcon className="size-2.5" />
				</button>
			</div>
		</section>
	)
}

export default WelcomeUsageCard
