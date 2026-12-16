/**
 * Parses the "Required Files" list out of a compaction summary.
 *
 * The summarizer has used two formats over time:
 * - the upstream Cline numbered section (`9. Required Files:`)
 * - the VdevAI three-section schema (`## REQUIRED FILES`)
 *
 * Both are accepted so a prompt change can never silently disable the
 * post-compaction file re-read.
 */
export function parseRequiredFiles(summary: string | undefined): string[] {
	if (!summary) {
		return []
	}

	const lines = summary.replace(/\r\n/g, "\n").split("\n")
	const files: string[] = []
	let collecting = false

	for (const rawLine of lines) {
		const line = rawLine.trim()

		if (!collecting) {
			if (/^(?:#{2,4}\s*required files|9\.\s*(?:optional\s+)?required files)\s*:?\s*$/i.test(line)) {
				collecting = true
			}
			continue
		}

		if (!line) {
			continue
		}

		const bullet = /^[-*]\s*(.+)$/.exec(line)
		if (bullet) {
			const value = (bullet[1] ?? "").trim()
			// Skip the placeholder the prompt example uses.
			if (value && !/^\[.*\]$/.test(value)) {
				files.push(value)
			}
			continue
		}

		// A new heading or numbered section ends the list.
		if (/^#{2,4}\s+/.test(line) || /^\d+\.\s+/.test(line)) {
			break
		}
	}

	return files
}
