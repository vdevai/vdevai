/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import "./VdevBracketsMark.css"

/**
 * `</>` brand mark used on the welcome screen.
 *
 * The centre is always a forward slash. It used to cycle through a terminal
 * spinner (`-`, `\`, `|`, `/`), which meant the logo rendered `<\>` half the
 * time — the wrong glyph for a closing tag, and it read as a typo.
 */
export const VdevBracketsMark = ({ size = 64, className = "" }: { size?: number; className?: string }) => (
	<span aria-hidden="true" className={`vd-brackets-mark ${className}`.trim()} style={{ fontSize: size }}>
		<span className="vd-brackets-left">&lt;</span>
		<span className="vd-brackets-center">/</span>
		<span className="vd-brackets-right">&gt;</span>
	</span>
)

export default VdevBracketsMark
