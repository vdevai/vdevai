/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { CloudPlan, CloudState } from "@shared/proto/cline/cloud"
import { ArrowRightIcon, ChevronDownIcon, ChevronUpIcon, CloudIcon } from "lucide-react"
import { useState } from "react"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { welcomeDisplayName } from "@/custom/cloud/WelcomeIdentity"
import "./LiveFailoverCard.css"
import "./WelcomeUsageCard.css"

/**
 * Cloud card on the empty chat: account identity plus the plan.
 *
 * Usage metres live in Settings → Plan & Usage (and the dashboard); the home
 * screen only has to answer "who am I signed in as, and what plan am I on",
 * so this card is identity + plan + Manage plan and nothing else.
 */
export const WelcomeUsageCard = ({ state, plan }: { state: CloudState; plan?: CloudPlan }) => {
	const { navigateToSettings } = useExtensionState()
	const [expanded, setExpanded] = useState(true)
	const planLabel = plan?.label ?? state.plan
	const price = plan?.priceUsd ? `$${plan.priceUsd.toFixed(2)}/mo` : ""
	const display = welcomeDisplayName(state.name, state.email)

	return (
		<section className="vd-live-card vd-welcome-usage" data-testid="welcome-usage-card">
			<div className="vd-live-head">
				<div>
					<div className="vd-live-kicker">
						<CloudIcon className="size-3" /> VdevAI Cloud
					</div>
					<h2 className="vd-live-title" data-testid="welcome-usage-greeting">
						Welcome{display ? `, ${display}` : " back"}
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
						<p className="vd-usage-identity" data-testid="welcome-usage-email">
							Signed in as {state.email}
						</p>
					) : null}
					<div className="vd-usage-foot">
						<span>
							{planLabel}
							{price ? ` · ${price}` : ""} · 1,000 Credits/mo
						</span>
						<button onClick={() => navigateToSettings("cloud")} type="button">
							Manage plan <ArrowRightIcon className="size-2.5" />
						</button>
					</div>
				</>
			) : null}
		</section>
	)
}

export default WelcomeUsageCard
