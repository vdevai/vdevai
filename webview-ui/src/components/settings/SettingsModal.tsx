/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { LucideIcon } from "lucide-react"
import { XIcon } from "lucide-react"
import { useEffect } from "react"

interface SettingsModalProps {
	children: React.ReactNode
	/** Full-bleed sheet that covers the whole panel (used for the settings surface). */
	full?: boolean
	icon: LucideIcon
	onClose: () => void
	open: boolean
	subtitle?: string
	title: string
}

/**
 * Focused settings popup.
 *
 * VS Code's flat, full-page settings swap makes a single decision (e.g. "fix my
 * key order") cost a whole navigation. This renders any settings section as a
 * centred dialog on top of the current page, so you read one thing, change it,
 * close, and you are back where you were. Purely presentational: the section
 * component and all of its handlers are the originals.
 */
export const SettingsModal = ({ children, full, icon: Icon, onClose, open, subtitle, title }: SettingsModalProps) => {
	useEffect(() => {
		if (!open) return
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				e.stopPropagation()
				onClose()
			}
		}
		window.addEventListener("keydown", onKey)
		return () => window.removeEventListener("keydown", onKey)
	}, [open, onClose])

	if (!open) return null

	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: backdrop click is a convenience, Esc is the keyboard path
		<div className="vd-modal-backdrop" data-variant={full ? "sheet" : "card"} onClick={onClose} role="presentation">
			{/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: inner clicks must not close the dialog */}
			<div
				aria-label={title}
				aria-modal="true"
				className="vd-modal"
				data-variant={full ? "sheet" : "card"}
				data-vd="settings-modal"
				onClick={(e) => e.stopPropagation()}
				role="dialog">
				<header className="vd-modal-head">
					<span className="vd-modal-icon">
						<Icon className="size-4" />
					</span>
					<div className="vd-modal-titles">
						<div className="vd-modal-title">{title}</div>
						{subtitle && <div className="vd-modal-sub">{subtitle}</div>}
					</div>
					<button
						aria-label="Close settings"
						className="vd-modal-close"
						onClick={onClose}
						title="Close (Esc)"
						type="button">
						<XIcon className="size-4" />
					</button>
				</header>
				<div className="vd-modal-body">{children}</div>
			</div>
		</div>
	)
}

export default SettingsModal
