import { describe, it } from "mocha"
import "should"
import { nextStreamChunkOrCompletion } from "../streamCompletion"

describe("nextStreamChunkOrCompletion", () => {
	it("returns the completion signal even when the stream never yields", async () => {
		const iterator: AsyncIterator<string> = {
			next: () => new Promise<IteratorResult<string>>(() => {}),
		}
		let resolveCompletion: (() => void) | undefined
		const completion = new Promise<void>((resolve) => {
			resolveCompletion = resolve
		})

		const pending = nextStreamChunkOrCompletion(iterator, completion)
		resolveCompletion?.()

		const winner = await pending
		winner.kind.should.equal("end")
	})

	it("returns the next chunk when the stream yields before completion", async () => {
		const iterator: AsyncIterator<string> = {
			next: () => Promise.resolve({ value: "chunk", done: false }),
		}

		const winner = await nextStreamChunkOrCompletion(iterator, new Promise<void>(() => {}))

		winner.kind.should.equal("chunk")
		if (winner.kind === "chunk") {
			winner.result.value.should.equal("chunk")
			;(winner.result.done === false).should.equal(true)
		}
	})

	it("returns a done chunk when the stream ends first", async () => {
		const iterator: AsyncIterator<string> = {
			next: () => Promise.resolve({ value: undefined, done: true }),
		}

		const winner = await nextStreamChunkOrCompletion(iterator, new Promise<void>(() => {}))

		winner.kind.should.equal("chunk")
		if (winner.kind === "chunk") {
			;(winner.result.done === true).should.equal(true)
		}
	})
})
