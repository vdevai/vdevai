import { findLastIndex } from "@shared/array"
import type { ClineMessage } from "@shared/ExtensionMessage"

/**
 * Maximum number of characters copied from the latest user request into the
 * resumption prompt. The full request is already in the conversation history;
 * this is only an anchor so the model knows which request is still active.
 */
const MAX_ANCHOR_CHARS = 8_000

export interface TaskResumeContext {
	/**
	 * The latest user instruction that is still in progress, if any.
	 *
	 * Resuming a task must continue this request. Without it the model tends to
	 * "reassess" the whole conversation and fall back to the first task, even
	 * when a newer follow-up was interrupted mid-flight.
	 */
	latestUserRequest?: string
	/** True when any earlier `attempt_completion` finished successfully. */
	hasCompletedWork: boolean
	/** True when `latestUserRequest` arrived after the most recent completion. */
	latestRequestIsActive: boolean
}

/**
 * Builds the resume anchors from the persisted UI messages.
 *
 * The last persisted message is often `api_req_started` (removed on resume) or
 * `checkpoint_created`, not `completion_result`. Looking only at the last
 * message therefore misclassifies an interrupted follow-up as a brand-new
 * interrupted task. Instead, compare the last completion with the last real
 * user feedback.
 */
export function getTaskResumeContext(clineMessages: ClineMessage[]): TaskResumeContext {
	if (clineMessages.length === 0) {
		return { hasCompletedWork: false, latestRequestIsActive: false }
	}

	// `partial` completion rows are streamed text, not a completed attempt.
	const lastCompletionIndex = findLastIndex(
		clineMessages,
		(message) => (message.say === "completion_result" && message.partial !== true) || message.ask === "completion_result",
	)

	const lastUserFeedbackIndex = findLastIndex(
		clineMessages,
		(message) => message.say === "user_feedback" && Boolean(message.text?.trim()),
	)

	if (lastUserFeedbackIndex === -1) {
		return { hasCompletedWork: lastCompletionIndex !== -1, latestRequestIsActive: false }
	}

	const latestRequestIsActive = lastUserFeedbackIndex > lastCompletionIndex
	const rawRequest = latestRequestIsActive ? clineMessages[lastUserFeedbackIndex].text?.trim() : undefined
	const latestUserRequest =
		rawRequest && rawRequest.length > MAX_ANCHOR_CHARS
			? `${rawRequest.slice(0, MAX_ANCHOR_CHARS)}\n...[truncated; the full request is in the conversation history]`
			: rawRequest

	return {
		latestUserRequest,
		hasCompletedWork: lastCompletionIndex !== -1,
		latestRequestIsActive,
	}
}
