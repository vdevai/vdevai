/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { ApiProvider } from "@shared/api"
import { StringRequest } from "@shared/proto/cline/common"
import PROVIDERS from "@shared/providers/providers.json"
import type { Mode } from "@shared/storage/types"
import { useCallback, useMemo } from "react"
import { normalizeApiConfiguration } from "@/components/settings/utils/providerUtils"
import { useApiConfigurationHandlers } from "@/components/settings/utils/useApiConfigurationHandlers"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { UI_BRAND } from "@/custom/brand"
import { useCloud } from "@/custom/cloud/useCloud"
import { WebServiceClient } from "@/services/grpc-client"

export type CloudProviderAlignment = "checking" | "aligned" | "signin-required" | "not-using-cloud" | "cloud-needs-upgrade"

export function resolveCloudProviderAlignment(input: {
	ready: boolean
	isCloudSelected: boolean
	signedIn: boolean
	/** True when the signed-in account has no paid subscription. */
	planIsFree?: boolean
}): CloudProviderAlignment {
	if (!input.ready) {
		return "checking"
	}
	if (input.isCloudSelected && !input.signedIn) {
		return "signin-required"
	}
	// Cloud selected, signed in, but Free: routing is not included, so we ask
	// for an upgrade instead of silently 401-ing on the first task.
	if (input.isCloudSelected && input.signedIn && input.planIsFree) {
		return "cloud-needs-upgrade"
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
	/** Opens the dashboard's plan page in the browser (the only place that can complete an upgrade). */
	openUpgradePage: () => void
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
	const planIsFree = (cloud.state.plan ?? "free") === "free"
	const status = resolveCloudProviderAlignment({ ready: cloud.ready, isCloudSelected, signedIn, planIsFree })

	const switchToCloud = useCallback(async () => {
		await handleModeFieldChange(
			{ plan: "planModeApiProvider", act: "actModeApiProvider" },
			"vdevai-cloud" as ApiProvider,
			mode,
		)
	}, [handleModeFieldChange, mode])

	const openCloudSettings = useCallback(() => navigateToSettings("cloud"), [navigateToSettings])
	const openProviderSettings = useCallback(() => navigateToSettings("api-config"), [navigateToSettings])

	// Upgrades can only be completed in the dashboard, and the user is already
	// signed in there (shared session), so deep-link instead of dropping them on
	// an in-editor read-only view.
	const openUpgradePage = useCallback(() => {
		const base = UI_BRAND.cloudAppUrl.replace(/\/$/, "")
		WebServiceClient.openInBrowser(StringRequest.create({ value: `${base}/plans` })).catch((error) => {
			console.warn("[cloud] failed to open the upgrade page", error)
		})
	}, [])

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
		openUpgradePage,
	}
}
