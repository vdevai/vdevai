import type Anthropic from "@anthropic-ai/sdk"
import type { ToolUse } from "@core/assistant-message"
import { markIndexingFinished } from "@core/controller/projectIntelligence/_helpers"
import { getHookModelContext } from "@core/hooks/hook-model-context"
import { getHooksEnabledSafe } from "@core/hooks/hooks-utils"
import * as NotificationHook from "@core/hooks/notification-hook"
import { formatResponse } from "@core/prompts/responses"
import { recordTaskCompletion } from "@core/task/milestonePromo"
import { getActiveUserRequest } from "@core/task/utils/getActiveUserRequest"
import { processFilesIntoText } from "@integrations/misc/extract-text"
import { showSystemNotification } from "@integrations/notifications"
import { telemetryService } from "@services/telemetry"
import { findLastIndex } from "@shared/array"
import { sanitizeCompletionResult, sanitizePartialCompletionResult } from "@shared/completionResult"
import { COMPLETION_RESULT_CHANGES_FLAG } from "@shared/ExtensionMessage"
import { Logger } from "@shared/services/Logger"
import { ClineDefaultTool } from "@shared/tools"
import {
	extractPiInit,
	extractPiUpdate,
	finishProjectIntelligenceIndexing,
	invalidateProjectIntelligenceStatusCache,
	isProjectIntelligenceInitTask,
	recordProjectIntelligenceCompletion,
	stripPiUpdateFromPartial,
	writeProjectIntelligenceFiles,
} from "@/custom/project-intelligence"
import type { ToolResponse } from "../../index"
import { buildUserFeedbackContent } from "../../utils/buildUserFeedbackContent"
import type { IPartialBlockHandler, IToolHandler } from "../ToolExecutorCoordinator"
import type { TaskConfig } from "../types/TaskConfig"
import type { StronglyTypedUIHelpers } from "../types/UIHelpers"
import { getTaskCompletionTelemetry } from "../utils"

const TASK_PREVIEW_MAX_CHARS = 8000

/**
 * Preview of the request the model is currently working on.
 *
 * Using the first `say: "task"` row anchored the double-check to the ORIGINAL
 * request, so a follow-up ("3 new tasks") was verified against the earlier,
 * completed task and the model went back to it.
 */
function getCurrentRequestPreview(config: TaskConfig): string | undefined {
	const active = getActiveUserRequest({
		apiHistory: config.messageState.getApiConversationHistory(),
		clineMessages: config.messageState.getClineMessages(),
	})
	const preview = [active.request, ...active.continuations].filter(Boolean).join("\n\n").trim()
	if (!preview) {
		return undefined
	}
	if (preview.length <= TASK_PREVIEW_MAX_CHARS) {
		return preview
	}
	return `${preview.slice(0, TASK_PREVIEW_MAX_CHARS)}\n...[truncated]`
}

export class AttemptCompletionHandler implements IToolHandler, IPartialBlockHandler {
	readonly name = ClineDefaultTool.ATTEMPT

	getDescription(block: ToolUse): string {
		return `[${block.name}]`
	}

	/**
	 * Handle partial block streaming for attempt_completion
	 */
	async handlePartialBlock(block: ToolUse, uiHelpers: StronglyTypedUIHelpers): Promise<void> {
		const rawResult = uiHelpers.removeClosingTag(block, "result", block.params.result)
		// Never flash `<pi_update>` / `<pi_init>` in the completion UI.
		const withoutPi = stripPiUpdateFromPartial(rawResult)?.replace(/<pi_init>[\s\S]*$/i, "")
		// `removeClosingTag` only strips *partial* trailing tags. A fully streamed
		// `</result>` followed by `<command>…</command>`, a `<task_progress…>` block,
		// or `</attempt_completion>` would still leak into the rendered completion
		// message — especially when the XML is malformed (e.g. a stray quote in
		// `<task_progress">`, or a checklist nested *inside* `<result>`, which the
		// parser swallows into `params.result`). The shared sanitiser cuts everything
		// from the first structural tag and hides half-written trailing tags.
		const result = sanitizePartialCompletionResult(withoutPi)
		if (result) {
			await uiHelpers.say("completion_result", result, undefined, undefined, block.partial)
		}

		// We will handle command in the final execution step
	}

	async execute(config: TaskConfig, block: ToolUse): Promise<ToolResponse> {
		let result: string | undefined = block.params.result
		const command: string | undefined = block.params.command

		// Validate required parameters
		if (!result) {
			config.taskState.consecutiveMistakeCount++
			return await config.callbacks.sayAndCreateMissingParamError(this.name, "result")
		}

		// Project Intelligence: strip the optional structured blocks before the
		// result is shown, saved or fed back to the model.
		const piInitExtraction = extractPiInit(result)
		const piUpdateExtraction = extractPiUpdate(piInitExtraction.text)
		const piInitFiles = piInitExtraction.files
		const piUpdate = piUpdateExtraction.update
		result = piUpdateExtraction.text
		if (!result && piInitFiles) {
			// The indexing task may return only the payload.
			result = "Project Intelligence index updated."
		}
		// The parser ends `result` at the first `</result>`, so a nested
		// `<task_progress>`/`<command>` block (or a stray closing tag) can still be
		// part of the string. Strip it before it is shown, saved, copied or fed back
		// to the model as user feedback.
		result = sanitizeCompletionResult(result)
		if (!result) {
			config.taskState.consecutiveMistakeCount++
			return await config.callbacks.sayAndCreateMissingParamError(this.name, "result")
		}
		block.params.result = result

		config.taskState.consecutiveMistakeCount = 0

		// Double-check completion: reject attempt_completion calls that haven't been re-verified
		if (config.doubleCheckCompletionEnabled && !config.taskState.doubleCheckCompletionPending) {
			config.taskState.doubleCheckCompletionPending = true
			// Remove the partial completion_result message that was shown during streaming
			await config.callbacks.removeLastPartialMessageIfExistsWithType("say", "completion_result")

			const requestPreview = getCurrentRequestPreview(config)
			const requestSection = requestPreview ? `\n\n<current_request>\n${requestPreview}\n</current_request>` : ""

			return formatResponse.toolError(
				"Before completing, re-verify your work against the CURRENT user request (not an earlier, already-completed one). Check that:\n" +
					"1. All requested changes have been made\n" +
					"2. No steps were skipped or partially completed\n" +
					"3. Edge cases and error handling are addressed\n" +
					"4. The solution matches what was asked for, not just what was convenient\n" +
					"5. Output files contain exactly what was specified--no extra columns, fields, debug output, or commentary\n" +
					"6. If the task specifies numerical thresholds or accuracy targets, verify your result meets the criteria. If close but not passing, iterate rather than declaring completion" +
					requestSection +
					"\n\nIf everything checks out, call attempt_completion again with your final result.",
			)
		}
		// Reset so the next attempt_completion pair triggers double-check again
		config.taskState.doubleCheckCompletionPending = false

		// Run PreToolUse hook before execution
		try {
			const { ToolHookUtils } = await import("../utils/ToolHookUtils")
			await ToolHookUtils.runPreToolUseIfEnabled(config, block)
		} catch (error) {
			const { PreToolUseHookCancellationError } = await import("@core/hooks/PreToolUseHookCancellationError")
			if (error instanceof PreToolUseHookCancellationError) {
				return formatResponse.toolDenied()
			}
			throw error
		}

		// Project Intelligence: only the read-only indexing task may write the
		// `.project-ai/` files from a `<pi_init>` payload (budget-capped + atomic).
		//
		// The first `attempt_completion` ends read-only mode. A user can then send
		// follow-up feedback that continues this same Task instance; leaving the
		// guard set would disable every edit/command in that follow-up.
		const firstTaskText = config.messageState.getClineMessages().find((message) => message.say === "task")?.text
		const isPiInitTask = isProjectIntelligenceInitTask(firstTaskText)
		finishProjectIntelligenceIndexing(config.taskState)

		if (piInitFiles) {
			if (isPiInitTask) {
				try {
					await writeProjectIntelligenceFiles(config.cwd, {
						overview: piInitFiles.overview,
						patterns: piInitFiles.patterns,
						progress: piInitFiles.progress,
					})
					invalidateProjectIntelligenceStatusCache(config.cwd)
					markIndexingFinished(config.cwd)
				} catch (error) {
					Logger.warn("[ProjectIntelligence] Failed to write indexed files:", error)
				}
			}
		}

		// Show notification if enabled
		if (config.autoApprovalSettings.enableNotifications) {
			showSystemNotification({
				subtitle: "Task Completed",
				message: result.replace(/\n/g, " "),
			})
		}

		const addNewChangesFlagToLastCompletionResultMessage = async () => {
			// Add newchanges flag if there are new changes to the workspace
			const hasNewChanges = await config.callbacks.doesLatestTaskCompletionHaveNewChanges()
			const clineMessages = config.messageState.getClineMessages()

			const lastCompletionResultMessageIndex = findLastIndex(clineMessages, (m: any) => m.say === "completion_result")
			const lastCompletionResultMessage =
				lastCompletionResultMessageIndex !== -1 ? clineMessages[lastCompletionResultMessageIndex] : undefined
			if (
				lastCompletionResultMessage &&
				lastCompletionResultMessageIndex !== -1 &&
				hasNewChanges &&
				!lastCompletionResultMessage.text?.endsWith(COMPLETION_RESULT_CHANGES_FLAG)
			) {
				await config.messageState.updateClineMessage(lastCompletionResultMessageIndex, {
					text: lastCompletionResultMessage.text + COMPLETION_RESULT_CHANGES_FLAG,
				})
			}
		}

		// Remove any partial completion_result message that may exist
		// Search backwards since other messages may have been inserted after the partial
		const clineMessages = config.messageState.getClineMessages()
		const partialCompletionIndex = findLastIndex(
			clineMessages,
			(m) => m.partial === true && m.type === "say" && m.say === "completion_result",
		)
		if (partialCompletionIndex !== -1) {
			const updatedMessages = [
				...clineMessages.slice(0, partialCompletionIndex),
				...clineMessages.slice(partialCompletionIndex + 1),
			]
			config.messageState.setClineMessages(updatedMessages)
			await config.messageState.saveClineMessagesAndUpdateHistory()
		}

		let commandResult: any

		if (command) {
			// NEVER execute the completion command: nothing may happen after the task
			// is complete (a `npm run dev` here used to appear *after* "Task
			// Completed"). Show it as a suggestion instead, and emit it **before**
			// the completion result so "Task Completed" is the last message.
			await config.callbacks.removeLastPartialMessageIfExistsWithType("ask", "command")
			await config.callbacks.say("command", command, undefined, undefined, false)
			Logger.info(`[attempt_completion] suggested command (not executed): ${command}`)

			// Attempt completion is a special tool where we want to update the focus chain list before the user provides response
			if (!block.partial && config.focusChainSettings.enabled) {
				await config.callbacks.updateFCListFromToolResponse(block.params.task_progress)
			}
		}

		// Send the complete completion_result message LAST (partial was already
		// removed above), so the chat always ends on "Task Completed".
		const completionMessageTs = await config.callbacks.say("completion_result", result, undefined, undefined, false)
		await config.callbacks.saveCheckpoint(true, completionMessageTs)
		await addNewChangesFlagToLastCompletionResultMessage()
		telemetryService.captureTaskCompleted(config.ulid, getTaskCompletionTelemetry(config))

		// Milestone promo: count this completion once per task and surface the
		// crossed milestone to the webview. Never blocks completion.
		try {
			const stateManager = config.services.stateManager
			const { pending } = recordTaskCompletion(stateManager, config.ulid)
			if (pending !== null) {
				stateManager.setGlobalState("pendingMilestonePromo", pending)
				await config.callbacks.postStateToWebview()
			}
		} catch (error) {
			Logger.warn("[MilestonePromo] completion counter failed (non-fatal):", error)
		}

		// Project Intelligence: merge milestones/decisions into `.project-ai/`
		// locally (no extra LLM request). Never blocks completion.
		try {
			const piEnabled = config.services.stateManager.getGlobalSettingsKey("projectIntelligenceEnabled") ?? true
			if (piEnabled && !isPiInitTask) {
				await recordProjectIntelligenceCompletion({
					cwd: config.cwd,
					update: piUpdate,
				})
				invalidateProjectIntelligenceStatusCache(config.cwd)
			}
		} catch (error) {
			Logger.warn("[ProjectIntelligence] Completion update failed (non-fatal):", error)
		}

		// we already sent completion_result says, an empty string asks relinquishes control over button and field
		// in case last command was interactive and in partial state, the UI is expecting an ask response. This ends the command ask response, freeing up the UI to proceed with the completion ask.
		if (config.messageState.getClineMessages().at(-1)?.ask === "command_output") {
			await config.callbacks.say("command_output", "")
		}

		if (!block.partial && config.focusChainSettings.enabled) {
			await config.callbacks.updateFCListFromToolResponse(block.params.task_progress)
		}

		// Run TaskComplete hook BEFORE presenting the "Start New Task" button
		// At this point we know: task is complete, checkpoint saved, result shown to user
		await this.runTaskCompleteHook(config, block)
		await NotificationHook.emitTaskCompleteNotification(
			{
				messageStateHandler: config.messageState,
				taskId: config.taskId,
				hooksEnabled: getHooksEnabledSafe(config.services.stateManager.getGlobalSettingsKey("hooksEnabled")),
				model: getHookModelContext(config.api, config.services.stateManager),
			},
			{ message: result },
		)

		const { response, text, images, files: completionFiles } = await config.callbacks.ask("completion_result", "", false)
		const prefix = "[attempt_completion] Result: Done"
		if (response === "yesButtonClicked") {
			config.taskState.startedNewRequestAfterCompletion = false
			return prefix // signals to recursive loop to stop (for now this never happens since yesButtonClicked will trigger a new task)
		}

		await config.callbacks.say("user_feedback", text ?? "", images, completionFiles)

		// A follow-up after a completion is a NEW request. Drop the previous
		// checklist so a later compaction cannot treat the finished work as the
		// active task (and the summarizer is asked for a fresh one).
		const hasFollowUp = Boolean(text?.trim()) || Boolean(images && images.length > 0) || Boolean(completionFiles?.length)
		if (hasFollowUp) {
			await config.callbacks.resetFocusChainForNewRequest()
			config.taskState.startedNewRequestAfterCompletion = true
		}

		// Run UserPromptSubmit hook when user provides post-completion feedback
		let hookContextModification: string | undefined
		if (text || (images && images.length > 0) || (completionFiles && completionFiles.length > 0)) {
			const userContentForHook = await buildUserFeedbackContent(text, images, completionFiles)

			const hookResult = await config.callbacks.runUserPromptSubmitHook(userContentForHook, "feedback")

			if (hookResult.cancel === true) {
				return formatResponse.toolDenied()
			}

			// Capture hook context modification to add to tool results
			hookContextModification = hookResult.contextModification
		}

		const toolResults: (Anthropic.TextBlockParam | Anthropic.ImageBlockParam)[] = []
		if (commandResult) {
			if (typeof commandResult === "string") {
				toolResults.push({
					type: "text",
					text: commandResult,
				})
			} else if (Array.isArray(commandResult)) {
				toolResults.push(...commandResult)
			}
		}

		if (text) {
			toolResults.push(
				{
					type: "text",
					text: "The user has provided feedback on the results. Consider their input to continue the task, and then attempt completion again.",
				},
				{
					type: "text",
					text: `<feedback>\n${text}\n</feedback>`,
				},
			)
		}

		// Add hook context modification if provided
		if (hookContextModification) {
			toolResults.push({
				type: "text" as const,
				text: `<hook_context source="UserPromptSubmit">\n${hookContextModification}\n</hook_context>`,
			})
		}

		const fileContentString = completionFiles?.length ? await processFilesIntoText(completionFiles) : ""
		if (fileContentString) {
			toolResults.push({
				type: "text" as const,
				text: fileContentString,
			})
		}

		if (images && images.length > 0) {
			toolResults.push(...formatResponse.imageBlocks(images))
		}

		// Return the tool results as a complex response
		return [
			{
				type: "text" as const,
				text: prefix,
			},
			...toolResults,
		]
	}

	/**
	 * Runs the TaskComplete hook after user confirms task completion.
	 * This is a non-cancellable, observation-only hook similar to TaskCancel.
	 * Errors are logged but do not affect task completion.
	 */
	private async runTaskCompleteHook(config: TaskConfig, block: ToolUse): Promise<void> {
		const hooksEnabled = getHooksEnabledSafe(config.services.stateManager.getGlobalSettingsKey("hooksEnabled"))
		if (!hooksEnabled) {
			return
		}

		try {
			const { executeHook } = await import("@core/hooks/hook-executor")

			await executeHook({
				hookName: "TaskComplete",
				hookInput: {
					taskComplete: {
						taskMetadata: {
							taskId: config.taskId,
							ulid: config.ulid,
							result: block.params.result || "",
							command: block.params.command || "",
						},
					},
				},
				isCancellable: false, // Non-cancellable - task is already complete
				say: config.callbacks.say,
				setActiveHookExecution: undefined, // Explicitly undefined for non-cancellable hooks
				clearActiveHookExecution: undefined, // Explicitly undefined for non-cancellable hooks
				messageStateHandler: config.messageState,
				taskId: config.taskId,
				hooksEnabled,
				model: getHookModelContext(config.api, config.services.stateManager),
			})
		} catch (error) {
			// TaskComplete hook failed - non-fatal, just log
			Logger.error("[TaskComplete Hook] Failed (non-fatal):", error)
		}
	}
}
