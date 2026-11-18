/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { estimateHoursRemaining, PLAN_MODES, useCloud } from "@/custom/cloud/useCloud"

const MODES = ["auto", "deep"] as const

/**
 * Compact HUD strip shown inside the task header for signed-in cloud users.
 * The full plan/usage view lives in Settings → Plan & Usage.
 */
export const CloudHudBar = () => {
	const { state, busy, setRoutingMode } = useCloud()
	if (!state.signedIn) {
		return null
	}

	const available = PLAN_MODES[state.plan] ?? []
	const percent = Math.min(100, Math.max(0, Number(state.usage?.fiveHour?.percent ?? 0)))
	const hours = estimateHoursRemaining(state.usage?.fiveHour?.remainingUsd, state.plan, 5)
	const tone = percent >= 90 ? "text-red-400" : percent >= 70 ? "text-amber-400" : "text-emerald-400"
	const manualLabel = state.manualModels?.find((model) => model.id === state.manualModel)?.label

	return (
		<div
			className="mt-1 flex items-center gap-2 rounded-md border border-(--vscode-panel-border) bg-(--vscode-editorWidget-background)/50 px-2 py-1"
			title={state.error ?? `VdevAI Cloud · ${state.plan}${manualLabel ? ` · ${manualLabel}` : ""}`}>
			<span className="text-[10px] font-semibold tracking-wide">Cloud</span>
			<span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] uppercase opacity-80">{state.plan}</span>
			{state.manualModel ? (
				<span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] uppercase opacity-80" title={manualLabel}>
					manual
				</span>
			) : null}

			<div className="flex gap-0.5">
				{MODES.map((mode) => {
					const enabled = available.includes(mode)
					const selected = state.routingMode === mode
					return (
						<button
							aria-pressed={selected}
							className={`rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wide transition-colors ${
								selected ? "vdev-mode-active" : "opacity-65 hover:bg-list-background-hover"
							} ${!enabled ? "cursor-not-allowed opacity-25" : "cursor-pointer"}`}
							disabled={!enabled || busy}
							key={mode}
							onClick={() => void setRoutingMode(mode)}
							title={enabled ? `Switch to ${mode.toUpperCase()}` : `${mode.toUpperCase()} requires a higher plan`}
							type="button">
							{mode.toUpperCase()}
						</button>
					)
				})}
			</div>

			<span className={`ml-auto font-mono text-[10px] ${tone}`} title="5-hour rolling usage">
				5h {percent}%{hours > 0 ? ` · ~${hours}h` : ""}
			</span>
		</div>
	)
}

export default CloudHudBar
