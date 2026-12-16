export interface SummarizeTaskOptions {
	/** True when the active request is a follow-up that started after a completion. */
	requiresFreshChecklist?: boolean
}

export const summarizeTask = (
	focusChainSettings?: { enabled: boolean },
	cwd?: string,
	isMultiRootEnabled?: boolean,
	options: SummarizeTaskOptions = {},
) => {
	// Build CWD display text
	const CWD = cwd ? cwd.toPosix() : ""

	// Build MULTI_ROOT_HINT text (matches pattern in tools.ts)
	const MULTI_ROOT_HINT = isMultiRootEnabled
		? " Use @workspace:path syntax (e.g., @frontend:src/index.ts) to specify a workspace."
		: ""

	return `<explicit_instructions type="summarize_task">
The current conversation is rapidly running out of context. Now, your urgent task is to create a comprehensive detailed summary of the conversation so far, paying close attention to the user's explicit requests and your previous actions.
This summary should be thorough in capturing technical details, code patterns, and architectural decisions that would be essential for continuing development work without losing context.

You have only two options: If you are immediately prepared to call the attempt_completion tool, and have completed all items in your task_progress list, you may call attempt_completion at this time. If you are not prepared to call the attempt_completion tool, and have not completed all items in your task_progress list, you must call the summarize_task tool - in this case you must call the summarize_task tool whether you are in PLAN or ACT mode.

You MUST ONLY respond to this message by using either the attempt_completion tool or the summarize_task tool call. When using the summarize_task tool call, you must include ALL information in the summary required for continuing with the task at hand. This is because you will lose access to all messages other than this summary.

A follow-up the user sent after a successful attempt_completion (delivered inside a <feedback> block) is the CURRENT ACTIVE REQUEST. The original <task> is historical once it reached an attempt_completion: never put it in Section 2, and never restart or re-investigate it.

Do NOT call attempt_completion from this step merely because an existing task_progress checklist is fully checked. That checklist may belong to an earlier, already-completed request. Only the CURRENT ACTIVE REQUEST decides whether the work is done.

When responding with the summarize_task tool call, follow these instructions:

Before providing your final summary, wrap your analysis in <thinking> tags to organize your thoughts and ensure you've covered all necessary points. In your analysis process:
1. Chronologically analyze each message and section of the conversation. For each section thoroughly identify:
   - The user's explicit requests and intents
   - Your approach to addressing the user's requests
   - Key decisions, technical concepts and code patterns
   - Specific details like file names, full code snippets, function signatures, file edits, etc
2. Double-check for technical accuracy and completeness, addressing each required element thoroughly.

Your summary MUST use this exact three-section schema. Do not merge, reorder, or blur these sections — keeping completed work strictly separate from the active request is what prevents the model from re-running finished work after compaction.

## COMPLETED & VERIFIED TASKS (DO NOT REPEAT)
List every prior user request that already reached reality — i.e. a successful attempt_completion — together with the files it created/modified and any commands that were already run and verified. State explicitly that these are DONE and must NOT be re-run, re-investigated, or re-summarized.

## CURRENT ACTIVE REQUEST (EXECUTE ONLY THIS)
Reproduce the latest, still-uncompleted user prompt VERBATIM. Copy it from the newest <feedback> or <user_message> block in the conversation — that is where a follow-up sent after an attempt_completion arrives. Do not paraphrase, merge, or blend it with completed history. If the only prompt you can find is the initial <task>, then that request already completed: use its follow-up instead. If the user issued follow-ups that redirect the work, list them chronologically beneath the verbatim current request. This is the ONLY thing to execute next.

## KEY TECHNICAL STATE
Only the file paths, constraints, environment facts, and in-progress details required to execute Section 2. Omit anything that is purely historical or already covered by Section 1. When files are strictly needed, end the summary with a plain \`## REQUIRED FILES\` heading followed by one \`- <path>\` line per file; otherwise omit that heading entirely.

In your analysis process:
- For each message, identify the user's explicit request, your approach, key decisions, code patterns, and specific file names / code snippets / signatures.
- Treat any request that produced a successful attempt_completion as COMPLETED & VERIFIED and never place it in Section 2.
- The most recent user message defines Section 2: preserve it verbatim and pay special attention to it.
- Required files must be listed (relative to the current working directory ${CWD}) under a plain \`## REQUIRED FILES\` heading as \`- <path>\` lines when strictly needed to execute Section 2.${MULTI_ROOT_HINT}

${
	focusChainSettings?.enabled
		? `Updating task progress:
There is an optional task_progress parameter which you should use to provide an updated checklist to keep the user informed of the latest state of the progress for this task. You should always return the most up to date version of the checklist if there is already an existing checklist. If no task_progress list was included in the previous context, you should NOT create a new task_progress list - do not return a new task_progress list if one does not already exist.${
				options.requiresFreshChecklist
					? `\nThe existing checklist belongs to an earlier request that already completed. Create a FRESH task_progress checklist for the CURRENT ACTIVE REQUEST instead of copying the old, fully-checked one.`
					: ""
			}`
		: ""
}

Usage:
<summarize_task>
<context>Your detailed summary</context>
${focusChainSettings?.enabled ? `<task_progress>task_progress list here</task_progress>` : ""}
</summarize_task>

Here's an example of how your output should be structured:

<example>
<thinking>
[Your thought process, ensuring all points are covered thoroughly and accurately]
</thinking>
<summarize_task>
<context>
## COMPLETED & VERIFIED TASKS (DO NOT REPEAT)
- [Prior user request that already reached attempt_completion]
   - Files: [files created/modified]
   - Commands run & verified: [commands]
   - Status: DONE — do not re-run, re-investigate, or re-summarize.

## CURRENT ACTIVE REQUEST (EXECUTE ONLY THIS)
[The latest uncompleted user prompt, reproduced VERBATIM]
- Follow-ups (chronological, if any): [verbatim redirects]

## KEY TECHNICAL STATE
- Active progress: [what is in-flight right now]
- Constraints: [requirements, gotchas]

## REQUIRED FILES
- [file path 1]
- [file path 2]
</context>
${
	focusChainSettings?.enabled
		? `<task_progress>
- [x] Completed task example
- [x] Completed task example
- [ ] Remaining task example
- [ ] Remaining task example
</task_progress>`
		: ""
}
</summarize_task>
</example>

</explicit_instructions>\n
`
}

export const continuationPrompt = (summaryText: string, activeRequestAnchor?: string) => `
This session is being continued from a previous conversation that ran out of context. The conversation is summarized below using a strict three-section schema:
${summaryText}.
${activeRequestAnchor ? `\n${activeRequestAnchor}\n` : ""}
IMPORTANT RULES for resuming from this summary:
- Treat everything under "COMPLETED & VERIFIED TASKS (DO NOT REPEAT)" as DONE. Do NOT re-run, re-investigate, or re-summarize any of that prior work.
- Execute ONLY the request under "CURRENT ACTIVE REQUEST (EXECUTE ONLY THIS)". That request is reproduced verbatim; do not blur it with completed history.
- If an ACTIVE USER REQUEST block is present, it was copied verbatim from the conversation and OUTRANKS the summary. When the two disagree, follow the block.
- Use "KEY TECHNICAL STATE" solely to support executing the current active request.

Continue the conversation from where it left off without asking the user any further questions. Pay special attention to the current active request above rather than any earlier task message. If the current active request or its follow-ups start with "/newtask", "/smol", "/compact", "/newrule", or "/reportbug", indicate to the user that they will need to run that command again.
`
