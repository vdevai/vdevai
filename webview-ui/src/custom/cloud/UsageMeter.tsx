/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { CloudUsageWindow } from "@shared/proto/cline/cloud"

interface UsageMeterProps {
	label: string
	window?: CloudUsageWindow
	/** Estimated active hours left, computed from the remaining USD budget. */
	hoursRemaining?: number
}

export const UsageMeter = ({ label, window, hoursRemaining }: UsageMeterProps) => {
	const percent = Math.min(100, Math.max(0, Number(window?.percent ?? 0)))
	const tone = percent >= 90 ? "bg-red-500" : percent >= 70 ? "bg-amber-500" : "bg-emerald-500"
	const reset = window?.resetAt ? new Date(window.resetAt) : undefined
	const resetLabel = reset && !Number.isNaN(reset.getTime()) ? reset.toLocaleString() : "—"
	const hours = Number(hoursRemaining ?? 0)

	return (
		<div className="flex flex-col gap-1">
			<div className="flex items-center justify-between text-xs">
				<span className="font-medium">{label}</span>
				<span className="text-description">
					{percent}% · {window?.requests ?? 0} request{(window?.requests ?? 0) === 1 ? "" : "s"}
				</span>
			</div>
			<div className="h-2 w-full overflow-hidden rounded-full bg-(--vscode-input-background)">
				<div className={`h-full rounded-full ${tone}`} style={{ width: `${percent}%` }} />
			</div>
			<div className="flex items-center justify-between text-[11px] text-description">
				<span>{hours > 0 ? `≈ ${hours}h of AI-AUTO coding left` : "Allowance used"}</span>
				<span>Resets {resetLabel}</span>
			</div>
		</div>
	)
}
