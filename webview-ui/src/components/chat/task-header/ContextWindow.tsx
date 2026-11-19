import { FoldVerticalIcon } from "lucide-react"
import { type MouseEvent, useCallback, useMemo } from "react"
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
	onSendMessage?: (command: string, files: string[], images: string[]) => void
}

const WARM_THRESHOLD = 75
const SAFETY_THRESHOLD = 92
const AUTO_COMPACT_THRESHOLD = 0.75
const SAFETY_COMPACT_THRESHOLD = 0.92

export interface ContextChipState {
	percentage: number
	label: "Compact" | "Compact Now" | "Auto-compact"
	tone: "neutral" | "warm" | "auto"
	autoCompactThreshold: number
}

export function getContextChipState(percentage: number, useAutoCondense: boolean): ContextChipState {
	const clamped = Math.max(0, Math.min(100, percentage))
	const isWarm = clamped >= WARM_THRESHOLD && clamped < SAFETY_THRESHOLD
	const isCritical = clamped >= SAFETY_THRESHOLD
	const isAutoCompact = isCritical || (useAutoCondense && clamped >= WARM_THRESHOLD)

	return {
		percentage: clamped,
		label: isAutoCompact ? "Auto-compact" : isWarm ? "Compact Now" : "Compact",
		tone: isAutoCompact ? "auto" : isWarm ? "warm" : "neutral",
		autoCompactThreshold: useAutoCondense ? AUTO_COMPACT_THRESHOLD : SAFETY_COMPACT_THRESHOLD,
	}
}

/**
 * Compact control for the task header. The old progress bar was noisy; the
 * tracked token counts remain available in the hover card, while the visible
 * control is a small stateful chip:
 *
 *   < 75%  Compact (neutral)
 *   75-91% Compact Now (warm, still manual)
 *   >= 92% or Auto-compact enabled at 75% -> Auto-compact
 */
const ContextWindow: React.FC<ContextWindowProgressProps> = ({
	contextWindow = 0,
	lastApiReqTotalTokens = 0,
	onSendMessage,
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

	const handleCompact = useCallback(
		(event: MouseEvent<HTMLButtonElement>) => {
			event.preventDefault()
			event.stopPropagation()
			onSendMessage?.("/compact", [], [])
		},
		[onSendMessage],
	)

	if (!tokenData) {
		return null
	}

	const percentage = Math.max(0, Math.min(100, tokenData.percentage))
	const chip = getContextChipState(percentage, useAutoCondense)
	const title = `${chip.percentage.toFixed(1)}% context used · click to compact`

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
					<button
						aria-label={`${chip.label} conversation context`}
						className={`vd-context-chip vd-context-chip--${chip.tone}`}
						onClick={handleCompact}
						title={title}
						type="button">
						<FoldVerticalIcon className="size-3" />
						<span>{chip.label}</span>
					</button>
				</HoverCardTrigger>
			</HoverCard>
		</div>
	)
}

export default ContextWindow
