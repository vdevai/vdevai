/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { formatCredits } from "./credits"
import type { TrialSummary } from "./trial"

/**
 * Free-trial credit meter: allotted / used / left plus a progress bar.
 *
 * Shared by Settings → Plan & Usage and the account page so a free user always
 * sees how much of the one-time grant is left (and can tell the difference
 * between "not claimed yet" and "used up, upgrade to Pro").
 */
export const TrialUsageMeter = ({ trial }: { trial: TrialSummary }) => {
	const tone = trial.percent >= 90 ? "bg-red-500" : trial.percent >= 70 ? "bg-amber-500" : "bg-emerald-500"

	return (
		<div className="flex flex-col gap-1" data-testid="trial-usage-meter">
			<div className="flex items-center justify-between text-xs">
				<span className="font-medium">Free credits</span>
				<span className="text-description">
					{trial.claimed
						? `${formatCredits(trial.remaining)} / ${formatCredits(trial.granted)} Credits`
						: "Not claimed yet"}
				</span>
			</div>
			<div className="h-2 w-full overflow-hidden rounded-full bg-(--vscode-input-background)">
				<div className={`h-full rounded-full ${tone}`} style={{ width: `${trial.percent}%` }} />
			</div>
			<div className="flex items-center justify-between text-[11px] text-description">
				<span>
					{formatCredits(trial.used)} used · {formatCredits(trial.remaining)} left
				</span>
				<span>{trial.claimed ? `${trial.percent}% used · never reset` : "One-time · AI-AUTO · claim to start"}</span>
			</div>
		</div>
	)
}

export default TrialUsageMeter
