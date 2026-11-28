/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { useState } from "react"
import { normalizeApiConfiguration } from "@/components/settings/utils/providerUtils"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { creditsForTopupUsd, formatCredits } from "@/custom/cloud/credits"
import { DeepModeConfirm } from "@/custom/cloud/DeepModeConfirm"
import { summarizeTrial, trialCreditsLabel } from "@/custom/cloud/trial"
import { getAvailableModes, useCloud } from "@/custom/cloud/useCloud"

const MODES = ["auto", "deep"] as const

const MODE_LABELS: Record<(typeof MODES)[number], string> = {
	auto: "AI-AUTO",
	deep: "DEEP",
}

/**
 * Compact HUD strip shown inside the task header for signed-in cloud users.
 * The full plan/usage view lives in Settings → Plan & Usage.
 */
export const CloudHudBar = () => {
	const { apiConfiguration, mode } = useExtensionState()
	const { state, busy, setRoutingMode } = useCloud()
	const [confirmDeep, setConfirmDeep] = useState(false)
	// AI-AUTO / DEEP and the sprint meter only apply when Cloud is the *selected*
	// provider. Rendering this strip for every signed-in user made VdevAI Key
	// Rotation look like it was routing through Cloud (and offered cloud modes
	// that the current task ignores).
	const selectedProvider = normalizeApiConfiguration(apiConfiguration, mode).selectedProvider
	if (!state.signedIn || selectedProvider !== "vdevai-cloud") {
		return null
	}

	const available = getAvailableModes(state.plan)
	const percent = Math.min(100, Math.max(0, Number(state.usage?.fiveHour?.percent ?? 0)))
	const credits = creditsForTopupUsd(state.usage?.topupBalanceUsd)
	const trial = summarizeTrial(state.usage)
	const trialLabel = trialCreditsLabel(trial)
	const tone = percent >= 90 ? "text-red-400" : percent >= 70 ? "text-amber-400" : "text-emerald-400"
	const manualLabel = state.manualModels?.find((model) => model.id === state.manualModel)?.label

	// DEEP costs ~2× AI-AUTO, so ask first; going back to AI-AUTO is immediate.
	const selectMode = (next: (typeof MODES)[number]) => {
		if (next === "deep" && state.routingMode !== "deep") {
			setConfirmDeep(true)
			return
		}
		void setRoutingMode(next)
	}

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
			{trialLabel ? (
				<span
					className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] uppercase opacity-80"
					title="Free trial credits · AI-AUTO only · never reset">
					{trialLabel}
				</span>
			) : credits > 0 ? (
				<span
					className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] uppercase opacity-80"
					title="Non-expiring VdevAI Credits">
					{formatCredits(credits)} credits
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
							onClick={() => selectMode(mode)}
							title={enabled ? `Switch to ${MODE_LABELS[mode]}` : `${MODE_LABELS[mode]} requires a Pro plan`}
							type="button">
							{MODE_LABELS[mode]}
						</button>
					)
				})}
			</div>

			<span className={`ml-auto font-mono text-[10px] ${tone}`} title="5-hour sprint usage">
				5h {percent}%
			</span>

			<DeepModeConfirm
				onCancel={() => setConfirmDeep(false)}
				onConfirm={() => {
					setConfirmDeep(false)
					void setRoutingMode("deep")
				}}
				open={confirmDeep}
			/>
		</div>
	)
}

export default CloudHudBar
