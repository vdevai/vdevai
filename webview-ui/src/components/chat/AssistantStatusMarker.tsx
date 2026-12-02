import { CheckIcon, LoaderCircleIcon } from "lucide-react"
import { cn } from "@/lib/utils"

interface AssistantStatusMarkerProps {
	/** True while the assistant is still streaming this row. */
	streaming: boolean
	className?: string
}

/**
 * Leading marker for assistant prose rows: a cobalt spinner while the row is
 * streaming, a teal tick once it is complete.
 *
 * The marker uses explicit CSS sizing instead of Tailwind size utilities. The
 * chat row is the one place where a collapsed status column is especially easy
 * to miss, and the shared theme sets several `size-*` helpers from VS Code's
 * font-size variable. Keeping the dimensions local makes the marker reliable
 * across themes and font settings.
 */
export const AssistantStatusMarker = ({ streaming, className }: AssistantStatusMarkerProps) => (
	<span
		aria-label={streaming ? "In progress" : "Done"}
		className={cn("chat-row-assistant-status", className)}
		data-status={streaming ? "streaming" : "done"}
		role="img">
		{streaming ? (
			<LoaderCircleIcon aria-hidden className="chat-row-assistant-status__spinner" strokeWidth={2} />
		) : (
			<CheckIcon aria-hidden className="chat-row-assistant-status__tick" strokeWidth={3} />
		)}
	</span>
)

AssistantStatusMarker.displayName = "AssistantStatusMarker"
