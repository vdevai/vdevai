/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { useEffect } from "react"

interface DeepModeConfirmProps {
	open: boolean
	onConfirm: () => void
	onCancel: () => void
}

/**
 * Confirmation gate for AI-AUTO → DEEP.
 *
 * DEEP is better at hard reasoning but burns credits much faster, so the switch
 * must be an explicit choice instead of a silent toggle. Going back to AI-AUTO
 * is never gated.
 */
export const DeepModeConfirm = ({ open, onConfirm, onCancel }: DeepModeConfirmProps) => {
	useEffect(() => {
		if (!open) return
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				onCancel()
			}
		}
		window.addEventListener("keydown", onKeyDown)
		return () => window.removeEventListener("keydown", onKeyDown)
	}, [open, onCancel])

	if (!open) {
		return null
	}

	return (
		<div
			className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
			onClick={onCancel}
			role="presentation">
			<div
				aria-labelledby="deep-mode-confirm-title"
				aria-modal="true"
				className="w-full max-w-sm rounded-lg border border-(--vscode-panel-border) bg-(--vscode-editorWidget-background) p-4 text-foreground shadow-xl"
				data-testid="deep-mode-confirm"
				onClick={(event) => event.stopPropagation()}
				role="dialog">
				<h3 className="m-0 text-sm font-semibold" id="deep-mode-confirm-title">
					Switch to DEEP?
				</h3>
				<p className="mt-2 mb-0 text-xs text-description">
					DEEP routes every step through <strong>frontier AI models</strong> and unlocks the premium model picker
					— noticeably stronger reasoning for hard refactors and multi-file changes.
				</p>
				<p className="mt-2 mb-0 text-xs text-amber-500">
					DEEP consumes credits faster than AI-AUTO — roughly <strong>2×</strong> per task.
				</p>
				<div className="mt-4 flex justify-end gap-2">
					<button
						className="rounded border border-(--vscode-panel-border) px-3 py-1.5 text-xs font-semibold hover:bg-list-background-hover"
						onClick={onCancel}
						type="button">
						Stay on AI-AUTO
					</button>
					<button
						className="rounded bg-(--vscode-button-background) px-3 py-1.5 text-xs font-semibold text-(--vscode-button-foreground) hover:bg-(--vscode-button-hoverBackground)"
						onClick={onConfirm}
						type="button">
						Switch to DEEP
					</button>
				</div>
			</div>
		</div>
	)
}

export default DeepModeConfirm
