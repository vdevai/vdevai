import type { FocusChainSettings } from "@shared/FocusChainSettings"
import { describe, it } from "mocha"
import "should"
import { TaskState } from "../../TaskState"
import { FocusChainManager } from ".."

const FOCUS_CHAIN_SETTINGS: FocusChainSettings = { enabled: true, remindClineInterval: 6 }

function createManager(taskState: TaskState): FocusChainManager {
	return new FocusChainManager({
		taskId: "test-task",
		taskState,
		mode: "act",
		stateManager: { getGlobalSettingsKey: () => "act" } as never,
		postStateToWebview: async () => {},
		say: async () => undefined,
		focusChainSettings: FOCUS_CHAIN_SETTINGS,
	})
}

describe("FocusChainManager.resetForNewRequest", () => {
	it("clears the completed checklist of the previous request", async () => {
		const taskState = new TaskState()
		taskState.currentFocusChainChecklist = "- [x] old task one\n- [x] old task two"
		taskState.todoListWasUpdatedByUser = true
		taskState.apiRequestsSinceLastTodoUpdate = 9

		await createManager(taskState).resetForNewRequest()

		;(taskState.currentFocusChainChecklist === null).should.equal(true)
		taskState.todoListWasUpdatedByUser.should.equal(false)
		taskState.apiRequestsSinceLastTodoUpdate.should.equal(0)
	})

	it("keeps a tiny follow-up working by only recommending a new checklist", async () => {
		const taskState = new TaskState()
		taskState.currentFocusChainChecklist = "- [x] old task"
		const manager = createManager(taskState)

		await manager.resetForNewRequest()
		const instructions = manager.generateFocusChainInstructions()

		// Advisory only: never the blocking "UPDATE REQUIRED - You MUST" copy.
		instructions.should.not.containEql("TODO LIST UPDATE REQUIRED")
		instructions.should.containEql("task_progress")
	})
})
