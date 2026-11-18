/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { useState } from "react"
import { MarkdownRow } from "@/components/chat/MarkdownRow"

/**
 * Long assistant prose is clamped to a readable height with a fade, and the full
 * text stays one click away. Nothing is hidden permanently — the chat keeps
 * every character, it just stops long answers from burying the visual HUD.
 */
export const CollapsibleText = ({
	markdown,
	showCursor = false,
	/** Character count above which the clamp kicks in. */
	threshold = 900,
	/** Max height of the clamped body, in px. */
	maxHeight = 260,
}: {
	markdown: string
	showCursor?: boolean
	threshold?: number
	maxHeight?: number
}) => {
	const [open, setOpen] = useState(false)
	const lineCount = markdown.split("\n").length
	const isLong = markdown.length > threshold && lineCount > 8

	if (!isLong) {
		return <MarkdownRow markdown={markdown} showCursor={showCursor} />
	}

	return (
		<div className="vd-collapse" data-open={open}>
			<div className="vd-collapse-body" style={open ? undefined : { maxHeight }}>
				<MarkdownRow markdown={markdown} showCursor={showCursor} />
			</div>
			<button className="vd-collapse-btn" onClick={() => setOpen((v) => !v)} type="button">
				{open ? "Show less" : `Show full response · ${lineCount} lines`}
			</button>
		</div>
	)
}

export default CollapsibleText
