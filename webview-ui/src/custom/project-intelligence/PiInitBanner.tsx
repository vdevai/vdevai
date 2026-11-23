/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { BrainIcon, XIcon } from "lucide-react"
import { useProjectIntelligence } from "./useProjectIntelligence"

/**
 * Non-blocking, dismissible banner shown above the chat input when a repository
 * looks like a project but `.project-ai/` does not exist yet.
 *
 * Nothing runs on folder open: indexing only starts when the user clicks.
 */
export const PiInitBanner = () => {
	const { showBanner, initialize, dismissBanner, error } = useProjectIntelligence()

	if (!showBanner) {
		return null
	}

	return (
		<div
			className="mx-3 mt-2 flex items-start gap-2 rounded-md border border-menu-foreground/15 bg-(--vscode-editorWidget-background) px-3 py-2"
			data-testid="pi-init-banner">
			<BrainIcon className="mt-0.5 size-4 shrink-0 opacity-80" />
			<div className="min-w-0 flex-1">
				<div className="text-xs font-medium text-foreground">Initialize Project Intelligence</div>
				<div className="text-[11px] text-description">
					Index repository architecture &amp; conventions into <code>.project-ai/</code> for faster, lower-token tasks.
				</div>
				{error && <div className="mt-1 text-[11px] text-error">{error}</div>}
				<div className="mt-1.5 flex items-center gap-2">
					<button
						className="rounded bg-(--vscode-button-background) px-2 py-1 text-[11px] font-medium text-(--vscode-button-foreground) hover:bg-(--vscode-button-hoverBackground)"
						onClick={() => void initialize({ refresh: false })}
						type="button">
						Initialize
					</button>
					<button
						className="rounded px-2 py-1 text-[11px] text-description hover:bg-(--vscode-toolbar-hoverBackground)"
						onClick={() => void dismissBanner()}
						type="button">
						Dismiss
					</button>
				</div>
			</div>
			<button
				aria-label="Dismiss Project Intelligence banner"
				className="rounded p-1 text-description hover:bg-(--vscode-toolbar-hoverBackground)"
				onClick={() => void dismissBanner()}
				type="button">
				<XIcon className="size-3.5" />
			</button>
		</div>
	)
}

export default PiInitBanner
