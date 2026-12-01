/**
 * Helpers for VS Code shell-integration (OSC 633) chunks.
 *
 * `\x1b]633;D;<exitCode>\x07` marks command completion. Some VS Code builds
 * leave the `read()` stream open after this marker, so the terminal process
 * must treat the marker itself as completion instead of waiting for the
 * iterator to end.
 */

export interface ShellIntegrationChunk {
	/** True when this chunk contains the OSC 633;D completion marker. */
	hasCompletionMarker: boolean
	/** Exit code carried by the marker, when present. */
	exitCode?: number
	/**
	 * Chunk content with prompt bookkeeping removed after the marker.
	 * For the first chunk this is unchanged: the existing C…D extraction still
	 * needs the marker in place.
	 */
	data: string
}

export function parseShellIntegrationChunk(data: string, isFirstChunk: boolean): ShellIntegrationChunk {
	const matches = [...data.matchAll(/\]633;D(?:;(-?\d+))?/g)]
	const latest = matches[matches.length - 1]
	if (!latest) {
		return { hasCompletionMarker: false, data }
	}

	let exitCode: number | undefined
	if (latest[1] !== undefined) {
		const parsed = Number.parseInt(latest[1], 10)
		if (Number.isInteger(parsed)) {
			exitCode = parsed
		}
	}

	let cleaned = data
	if (!isFirstChunk) {
		const markerIndex = data.search(/\]633;D(?:;-?\d+)?/)
		if (markerIndex !== -1) {
			cleaned = data.slice(0, markerIndex)
		}
	}

	return { hasCompletionMarker: true, exitCode, data: cleaned }
}
