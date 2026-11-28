/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { CloudPlan, CloudState } from "@shared/proto/cline/cloud"
import { ArrowRightIcon, ChevronDownIcon, ChevronUpIcon, CloudIcon } from "lucide-react"
import { useState } from "react"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { formatCredits } from "@/custom/cloud/credits"
import { summarizeTrial } from "@/custom/cloud/trial"
import { welcomeDisplayName } from "@/custom/cloud/WelcomeIdentity"
import "./LiveFailoverCard.css"
import "./WelcomeUsageCard.css"
import "./WelcomeCloudCard.css"

/**
 * Cloud card on the empty chat while VdevAI Cloud is the active provider.
 *
 * Shows who is signed in and which plan is active — usage lives in Settings →
 * Plan & Usage. The free-rotation card collapses underneath it, so the active
 * path is never ambiguous.
 */
export const WelcomeCloudCard = ({ state, plan }: { state: CloudState; plan?: CloudPlan }) => {
	const { navigateToSettings } = useExtensionState()
	const [expanded, setExpanded] = useState(true)
	const paid = state.plan !== "free"
	const planLabel = plan?.label ?? (paid ? state.plan : "Free")
	const trial = summarizeTrial(state.usage)
	const mode = (state.routingMode || "auto").toUpperCase()
	const price = plan?.priceUsd ? `$${plan.priceUsd.toFixed(2)}/mo` : ""
	const display = welcomeDisplayName(state.name, state.email)
	const planLine = paid
		? `${planLabel}${price ? ` · ${price}` : ""} · 1,000 Credits/mo`
		: `${planLabel} · ${formatCredits(trial?.granted ?? 0)} one-time credits · AI-${mode === "DEEP" ? "DEEP" : "AUTO"}`

	return (
		<section className="vd-live-card vd-cloud-active" data-testid="welcome-cloud-card">
			<div className="vd-live-head">
				<div>
					<div className="vd-live-kicker">
						<CloudIcon className="size-3" /> VdevAI Cloud
					</div>
					<h2 className="vd-live-title vd-cloud-active-title" data-testid="welcome-cloud-greeting">
						Welcome{display ? `, ${display}` : " back"}
						<span className="vd-cloud-active-pill">Active</span>
					</h2>
				</div>
				<div className="vd-usage-head-actions">
					<span className="vd-usage-plan">{planLabel}</span>
					<button
						aria-expanded={expanded}
						aria-label={expanded ? "Collapse account details" : "Expand account details"}
						className="vd-live-toggle"
						onClick={() => setExpanded((value) => !value)}
						title={expanded ? "Collapse account details" : "Expand account details"}
						type="button">
						{expanded ? <ChevronUpIcon className="size-3" /> : <ChevronDownIcon className="size-3" />}
					</button>
				</div>
			</div>

			{expanded ? (
				<>
					{state.email ? (
						<p className="vd-usage-identity" data-testid="welcome-cloud-email">
							Signed in as {state.email}
						</p>
					) : null}
					<div className="vd-usage-foot">
						<span>{planLine}</span>
						<button onClick={() => navigateToSettings("cloud")} type="button">
							Manage plan <ArrowRightIcon className="size-2.5" />
						</button>
					</div>
				</>
			) : null}
		</section>
	)
}

export default WelcomeCloudCard
