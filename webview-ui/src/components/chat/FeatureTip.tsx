import { LightbulbIcon } from "lucide-react"
import { memo, useCallback, useEffect, useRef, useState } from "react"
import { cn } from "@/lib/utils"

interface FeatureTipItem {
	text: string
}

const FEATURE_TIPS: FeatureTipItem[] = [
	{
		text: 'Enable "Double-Check Completion" in settings to have VdevAI verify its work before finishing a task.',
	},
	{
		text: "Add a project rules file to your repo root so VdevAI follows your team conventions automatically.",
	},
	{
		text: "Switch to Plan Mode to discuss and plan an approach before VdevAI takes action.",
	},
	{
		text: "Use @ in the chat input to add files, folders, or URLs as context for your task.",
	},
	{
		text: "Set up MCP Settings to give VdevAI access to external tools and APIs.",
	},
	{
		text: "VdevAI creates checkpoints after changes — you can always restore to a previous state.",
	},
	{
		text: "Use /compact to condense long conversations and free up context window space.",
	},
	{
		text: "Enable auto-approve for read-only tools like file reads to speed up exploration.",
	},
	{
		text: "Use the quote button to select text from VdevAI's response and reference it in your reply.",
	},
	{
		text: "You can drag and drop images into the chat to share screenshots with VdevAI.",
	},
	{
		text: "VdevAI can browse websites — ask it to test your local dev server in the browser.",
	},
	{
		text: "Use /reportbug to quickly file a GitHub issue with diagnostic context included.",
	},
	{
		text: 'You can disable these tips in Settings → Features → "Feature Tips".',
	},
]

const SHOW_DELAY_MS = 2000
const CYCLE_INTERVAL_MS = 8000
const FADE_DURATION_MS = 300

/**
 * Shows rotating feature tips below the "Thinking..." indicator.
 * Appears after a brief delay and cycles through tips while VdevAI is thinking.
 */
export const FeatureTip = memo(() => {
	const [isVisible, setIsVisible] = useState(false)
	const [hasFadedIn, setHasFadedIn] = useState(false)
	const [isFading, setIsFading] = useState(false)
	const [tipIndex, setTipIndex] = useState(() => Math.floor(Math.random() * FEATURE_TIPS.length))
	const cycleTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
	const showTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
	const fadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

	const currentTip = FEATURE_TIPS[tipIndex]

	const advanceTip = useCallback(() => {
		setIsFading(true)
		fadeTimerRef.current = setTimeout(() => {
			setTipIndex((prev) => (prev + 1) % FEATURE_TIPS.length)
			setIsFading(false)
		}, FADE_DURATION_MS)
	}, [])

	useEffect(() => {
		showTimerRef.current = setTimeout(() => {
			setIsVisible(true)
			// Trigger fade-in on next frame so transition applies
			requestAnimationFrame(() => setHasFadedIn(true))
			cycleTimerRef.current = setInterval(advanceTip, CYCLE_INTERVAL_MS)
		}, SHOW_DELAY_MS)

		return () => {
			if (showTimerRef.current) {
				clearTimeout(showTimerRef.current)
			}
			if (cycleTimerRef.current) {
				clearInterval(cycleTimerRef.current)
			}
			if (fadeTimerRef.current) {
				clearTimeout(fadeTimerRef.current)
			}
		}
	}, [advanceTip])

	if (!isVisible) {
		return null
	}

	return (
		<div
			className={cn(
				"vd-tip mt-2 ml-1 flex items-start gap-2 rounded-lg border px-2.5 py-1.5 transition-opacity duration-300",
				!hasFadedIn || isFading ? "opacity-0" : "opacity-100",
			)}>
			<span aria-hidden className="vd-tip-badge">
				<LightbulbIcon className="size-3" />
			</span>
			<span className="vd-tip-text">
				<span className="vd-tip-label">TIP</span>
				{currentTip.text}
			</span>
		</div>
	)
})

FeatureTip.displayName = "FeatureTip"
