import { HistoryItem } from "@shared/HistoryItem"
import { StringRequest } from "@shared/proto/cline/common"
import { TaskResponse } from "@shared/proto/cline/task"
import { ShowMessageType } from "@shared/proto/host/window"
import { HostProvider } from "@/hosts/host-provider"
import { Logger } from "@/shared/services/Logger"
import { Controller } from ".."
import { sendChatButtonClickedEvent } from "../ui/subscribeToChatButtonClicked"

function toTaskResponse(item: HistoryItem): TaskResponse {
	return TaskResponse.create({
		id: item.id,
		task: item.task || "",
		ts: item.ts || 0,
		isFavorited: item.isFavorited || false,
		size: item.size || 0,
		totalCost: item.totalCost || 0,
		tokensIn: item.tokensIn || 0,
		tokensOut: item.tokensOut || 0,
		cacheWrites: item.cacheWrites || 0,
		cacheReads: item.cacheReads || 0,
	})
}

/**
 * Shows a task with the specified ID.
 *
 * The recent-tasks card depends on this being forgiving: a stale in-memory
 * history row (or a failed chat-navigation event) must not leave the user
 * stuck on Welcome with only a console error. If the cached row fails to
 * initialize we re-read the task from disk once and retry.
 */
export async function showTaskWithId(controller: Controller, request: StringRequest): Promise<TaskResponse> {
	try {
		const id = request.value

		// Fast path: the row already in ExtensionState.
		const taskHistory = controller.stateManager.getGlobalStateKey("taskHistory")
		const cachedItem = taskHistory.find((item) => item.id === id)

		let historyItem: HistoryItem | undefined
		if (cachedItem) {
			try {
				await controller.initTask(undefined, undefined, undefined, cachedItem)
				historyItem = cachedItem
			} catch (error) {
				const reason = error instanceof Error ? error.message : String(error)
				Logger.error(`[showTaskWithId] cached row failed for ${id}: ${reason}; retrying from disk`)
			}
		}

		if (!historyItem) {
			// Read metadata fresh. This also repairs a history row that was
			// persisted before a field was added (e.g. ulid/range metadata).
			const fetched = await controller.getTaskWithId(id)
			historyItem = fetched.historyItem
			await controller.initTask(undefined, undefined, undefined, historyItem)
		}

		// Navigation is cosmetic once the task is initialized; never fail the
		// open because the chat-button stream is temporarily unavailable.
		try {
			await sendChatButtonClickedEvent()
		} catch (error) {
			Logger.error(
				`[showTaskWithId] task ${id} opened but chat navigation failed: ${
					error instanceof Error ? error.message : String(error)
				}`,
			)
		}

		return toTaskResponse(historyItem)
	} catch (error) {
		// Logger intentionally omits error args outside verbose builds, so include
		// the message in the primary string. Without this the log only said
		// "Error in showTaskWithId:" and the webview silently stayed on Welcome.
		const message = error instanceof Error ? `${error.message}\n${error.stack ?? ""}` : String(error)
		Logger.error(`Error in showTaskWithId: ${message}`)
		HostProvider.window.showMessage({
			type: ShowMessageType.ERROR,
			message: `Could not open task: ${error instanceof Error ? error.message : String(error)}`,
		})
		throw error
	}
}
