import { isFocusChainItem } from "@shared/focus-chain-utils"
import { memo, useMemo } from "react"
import ChecklistRenderer from "../common/ChecklistRenderer"
import MarkdownBlock from "../common/MarkdownBlock"

/**
 * Split a markdown string into ordered chunks so that runs of focus-chain
 * checklist lines (`- [ ] …`, `- [x] …`) can be rendered with the same
 * tick / spinning-ring markers used by the task-list header, while any other
 * text keeps rendering through the normal markdown pipeline.
 *
 * Previously the assistant's to-do lists showed up in the transcript as plain
 * markdown (or `[role=checkbox]` boxes) with no status markers, unlike the
 * header's FocusChain. This restores parity: done steps get a teal tick, the
 * active step a cobalt spinner, pending steps a hollow dot.
 */
type Chunk = { kind: "markdown"; text: string } | { kind: "checklist"; text: string }

function splitChecklistChunks(markdown: string): Chunk[] {
	const lines = markdown.split(/\r?\n/)
	const chunks: Chunk[] = []
	let buffer: string[] = []
	let bufferIsChecklist = false

	const flush = () => {
		if (buffer.length === 0) {
			return
		}
		chunks.push({ kind: bufferIsChecklist ? "checklist" : "markdown", text: buffer.join("\n") })
		buffer = []
	}

	for (const line of lines) {
		const trimmed = line.trim()
		// An empty line ends a checklist run so surrounding prose still renders.
		const isItem = trimmed !== "" && isFocusChainItem(trimmed)
		if (buffer.length === 0) {
			bufferIsChecklist = isItem
			buffer.push(line)
			continue
		}
		if (isItem === bufferIsChecklist && trimmed !== "") {
			buffer.push(line)
		} else {
			flush()
			bufferIsChecklist = isItem
			buffer.push(line)
		}
	}
	flush()

	return chunks
}

export const MarkdownRow = memo(({ markdown, showCursor }: { markdown?: string; showCursor?: boolean }) => {
	const chunks = useMemo(() => (markdown ? splitChecklistChunks(markdown) : []), [markdown])
	const hasChecklist = chunks.some((chunk) => chunk.kind === "checklist")

	if (!hasChecklist) {
		return (
			<div className="wrap-anywhere overflow-hidden [&_p]:mb-0">
				<MarkdownBlock markdown={markdown} showCursor={showCursor} />
			</div>
		)
	}

	return (
		<div className="wrap-anywhere overflow-hidden [&_p]:mb-0">
			{chunks.map((chunk, index) =>
				chunk.kind === "checklist" ? (
					// biome-ignore lint/suspicious/noArrayIndexKey: transcript chunks are positional
					<div className="my-1" key={`checklist-chunk-${index}`}>
						<ChecklistRenderer text={chunk.text} />
					</div>
				) : (
					// biome-ignore lint/suspicious/noArrayIndexKey: transcript chunks are positional
					<div className="[&_p]:mb-0" key={`markdown-chunk-${index}`}>
						<MarkdownBlock markdown={chunk.text} showCursor={showCursor} />
					</div>
				),
			)}
		</div>
	)
})

MarkdownRow.displayName = "MarkdownRow"
