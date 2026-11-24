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

export type CloudProviderAlignment =
	| "checking"
	| "aligned"
	| "signin-required"
	| "not-using-cloud"
	| "cloud-needs-upgrade"
	| "trial-available"
	| "trial-active"
	| "trial-exhausted"

export interface CloudTrialState {
	enabled: boolean
	claimed: boolean
	grantedCredits: number
	remainingCredits: number
	dailyRemainingUsd: number
	contextCapTokens: number
}

export function resolveCloudProviderAlignment(input: {
	ready: boolean
	isCloudSelected: boolean
	signedIn: boolean
	/** True when the signed-in account has no paid subscription. */
	planIsFree?: boolean
	trial?: CloudTrialState
}): CloudProviderAlignment {
	if (!input.ready) {
		return "checking"
	}
	if (input.isCloudSelected && !input.signedIn) {
		return "signin-required"
	}
	if (input.isCloudSelected && input.signedIn && input.planIsFree) {
		if (input.trial?.enabled) {
			if (!input.trial.claimed) {
				return "trial-available"
			}
			return input.trial.remainingCredits > 0 ? "trial-active" : "trial-exhausted"
		}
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
	trial?: CloudTrialState
	/** True when today's shared trial pool is exhausted (credits unlock at 00:00 UTC). */
	trialPoolBusy: boolean
	error?: string
	login?: ReturnType<typeof useCloud>["state"]["login"]
	busy: boolean
	startLogin: ReturnType<typeof useCloud>["startLogin"]
	claimTrial: ReturnType<typeof useCloud>["claimTrial"]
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
	const trial: CloudTrialState | undefined = cloud.state.usage
		? {
				enabled: Boolean(cloud.state.usage.trialEnabled),
				claimed: Boolean(cloud.state.usage.trialClaimed),
				grantedCredits: Number(cloud.state.usage.trialGrantedCredits ?? 0),
				remainingCredits: Number(cloud.state.usage.trialRemainingCredits ?? 0),
				dailyRemainingUsd: Number(cloud.state.usage.trialDailyRemainingUsd ?? 0),
				contextCapTokens: Number(cloud.state.usage.trialContextCapTokens ?? 0),
			}
		: undefined
	const trialPoolBusy = Boolean(trial?.enabled && signedIn && trial.dailyRemainingUsd <= 0)
	const status = resolveCloudProviderAlignment({ ready: cloud.ready, isCloudSelected, signedIn, planIsFree, trial })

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
		trial,
		trialPoolBusy,
		error: cloud.error,
		login: cloud.state.login,
		busy: cloud.busy,
		startLogin: cloud.startLogin,
		claimTrial: cloud.claimTrial,
		switchToCloud,
		openCloudSettings,
		openProviderSettings,
		openUpgradePage,
	}
}
