/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { ApiProvider } from "@shared/api"
import PROVIDERS from "@shared/providers/providers.json"
import type { Mode } from "@shared/storage/types"
import { useCallback, useMemo } from "react"
import { normalizeApiConfiguration } from "@/components/settings/utils/providerUtils"
import { useApiConfigurationHandlers } from "@/components/settings/utils/useApiConfigurationHandlers"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { useCloud } from "@/custom/cloud/useCloud"

export type CloudProviderAlignment = "checking" | "aligned" | "signin-required" | "not-using-cloud"

export function resolveCloudProviderAlignment(input: {
	ready: boolean
	isCloudSelected: boolean
	signedIn: boolean
}): CloudProviderAlignment {
	if (!input.ready) {
		return "checking"
	}
	if (input.isCloudSelected && !input.signedIn) {
		return "signin-required"
	}
	if (input.signedIn && !input.isCloudSelected) {
		return "not-using-cloud"
	}
	return "aligned"
}

export interface CloudProviderState {
	ready: boolean
	status: CloudProviderAlignment
	selectedProvider: ApiProvider
	selectedProviderLabel: string
	isCloudSelected: boolean
	signedIn: boolean
	email?: string
	plan: string
	error?: string
	login?: ReturnType<typeof useCloud>["state"]["login"]
	busy: boolean
	startLogin: ReturnType<typeof useCloud>["startLogin"]
	switchToCloud: () => Promise<void>
	openCloudSettings: () => void
	openProviderSettings: () => void
}

/**
 * Single source of truth for "is the selected provider the Cloud provider, and
 * is the user actually signed in?" The chat composer and the provider settings
 * both use this so a stale provider selection cannot silently look active.
 */
export function useCloudProviderState(options: { autoRefresh?: boolean; mode?: Mode } = {}): CloudProviderState {
	const { apiConfiguration, mode: extensionMode, navigateToSettings } = useExtensionState()
	const mode = options.mode ?? extensionMode
	const cloud = useCloud({ autoRefresh: options.autoRefresh })
	const { handleModeFieldChange } = useApiConfigurationHandlers()
	const { selectedProvider } = normalizeApiConfiguration(apiConfiguration, mode)

	const selectedProviderLabel = useMemo(
		() => PROVIDERS.list.find((provider) => provider.value === selectedProvider)?.label ?? selectedProvider,
		[selectedProvider],
	)

	const isCloudSelected = selectedProvider === "vdevai-cloud"
	const signedIn = cloud.state.signedIn
	const status = resolveCloudProviderAlignment({ ready: cloud.ready, isCloudSelected, signedIn })

	const switchToCloud = useCallback(async () => {
		await handleModeFieldChange(
			{ plan: "planModeApiProvider", act: "actModeApiProvider" },
			"vdevai-cloud" as ApiProvider,
			mode,
		)
	}, [handleModeFieldChange, mode])

	const openCloudSettings = useCallback(() => navigateToSettings("cloud"), [navigateToSettings])
	const openProviderSettings = useCallback(() => navigateToSettings("api-config"), [navigateToSettings])

	return {
		ready: cloud.ready,
		status,
		selectedProvider,
		selectedProviderLabel,
		isCloudSelected,
		signedIn,
		email: cloud.state.email,
		plan: cloud.state.plan,
		error: cloud.error,
		login: cloud.state.login,
		busy: cloud.busy,
		startLogin: cloud.startLogin,
		switchToCloud,
		openCloudSettings,
		openProviderSettings,
	}
}
