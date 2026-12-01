import type { PresentationPriority } from "./presentation-types"

export type { PresentationPriority }

type TaskPresentationSchedulerOptions = {
	flush: () => Promise<void>
	getDelayMs: (priority: PresentationPriority) => number
	setTimeoutFn?: typeof setTimeout
	clearTimeoutFn?: typeof clearTimeout
	onFlushError?: (error: unknown) => void
}

export class TaskPresentationScheduler {
	private scheduledTimer: ReturnType<typeof setTimeout> | undefined
	private scheduledPriority: PresentationPriority | undefined
	private pendingPriority: PresentationPriority | undefined
	/**
	 * The one authoritative in-flight flush. Keeping the "is flushing" signal
	 * and the promise in a single field prevents the wedged state where
	 * `flushInProgress` is true but there is no promise to await (which used to
	 * spin `while (flushInProgress) await undefined` and starve the event loop).
	 */
	private activeFlush: Promise<{ error?: unknown }> | undefined
	private disposed = false

	private readonly flush: () => Promise<void>
	private readonly getDelayMs: (priority: PresentationPriority) => number
	private readonly setTimeoutFn: typeof setTimeout
	private readonly clearTimeoutFn: typeof clearTimeout
	private readonly onFlushError?: (error: unknown) => void

	constructor(options: TaskPresentationSchedulerOptions) {
		this.flush = options.flush
		this.getDelayMs = options.getDelayMs
		this.setTimeoutFn = options.setTimeoutFn ?? setTimeout
		this.clearTimeoutFn = options.clearTimeoutFn ?? clearTimeout
		this.onFlushError = options.onFlushError
	}

	requestFlush(priority: PresentationPriority = "normal"): void {
		if (this.disposed) {
			return
		}

		this.pendingPriority = this.mergePriority(this.pendingPriority, priority)

		if (this.activeFlush) {
			// pendingPriority is already set above; the active flush's
			// continuation will pick it up when it settles.
			return
		}

		if (this.pendingPriority === "immediate") {
			if (this.scheduledTimer) {
				this.clearTimeoutFn(this.scheduledTimer)
				this.scheduledTimer = undefined
				this.scheduledPriority = undefined
			}
			void this.runFlushCycle({ rethrowErrors: false })
			return
		}

		const nextPriority = this.pendingPriority ?? "normal"

		if (this.scheduledTimer) {
			if (this.scheduledPriority === nextPriority) {
				return
			}

			this.clearTimeoutFn(this.scheduledTimer)
			this.scheduledTimer = undefined
			this.scheduledPriority = undefined
		}

		if (!this.pendingPriority) {
			return
		}

		const delayMs = this.getDelayMs(nextPriority)
		this.scheduledPriority = nextPriority
		this.scheduledTimer = this.setTimeoutFn(() => {
			this.scheduledTimer = undefined
			this.scheduledPriority = undefined
			void this.runFlushCycle({ rethrowErrors: false })
		}, delayMs)
	}

	/**
	 * Flush immediately and await completion.
	 *
	 * Guarantees that at least one flush runs at "immediate" priority after this
	 * call returns, even if a concurrent flush cycle consumed the pending priority
	 * before this call could start its own cycle.
	 *
	 * If the scheduler has already been disposed this is a no-op and resolves
	 * without error. Callers that need a guarantee that the final presentation
	 * was delivered should ensure `dispose()` has not been called before
	 * invoking `flushNow()` (the task streaming finalization path does this
	 * correctly because `dispose()` is only called during `abortTask()`).
	 */
	async flushNow(): Promise<void> {
		if (this.disposed) {
			return
		}

		if (this.scheduledTimer) {
			this.clearTimeoutFn(this.scheduledTimer)
			this.scheduledTimer = undefined
			this.scheduledPriority = undefined
		}

		// Wait for all in-flight flushes to drain before setting our immediate
		// request, so the active flush's continuation cannot consume it first.
		await this.drainActiveFlushes()

		if (this.disposed) {
			return
		}

		this.pendingPriority = this.mergePriority(this.pendingPriority, "immediate")
		await this.runFlushCycle({ rethrowErrors: true })
	}

	/**
	 * Cancel any pending timers and clear queued state without marking the scheduler
	 * as disposed. Use this between API request retries within the same task to prevent
	 * stale timers from firing against reset streaming state.
	 *
	 * Note: any flush that is already in-flight when reset() is called will complete
	 * naturally. The flush callback (presentAssistantMessage) will operate on the
	 * already-reset task state, but since currentStreamingContentIndex will be 0 and
	 * assistantMessageContent will be empty, it will hit the out-of-bounds early-return
	 * path and do nothing harmful.
	 */
	reset(): void {
		if (this.disposed) {
			return
		}
		if (this.scheduledTimer) {
			this.clearTimeoutFn(this.scheduledTimer)
			this.scheduledTimer = undefined
		}
		this.scheduledPriority = undefined
		this.pendingPriority = undefined
		// Note: we intentionally do NOT clear the active flush here. If a flush
		// is in-flight it will complete naturally. The reset only prevents *new*
		// timer-driven flushes from firing on stale state.
	}

	async dispose(): Promise<void> {
		this.disposed = true
		if (this.scheduledTimer) {
			this.clearTimeoutFn(this.scheduledTimer)
			this.scheduledTimer = undefined
		}
		this.scheduledPriority = undefined
		this.pendingPriority = undefined

		await this.drainActiveFlushes()
	}

	/**
	 * Wait until no flush is running. `activeFlush` is the single source of
	 * truth, so this loop always has a real promise to await and cannot spin on
	 * `undefined`.
	 */
	private async drainActiveFlushes(): Promise<void> {
		while (this.activeFlush) {
			const inFlight = this.activeFlush
			// executeFlush() converts rejections into `{ error }`, so this await
			// is safe. Errors from someone else's flush are intentionally not
			// rethrown here; flushNow() only rethrows its own flush below.
			await inFlight
			if (this.activeFlush === inFlight) {
				this.activeFlush = undefined
			}
		}
	}

	private async executeFlush(): Promise<{ error?: unknown }> {
		try {
			await this.flush()
			return {}
		} catch (error) {
			this.onFlushError?.(error)
			return { error }
		}
	}

	/**
	 * Publish the in-flight promise *before* invoking `flush()`. `flush()` starts
	 * synchronously and may request another flush from inside presentation, so
	 * assigning afterwards would momentarily expose an idle scheduler and allow
	 * a second concurrent flush.
	 */
	private startFlush(): Promise<{ error?: unknown }> {
		let resolveCompletion!: (result: { error?: unknown }) => void
		const completion = new Promise<{ error?: unknown }>((resolve) => {
			resolveCompletion = resolve
		})
		this.activeFlush = completion
		void this.executeFlush().then(resolveCompletion)
		return completion
	}

	private async runFlushCycle(options: { rethrowErrors: boolean }): Promise<void> {
		if (this.disposed) {
			return
		}

		while (true) {
			// Serialize every cycle behind the one active flush. A concurrent
			// caller may start the next flush while we were waiting, so re-check
			// the single source of truth rather than a separate boolean flag.
			if (this.activeFlush) {
				await this.drainActiveFlushes()
			}

			if (this.disposed || !this.pendingPriority) {
				return
			}

			this.pendingPriority = undefined
			const completion = this.startFlush()

			const result = await completion
			if (this.activeFlush === completion) {
				this.activeFlush = undefined
			}
			if (result.error && options.rethrowErrors) {
				throw result.error
			}

			if (this.disposed) {
				return
			}

			const nextPriority = this.pendingPriority
			if (!nextPriority) {
				return
			}

			if (nextPriority !== "immediate") {
				this.requestFlush(nextPriority)
				return
			}

			// Continue synchronously for immediate follow-up work. No await
			// occurs between clearing activeFlush and re-entering the loop, so
			// another caller cannot observe an interleaved idle state.
		}
	}

	private mergePriority(current: PresentationPriority | undefined, next: PresentationPriority): PresentationPriority {
		if (!current) {
			return next
		}

		const rank: Record<PresentationPriority, number> = {
			normal: 0,
			immediate: 1,
		}

		return rank[next] > rank[current] ? next : current
	}
}
