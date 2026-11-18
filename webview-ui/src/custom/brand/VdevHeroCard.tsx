/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { VdevBracketsMark } from "@/custom/brand/VdevBracketsMark"
import "./VdevHeroCard.css"

/**
 * Shared brand hero card used by onboarding and the empty welcome screen.
 * Keeping one component prevents the two surfaces from drifting visually.
 */
export const VdevHeroCard = ({
	className = "",
	badge = "Free Forever · No Login Required",
}: {
	className?: string
	badge?: string
}) => (
	<section className={`vd-brand-card ${className}`.trim()}>
		<span className="vd-brand-card-badge">{badge}</span>
		<div className="vd-brand-card-lockup">
			<VdevBracketsMark size={30} />
			<span className="vd-brand-card-wordmark">
				VdevAI()<span className="vd-brand-card-semi">;</span>
			</span>
		</div>
		<h1 className="vd-brand-card-headline">AI Code without rate-limit walls!</h1>
		<p>Autonomous AI coding agent built for uninterrupted speed.</p>
	</section>
)

export default VdevHeroCard
