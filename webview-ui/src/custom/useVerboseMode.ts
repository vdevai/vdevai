/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { useEffect, useState } from "react"
import { updateSetting } from "@/components/settings/utils/settingsHandlers"
import { useExtensionState } from "@/context/ExtensionStateContext"

/**
 * VdevAI: verbose transcript switch.
 *
 * ON (default) keeps the chat exactly as it is today: tool rows, command output,
 * browser actions, MCP calls all visible.
 *
 * OFF hides only the machine-work rows so the transcript reads as plain English
 * (assistant text, user messages, results). Nothing is deleted from history and
 * nothing changes in what the model sees — this is a visibility toggle only.
 *
 * Source of truth is extension state (globalState) so the sidebar and the
 * settings window agree; localStorage is only a pre-hydration cache so the
 * first paint never flashes hidden tool rows.
 */
const STORAGE_KEY = "vdevai.verboseMode"
const EVENT = "vdevai:verbose-mode-change"

export const readVerboseMode = (): boolean => {
	try {
		const stored = localStorage.getItem(STORAGE_KEY)
		// Default ON: absent means verbose.
		return stored === null ? true : stored === "true"
	} catch {
		return true
	}
}

export const setVerboseMode = (enabled: boolean): void => {
	try {
		localStorage.setItem(STORAGE_KEY, String(enabled))
	} catch {
		// storage can be unavailable in some embedders; state still updates
	}
	updateSetting("verboseModeEnabled", enabled)
	window.dispatchEvent(new Event(EVENT))
}

export const useVerboseMode = (): boolean => {
	const { verboseModeEnabled } = useExtensionState() as { verboseModeEnabled?: boolean }
	const [enabled, setEnabled] = useState<boolean>(readVerboseMode)

	useEffect(() => {
		const sync = () => setEnabled(readVerboseMode())
		window.addEventListener(EVENT, sync)
		window.addEventListener("storage", sync)
		return () => {
			window.removeEventListener(EVENT, sync)
			window.removeEventListener("storage", sync)
		}
	}, [])

	// Adopt the centrally stored value once state hydrates.
	useEffect(() => {
		if (typeof verboseModeEnabled !== "boolean") {
			return
		}
		setEnabled(verboseModeEnabled)
		try {
			localStorage.setItem(STORAGE_KEY, String(verboseModeEnabled))
		} catch {
			// ignore
		}
	}, [verboseModeEnabled])

	return enabled
}
