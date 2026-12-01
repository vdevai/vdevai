/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { ListFilterIcon, ListIcon } from "lucide-react"
import { setVerboseMode, useVerboseMode } from "./useVerboseMode"

/**
 * VdevAI: composer-bar switch that shows/hides machine-work rows in the chat.
 *
 * Sits next to the Project Intelligence badge. Purely a visibility toggle — it
 * never changes what the task sees or what is stored in history.
 */
export const VerboseModeToggle = () => {
	const verbose = useVerboseMode()

	return (
		<button
			aria-label={verbose ? "Hide tool output (verbose on)" : "Show tool output (verbose off)"}
			aria-pressed={verbose}
			className="vd-verbose-toggle inline-flex h-5 items-center gap-1 rounded-full border px-2 text-[10px] font-medium"
			data-on={verbose}
			data-testid="verbose-toggle"
			onClick={() => setVerboseMode(!verbose)}
			title={
				verbose
					? "Verbose on: showing tool, command and file rows. Click to see plain-English output only."
					: "Verbose off: hiding tool, command and file rows. Click to show them again."
			}
			type="button">
			{verbose ? <ListIcon className="size-3" /> : <ListFilterIcon className="size-3" />}
			{verbose ? "Verbose" : "Plain"}
		</button>
	)
}

export default VerboseModeToggle
