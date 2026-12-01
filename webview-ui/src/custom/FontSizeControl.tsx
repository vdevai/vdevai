/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { MinusIcon, PlusIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { updateSetting } from "@/components/settings/utils/settingsHandlers"
import { useExtensionState } from "@/context/ExtensionStateContext"

const STORAGE_KEY = "vdevai.fontSize"
const MIN = 11
const MAX = 18
const DEFAULT = 11

/**
 * Quick zoom for the whole UI: two buttons and a live number.
 *
 * The value is stored in extension state (globalState) so the sidebar and the
 * settings window zoom together; localStorage only seeds the first paint.
 * System fonts only, so changing the size never triggers a download.
 */
export const FontSizeControl = () => {
	const { uiFontSize } = useExtensionState() as { uiFontSize?: number }
	const [size, setSize] = useState(() => {
		try {
			return Number(localStorage.getItem(STORAGE_KEY)) || DEFAULT
		} catch {
			return DEFAULT
		}
	})
	const hydrated = useRef(false)

	// Adopt the shared value once, after state hydration.
	useEffect(() => {
		if (hydrated.current || typeof uiFontSize !== "number" || !uiFontSize) {
			return
		}
		hydrated.current = true
		setSize(Math.min(MAX, Math.max(MIN, uiFontSize)))
	}, [uiFontSize])

	useEffect(() => {
		document.documentElement.style.fontSize = `${size}px`
		try {
			localStorage.setItem(STORAGE_KEY, String(size))
		} catch {
			/* storage can be disabled in webviews */
		}
	}, [size])

	const change = (next: number) => {
		const clamped = Math.min(MAX, Math.max(MIN, next))
		setSize(clamped)
		updateSetting("uiFontSize" as never, clamped)
	}

	return (
		<div className="vd-fontctl" title="Text size">
			<button aria-label="Decrease text size" disabled={size <= MIN} onClick={() => change(size - 1)} type="button">
				<MinusIcon className="size-3" />
			</button>
			<span className="vd-fontctl-value">{size}</span>
			<button aria-label="Increase text size" disabled={size >= MAX} onClick={() => change(size + 1)} type="button">
				<PlusIcon className="size-3" />
			</button>
		</div>
	)
}
