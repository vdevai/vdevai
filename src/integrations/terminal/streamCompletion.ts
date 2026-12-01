/**
 * Race the next chunk of an async stream against an external completion signal.
 *
 * VS Code's shell-integration `execution.read()` stream can stay pending
 * forever, or yield no chunks at all. The `onDidEndTerminalShellExecution`
 * event is the authoritative completion signal for that execution, so the
 * process must not await the stream alone.
 */
export type StreamChunkOrCompletion<T> = { kind: "chunk"; result: IteratorResult<T> } | { kind: "end" }

export async function nextStreamChunkOrCompletion<T>(
	iterator: AsyncIterator<T>,
	completion: Promise<void>,
): Promise<StreamChunkOrCompletion<T>> {
	return await Promise.race([
		iterator.next().then((result) => ({ kind: "chunk" as const, result })),
		completion.then(() => ({ kind: "end" as const })),
	])
}
