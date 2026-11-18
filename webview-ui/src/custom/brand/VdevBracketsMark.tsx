/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { useEffect, useState } from "react"
import "./VdevBracketsMark.css"

const SPINNER_FRAMES = ["-", "\\", "|", "/"]

/**
 * Animated `</>` brand mark used on the welcome screen.
 * The centre character cycles like a terminal spinner, so the empty state
 * feels alive without using the static app-icon tile.
 */
export const VdevBracketsMark = ({ size = 64, className = "" }: { size?: number; className?: string }) => {
	const [frame, setFrame] = useState(0)

	useEffect(() => {
		const timer = setInterval(() => setFrame((current) => (current + 1) % SPINNER_FRAMES.length), 180)
		return () => clearInterval(timer)
	}, [])

	return (
		<span aria-hidden="true" className={`vd-brackets-mark ${className}`.trim()} style={{ fontSize: size }}>
			<span className="vd-brackets-left">&lt;</span>
			<span className="vd-brackets-center">{SPINNER_FRAMES[frame]}</span>
			<span className="vd-brackets-right">&gt;</span>
		</span>
	)
}

export default VdevBracketsMark
