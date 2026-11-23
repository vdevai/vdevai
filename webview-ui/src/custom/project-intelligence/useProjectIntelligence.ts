/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { EmptyRequest } from "@shared/proto/cline/common"
import { InitializeProjectIntelligenceRequest, type ProjectIntelligenceStatus } from "@shared/proto/cline/project_intelligence"
import { useCallback, useEffect, useMemo, useState } from "react"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { ProjectIntelligenceServiceClient } from "@/services/grpc-client"

export type ProjectIntelligenceState = "active" | "not_initialized" | "off" | "indexing"

export interface UseProjectIntelligenceResult {
	status: ProjectIntelligenceStatus | undefined
	state: ProjectIntelligenceState
	label: string
	enabled: boolean
	isProject: boolean
	initialized: boolean
	showBanner: boolean
	loading: boolean
	error: string | undefined
	refresh: () => Promise<void>
	initialize: (options?: { refresh?: boolean }) => Promise<void>
	dismissBanner: () => Promise<void>
}

const REFRESH_DEBOUNCE_MS = 1_200
/** First-install race: the workspace manager may not be ready when the webview boots. */
const BOOT_RETRY_DELAYS_MS = [700, 2_000]

/**
 * Local Project Intelligence status for the chat badge and the init banner.
 *
 * Status is read on mount, retried briefly after boot (first install with a
 * project already open), refreshed when the workspace state arrives, and
 * refreshed (debounced) when the conversation length changes.
 */
export function useProjectIntelligence(): UseProjectIntelligenceResult {
	const { projectIntelligenceEnabled, clineMessages, workspaceRoots } = useExtensionState()
	const enabled = projectIntelligenceEnabled ?? true
	const workspaceCount = workspaceRoots?.length ?? 0
	const [status, setStatus] = useState<ProjectIntelligenceStatus | undefined>(undefined)
	const [loading, setLoading] = useState(true)
	const [error, setError] = useState<string | undefined>(undefined)

	const refresh = useCallback(async () => {
		try {
			const next = await ProjectIntelligenceServiceClient.getProjectIntelligenceStatus(EmptyRequest.create({}))
			setStatus(next)
			setError(undefined)
		} catch (err) {
			setError((err as Error)?.message ?? "Failed to read Project Intelligence status")
		} finally {
			setLoading(false)
		}
	}, [])

	useEffect(() => {
		void refresh()
	}, [refresh, enabled, workspaceCount])

	// First install: the extension host may still be resolving workspace roots.
	useEffect(() => {
		if (!enabled) {
			return
		}
		const timers = BOOT_RETRY_DELAYS_MS.map((delay) => setTimeout(() => void refresh(), delay))
		return () => {
			for (const timer of timers) {
				clearTimeout(timer)
			}
		}
	}, [refresh, enabled])

	// Re-read after task activity (debounced): cheap, cached on the extension side.
	useEffect(() => {
		if (!enabled) {
			return
		}
		const timer = setTimeout(() => void refresh(), REFRESH_DEBOUNCE_MS)
		return () => clearTimeout(timer)
	}, [refresh, enabled, clineMessages.length])

	const initialize = useCallback(async (options: { refresh?: boolean } = {}) => {
		try {
			setError(undefined)
			const next = await ProjectIntelligenceServiceClient.initializeProjectIntelligence(
				InitializeProjectIntelligenceRequest.create({ refresh: options.refresh === true }),
			)
			setStatus(next)
		} catch (err) {
			setError((err as Error)?.message ?? "Failed to initialize Project Intelligence")
		}
	}, [])

	const dismissBanner = useCallback(async () => {
		try {
			await ProjectIntelligenceServiceClient.dismissProjectIntelligenceBanner(EmptyRequest.create({}))
			setStatus((current) => (current ? { ...current, bannerDismissed: true } : current))
		} catch (err) {
			setError((err as Error)?.message ?? "Failed to dismiss the banner")
		}
	}, [])

	const isProject = status?.isProject === true
	const initialized = status?.initialized === true

	const state: ProjectIntelligenceState = !enabled
		? "off"
		: status?.indexing
			? "indexing"
			: initialized
				? "active"
				: "not_initialized"

	const label = useMemo(() => {
		switch (state) {
			case "active":
				return "PI: Active"
			case "indexing":
				return "PI: Indexing…"
			case "off":
				return "PI: Off"
			default:
				return "PI: Not Initialized"
		}
	}, [state])

	const showBanner = enabled && isProject && !initialized && status?.bannerDismissed !== true && !status?.indexing

	return {
		status,
		state,
		label,
		enabled,
		isProject,
		initialized,
		showBanner,
		loading,
		error,
		refresh,
		initialize,
		dismissBanner,
	}
}
