import { ClineMessage } from "@shared/ExtensionMessage"
import React, { useCallback } from "react"
import Thumbnails from "@/components/common/Thumbnails"
import { getModeSpecificFields, normalizeApiConfiguration } from "@/components/settings/utils/providerUtils"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { MissionHud } from "@/custom/pool/MissionHud"
import { PoolStatusPill } from "@/custom/pool/PoolStatusPill"
import { SavingsBadge } from "@/custom/savings/SavingsBadge"
import CopyTaskButton from "./buttons/CopyTaskButton"
import DeleteTaskButton from "./buttons/DeleteTaskButton"
import NewTaskButton from "./buttons/NewTaskButton"
import OpenDiskConversationHistoryButton from "./buttons/OpenDiskConversationHistoryButton"
import { CheckpointError } from "./CheckpointError"
import { FocusChain } from "./FocusChain"

const IS_DEV = process.env.IS_DEV === '"true"'
interface TaskHeaderProps {
	task: ClineMessage
	tokensIn: number
	tokensOut: number
	doesModelSupportPromptCache: boolean
	cacheWrites?: number
	cacheReads?: number
	totalCost: number
	lastApiReqTotalTokens?: number
	lastProgressMessageText?: string
	showFocusChainPlaceholder?: boolean
	onClose: () => void
	onSendMessage?: (command: string, files: string[], images: string[]) => void
}

const BUTTON_CLASS = "max-h-3 border-0 font-bold bg-transparent hover:opacity-100 text-foreground"

const TaskHeader: React.FC<TaskHeaderProps> = ({
	task,
	tokensIn,
	tokensOut,
	cacheWrites,
	cacheReads,
	totalCost,
	lastApiReqTotalTokens,
	lastProgressMessageText,
	showFocusChainPlaceholder,
	onClose,
	onSendMessage,
}) => {
	const {
		apiConfiguration,
		currentTaskItem,
		checkpointManagerErrorMessage,
		focusChainSettings,
		navigateToSettings,
		mode,
		expandTaskHeader: isTaskExpanded,
	} = useExtensionState()

	const activeProvider = mode === "plan" ? apiConfiguration?.planModeApiProvider : apiConfiguration?.actModeApiProvider
	const poolActive = activeProvider === "omniroute"

	// Simplified computed values
	const { selectedModelInfo } = normalizeApiConfiguration(apiConfiguration, mode)
	const modeFields = getModeSpecificFields(apiConfiguration, mode)

	const isCostAvailable =
		(totalCost &&
			modeFields.apiProvider === "openai" &&
			modeFields.openAiModelInfo?.inputPrice &&
			modeFields.openAiModelInfo?.outputPrice) ||
		(modeFields.apiProvider !== "vscode-lm" &&
			modeFields.apiProvider !== "ollama" &&
			modeFields.apiProvider !== "lmstudio" &&
			modeFields.apiProvider !== "openai-codex") // Subscription-based, no per-token costs

	// Event handlers
	const handleCheckpointSettingsClick = useCallback(() => {
		navigateToSettings("features")
	}, [navigateToSettings])

	const toolbar = (
		<div className="flex items-center justify-between gap-2" data-vd="header-tools">
			<div className="flex items-center gap-1">
				<CopyTaskButton className={BUTTON_CLASS} taskText={task.text} />
				<DeleteTaskButton className={BUTTON_CLASS} taskId={currentTaskItem?.id} taskSize={currentTaskItem?.size} />
				{IS_DEV && <OpenDiskConversationHistoryButton className={BUTTON_CLASS} taskId={currentTaskItem?.id} />}
			</div>
			<div className="flex items-center gap-1">
				{poolActive && <PoolStatusPill />}
				{poolActive && <SavingsBadge />}
				{isCostAvailable && (
					<div
						className="vd-cost mx-1 px-1 py-0.25 rounded-full inline-flex shrink-0 text-badge-background bg-badge-foreground/80 items-center"
						id="price-tag">
						<span className="text-xs sm:text-sm">${totalCost?.toFixed(4)}</span>
					</div>
				)}
				<NewTaskButton className={BUTTON_CLASS} onClick={onClose} />
			</div>
		</div>
	)

	return (
		<div className="py-2 px-4 flex flex-col gap-2">
			{/* Display Checkpoint Error */}
			<CheckpointError
				checkpointManagerErrorMessage={checkpointManagerErrorMessage}
				handleCheckpointSettingsClick={handleCheckpointSettingsClick}
			/>
			{/* Task Header */}
			<div className="relative overflow-hidden flex flex-col gap-1.5 z-10 py-1">
				{/* Mission HUD: status, recent actions, token meter and pool activity */}
				<MissionHud
					cacheReads={cacheReads}
					cacheWrites={cacheWrites}
					contextWindow={selectedModelInfo?.contextWindow}
					lastApiReqTotalTokens={lastApiReqTotalTokens}
					onSendMessage={onSendMessage}
					poolActive={poolActive}
					taskText={task.text}
					tokensIn={tokensIn}
					tokensOut={tokensOut}
					toolbar={toolbar}
				/>

				{/* Expand/Collapse Task Details */}
				{isTaskExpanded && (
					<div className="flex flex-col break-words" key={`task-details-${currentTaskItem?.id}`}>
						{((task.images && task.images.length > 0) || (task.files && task.files.length > 0)) && (
							<Thumbnails files={task.files ?? []} images={task.images ?? []} />
						)}
					</div>
				)}
			</div>

			{/* Display Focus Chain To-Do List */}
			{focusChainSettings.enabled && (
				<FocusChain
					currentTaskItemId={currentTaskItem?.id}
					lastProgressMessageText={lastProgressMessageText}
					showPlaceholderWhenEmpty={showFocusChainPlaceholder}
				/>
			)}
		</div>
	)
}

export default TaskHeader
