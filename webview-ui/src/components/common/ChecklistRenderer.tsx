import { cn } from "@heroui/react"
import { parseFocusChainItem } from "@shared/focus-chain-utils"
import { CheckIcon } from "lucide-react"
import React, { useCallback, useEffect, useRef, useState } from "react"
import LightMarkdown from "./LightMarkdown"

interface ChecklistRendererProps {
	text: string
}

interface ChecklistItem {
	checked: boolean
	text: string
}

const ChecklistRenderer: React.FC<ChecklistRendererProps> = ({ text }) => {
	const containerRef = useRef<HTMLDivElement>(null)
	const [lastCompletedIndex, setLastCompletedIndex] = useState(-1)
	const [isUserScrolling, setIsUserScrolling] = useState(false)
	const scrollTimeoutRef = useRef<NodeJS.Timeout>()

	const parseChecklistItems = (text: string): ChecklistItem[] => {
		const lines = text.split("\n").filter((line) => line.trim())
		const items: ChecklistItem[] = []

		for (const line of lines) {
			const trimmedLine = line.trim()
			const parsed = parseFocusChainItem(trimmedLine)
			if (parsed) {
				// Streamed focus-chain updates can repeat the same step back-to-back
				// (e.g. a partial then final write of the list). Collapse consecutive
				// duplicates so each step renders once, while still keeping
				// non-consecutive repeats (steps revisited later in the task).
				const prev = items[items.length - 1]
				if (prev && prev.checked === parsed.checked && prev.text === parsed.text) {
					continue
				}
				items.push({ checked: parsed.checked, text: parsed.text })
			}
		}

		return items
	}

	const items = parseChecklistItems(text)

	// Index of the step currently being worked on (first unchecked). Falls back to
	// -1 when everything is done, so the final step renders as a completed check.
	const activeIndex = items.findIndex((item) => !item.checked)

	// Handle user scroll detection
	// This prevents jumpy scrolling when the task is streaming and users are viewing the focus chain list
	const handleScroll = useCallback(() => {
		setIsUserScrolling(true)
		if (scrollTimeoutRef.current) {
			clearTimeout(scrollTimeoutRef.current)
		}
		scrollTimeoutRef.current = setTimeout(() => {
			setIsUserScrolling(false)
		}, 1000) // Reset after 1 second of no scrolling
	}, [])

	// Auto-scroll to show the most recently completed item when in scroll mode
	useEffect(() => {
		if (items.length >= 10 && containerRef.current && !isUserScrolling) {
			// Find the last completed item
			let currentLastCompletedIndex = -1
			for (let i = items.length - 1; i >= 0; i--) {
				if (items[i].checked) {
					currentLastCompletedIndex = i
					break
				}
			}

			// Only auto-scroll if there's a new completion or first time
			if (currentLastCompletedIndex >= 0 && currentLastCompletedIndex !== lastCompletedIndex) {
				setLastCompletedIndex(currentLastCompletedIndex)

				// Use scrollIntoView for more accurate positioning
				const container = containerRef.current
				const itemElements = container.children
				if (itemElements[currentLastCompletedIndex]) {
					itemElements[currentLastCompletedIndex].scrollIntoView({
						behavior: "smooth",
						block: "start",
					})
				}
			}
		}
	}, [items, lastCompletedIndex, isUserScrolling])

	// Cleanup timeout on unmount
	useEffect(() => {
		return () => {
			if (scrollTimeoutRef.current) {
				clearTimeout(scrollTimeoutRef.current)
			}
		}
	}, [])

	if (items.length === 0) {
		// If no checklist items found, return the original text
		return <div style={{ whiteSpace: "pre-wrap" }}>{text}</div>
	}

	return (
		<div
			className={cn("text-sm flex flex-col gap-0.5", items.length >= 10 ? "max-h-52 overflow-y-auto" : "h-auto visible")}
			onScroll={handleScroll}
			ref={containerRef}
			style={{
				lineHeight: "1.3",
			}}>
			{items.map((item, index) => {
				// Derive a visual state per step so the transcript reads like a live
				// progress checklist:
				//  - steps the active one has passed are shown as done (teal check),
				//    even if their checkbox has not been flipped yet ("transition to a
				//    checkmark once the next message arrives")
				//  - the active step (first unfinished) shows a cobalt spinning ring
				//  - steps after the active one are quiet pending dots
				// When everything is complete (activeIndex === -1) every step - including
				// the last - becomes a teal checkmark.
				const isDone = item.checked || (activeIndex !== -1 && index < activeIndex)
				const isActive = activeIndex !== -1 && index === activeIndex
				return (
					// biome-ignore lint/suspicious/noArrayIndexKey: Using index as key for checklist items
					<div className="flex items-start gap-1.5 p-0.5" key={`checklist-item-${index}`}>
						<span
							aria-label={isDone ? "completed" : isActive ? "in progress" : "pending"}
							className="checklist-step-marker shrink-0 mt-0.5 inline-flex items-center justify-center size-4"
							role="img">
							{isDone ? (
								<CheckIcon
									className="checklist-step-check text-[color:var(--vd-teal-check)]"
									size={14}
									strokeWidth={3}
								/>
							) : isActive ? (
								<span className="checklist-step-ring" />
							) : (
								<span className="checklist-step-pending" />
							)}
						</span>
						<div
							className={cn(
								"text-sm break-words flex-1 leading-5",
								isDone ? "text-description line-through opacity-70" : "text-foreground",
							)}>
							<LightMarkdown compact text={item.text} />
						</div>
					</div>
				)
			})}
		</div>
	)
}

export default ChecklistRenderer
