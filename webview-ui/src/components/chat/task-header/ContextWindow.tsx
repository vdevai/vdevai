import { getCompactThresholdRatio } from "@shared/contextWindow"
import { useMemo } from "react"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { ContextWindowSummary } from "./ContextWindowSummary"

interface ContextWindowInfoProps {
	tokensIn?: number
	tokensOut?: number
	cacheWrites?: number
	cacheReads?: number
	size?: number
}

interface ContextWindowProgressProps extends ContextWindowInfoProps {
	useAutoCondense: boolean
	lastApiReqTotalTokens?: number
	contextWindow?: number
}

export interface ContextChipState {
	percentage: number
	label: "Compact" | "Compact Now" | "Auto-compact"
	tone: "neutral" | "warm" | "auto"
	autoCompactThreshold: number
}

export function getContextChipState(percentage: number, useAutoCondense: boolean, contextWindow = 200_000): ContextChipState {
	const clamped = Math.max(0, Math.min(100, percentage))
	const autoCompactThreshold = getCompactThresholdRatio(contextWindow, useAutoCondense)
	const atThreshold = clamped >= autoCompactThreshold * 100

	return {
		percentage: clamped,
		label: useAutoCondense && atThreshold ? "Auto-compact" : atThreshold ? "Compact Now" : "Compact",
		tone: useAutoCondense && atThreshold ? "auto" : atThreshold ? "warm" : "neutral",
		autoCompactThreshold,
	}
}

/**
 * Display-only context usage indicator for the task header. The old progress
 * bar was noisy; the tracked token counts remain available in the hover card,
 * while the visible control is a small, NON-interactive chip showing just the
 * percentage used. The manual "compact" action lives next to the Attach button
 * in the chat input, so this chip never triggers compaction itself.
 *
 * Tone still reflects pressure (< threshold neutral, >= threshold warm;
 * auto-compact enabled uses Cline's 75% threshold -> auto) for at-a-glance
 * awareness.
 */
const ContextWindow: React.FC<ContextWindowProgressProps> = ({
	contextWindow = 0,
	lastApiReqTotalTokens = 0,
	useAutoCondense,
	tokensIn,
	tokensOut,
	cacheWrites,
	cacheReads,
}) => {
	const tokenData = useMemo(() => {
		if (!contextWindow) {
			return null
		}
		return {
			percentage: (lastApiReqTotalTokens / contextWindow) * 100,
			max: contextWindow,
			used: lastApiReqTotalTokens,
		}
	}, [contextWindow, lastApiReqTotalTokens])

	if (!tokenData) {
		return null
	}

	const percentage = Math.max(0, Math.min(100, tokenData.percentage))
	const chip = getContextChipState(percentage, useAutoCondense, tokenData.max)
	const title = `${chip.percentage.toFixed(1)}% context used${chip.tone !== "neutral" ? ` · ${chip.label}` : ""}`

	return (
		<div className="vd-context-chip-wrap" data-vd="context">
			<HoverCard>
				<HoverCardContent className="bg-menu rounded-xs shadow-sm">
					<ContextWindowSummary
						autoCompactThreshold={chip.autoCompactThreshold}
						cacheReads={cacheReads}
						cacheWrites={cacheWrites}
						contextWindow={tokenData.max}
						percentage={chip.percentage}
						tokensIn={tokensIn}
						tokensOut={tokensOut}
						tokenUsed={tokenData.used}
					/>
				</HoverCardContent>
				<HoverCardTrigger asChild>
					<span
						aria-label={`${chip.percentage.toFixed(0)}% conversation context used`}
						className={`vd-context-chip vd-context-chip--${chip.tone}`}
						title={title}>
						<span>{chip.percentage.toFixed(0)}%</span>
					</span>
				</HoverCardTrigger>
			</HoverCard>
		</div>
	)
}

export default ContextWindow
