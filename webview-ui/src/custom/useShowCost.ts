import { useEffect, useState } from "react"
import { updateSetting } from "@/components/settings/utils/settingsHandlers"
import { useExtensionState } from "@/context/ExtensionStateContext"

/**
 * VdevAI: coarse "show money" switch.
 *
 * Cost readouts ($0.0000 pills, savings badges, per-task cost chips) are hidden by
 * default so the UI stays about the work rather than about spend.
 *
 * Source of truth is extension state (globalState), because localStorage is
 * per-webview: without this the sidebar and the settings window would disagree.
 * localStorage is kept only as a pre-hydration cache so the first paint never
 * flashes a price.
 */
const STORAGE_KEY = "vdevai.showCost"
const EVENT = "vdevai:show-cost-change"

export const readShowCost = (): boolean => {
	try {
		return localStorage.getItem(STORAGE_KEY) === "true"
	} catch {
		return false
	}
}

export const applyShowCost = (enabled: boolean): void => {
	document.body.dataset.vdCost = enabled ? "on" : "off"
}

export const setShowCost = (enabled: boolean): void => {
	try {
		localStorage.setItem(STORAGE_KEY, String(enabled))
	} catch {
		// storage can be unavailable in some embedders; the DOM attribute still works
	}
	applyShowCost(enabled)
	// Persist centrally so every webview surface agrees.
	updateSetting("showCostEnabled" as never, enabled)
	window.dispatchEvent(new Event(EVENT))
}

// Apply before React paints so the first render never flashes a price.
if (typeof document !== "undefined") {
	applyShowCost(readShowCost())
}

export const useShowCost = (): boolean => {
	const { showCostEnabled } = useExtensionState() as { showCostEnabled?: boolean }
	const [enabled, setEnabled] = useState<boolean>(readShowCost)

	useEffect(() => {
		const sync = () => setEnabled(readShowCost())
		window.addEventListener(EVENT, sync)
		window.addEventListener("storage", sync)
		return () => {
			window.removeEventListener(EVENT, sync)
			window.removeEventListener("storage", sync)
		}
	}, [])

	// Adopt the centrally stored value once state hydrates.
	useEffect(() => {
		if (typeof showCostEnabled !== "boolean") {
			return
		}
		applyShowCost(showCostEnabled)
		setEnabled(showCostEnabled)
		try {
			localStorage.setItem(STORAGE_KEY, String(showCostEnabled))
		} catch {
			// ignore
		}
	}, [showCostEnabled])

	return enabled
}
