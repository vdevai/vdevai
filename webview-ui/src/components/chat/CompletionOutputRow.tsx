import { Int64Request } from "@shared/proto/cline/common"
import { CheckIcon, FileDiffIcon, MessageSquareTextIcon } from "lucide-react"
import { memo } from "react"
import { PLATFORM_CONFIG, PlatformType } from "@/config/platform.config"
import { cn } from "@/lib/utils"
import { TaskServiceClient } from "@/services/grpc-client"
import { CopyButton } from "../common/CopyButton"
import SuccessButton from "../common/SuccessButton"
import { QuoteButtonState } from "./ChatRow"
import { MarkdownRow } from "./MarkdownRow"
import QuoteButton from "./QuoteButton"

interface CompletionOutputRowProps {
	text: string
	quoteButtonState: QuoteButtonState
	handleQuoteClick: () => void
	headClassNames?: string
	showActionRow?: boolean
	seeNewChangesDisabled: boolean
	setSeeNewChangesDisabled: (value: boolean) => void
	explainChangesDisabled: boolean
	setExplainChangesDisabled: (value: boolean) => void
	messageTs: number
}

export const CompletionOutputRow = memo(
	({
		headClassNames,
		text,
		quoteButtonState,
		showActionRow,
		seeNewChangesDisabled,
		setSeeNewChangesDisabled,
		explainChangesDisabled,
		setExplainChangesDisabled,
		messageTs,
		handleQuoteClick,
	}: CompletionOutputRowProps) => {
		return (
			<div>
				<div
					className="overflow-hidden rounded-xl border border-(--vscode-panel-border) bg-(--vscode-editorWidget-background)"
					style={{ borderTop: "3px solid var(--vscode-charts-green, #10b981)" }}>
					{/* Header — emerald accent so a finished task reads as "done" at a glance */}
					<div
						className={cn(
							headClassNames,
							"flex items-center justify-between gap-2 border-b border-(--vscode-panel-border) bg-emerald-500/10 px-3 py-2",
						)}>
						<div className="flex min-w-0 items-center gap-2">
							<span className="inline-flex size-5 shrink-0 items-center justify-center rounded-md bg-emerald-500 text-white">
								<CheckIcon className="size-3" />
							</span>
							<span className="truncate text-[13px] font-bold text-emerald-600">Task Completed</span>
							<span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-extrabold tracking-wide text-emerald-600">
								DONE
							</span>
						</div>
						<CopyButton className="text-emerald-600" textToCopy={text} />
					</div>
					{/* Content */}
					<div className="w-full">
						<div className="completion-output-content p-3 text-[12.5px] [&_hr]:opacity-20 [&_p:last-child]:mb-0">
							<MarkdownRow markdown={text} />
							{quoteButtonState.visible && (
								<QuoteButton left={quoteButtonState.left} onClick={handleQuoteClick} top={quoteButtonState.top} />
							)}
						</div>
					</div>
				</div>
				{/* Action Buttons */}
				{showActionRow && (
					<CompletionOutputActionRow
						explainChangesDisabled={explainChangesDisabled}
						messageTs={messageTs}
						seeNewChangesDisabled={seeNewChangesDisabled}
						setExplainChangesDisabled={setExplainChangesDisabled}
						setSeeNewChangesDisabled={setSeeNewChangesDisabled}
					/>
				)}
			</div>
		)
	},
)

CompletionOutputRow.displayName = "CompletionOutputRow"

const CompletionOutputActionRow = memo(
	({
		seeNewChangesDisabled,
		setSeeNewChangesDisabled,
		explainChangesDisabled,
		setExplainChangesDisabled,
		messageTs,
	}: {
		seeNewChangesDisabled: boolean
		setSeeNewChangesDisabled: (value: boolean) => void
		explainChangesDisabled: boolean
		setExplainChangesDisabled: (value: boolean) => void
		messageTs: number
	}) => {
		return (
			<div style={{ paddingTop: 10, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
				<SuccessButton
					disabled={seeNewChangesDisabled}
					onClick={() => {
						setSeeNewChangesDisabled(true)
						TaskServiceClient.taskCompletionViewChanges(
							Int64Request.create({
								value: messageTs,
							}),
						).catch((err) => console.error("Failed to show task completion view changes:", err))
					}}
					style={{
						cursor: seeNewChangesDisabled ? "wait" : "pointer",
						width: "100%",
					}}>
					<FileDiffIcon className="size-3.5 mr-1.5" />
					View Changes
				</SuccessButton>

				{PLATFORM_CONFIG.type === PlatformType.VSCODE && (
					<SuccessButton
						disabled={explainChangesDisabled}
						onClick={() => {
							setExplainChangesDisabled(true)
							TaskServiceClient.explainChanges({
								metadata: {},
								messageTs,
							}).catch((err) => {
								console.error("Failed to explain changes:", err)
								setExplainChangesDisabled(false)
							})
						}}
						style={{
							cursor: explainChangesDisabled ? "wait" : "pointer",
							width: "100%",
						}}>
						<MessageSquareTextIcon className="size-3.5 mr-1.5" />
						{explainChangesDisabled ? "Explaining..." : "Explain Changes"}
					</SuccessButton>
				)}
			</div>
		)
	},
)
