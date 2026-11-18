/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { EmptyRequest, StringRequest } from "@shared/proto/cline/common"
import { AddApiKeyRequest, ReorderApiKeysRequest, TestProviderKeyRequest } from "@shared/proto/cline/omniroute"
import { useCallback, useEffect, useState } from "react"
import { OmniRouteServiceClient } from "@/services/grpc-client"

export interface OmniRouteStatusView {
	status: string
	port: number
	baseUrl: string
	external: boolean
	lastError?: string
}

export interface LicenseView {
	tier: string
	valid: boolean
	expiresAt?: string
	email?: string
	maxApiKeys: number
}

export interface KeyEntryView {
	id: string
	provider: string
	label: string
	maskedKey: string
	order: number
}

export interface SavingsView {
	todayUsd: number
	todayTokens: number
	lifetimeUsd: number
	lifetimeTokens: number
	shareText: string
}

const DEFAULT_STATUS: OmniRouteStatusView = { status: "stopped", port: 0, baseUrl: "", external: false }
const DEFAULT_LICENSE: LicenseView = { tier: "free", valid: false, maxApiKeys: 1 }

/**
 * Single hook that owns all OmniRoute RPC state for the webview.
 * Everything is local: the extension host never sends these values anywhere.
 */
export function useOmniRoute() {
	const [status, setStatus] = useState<OmniRouteStatusView>(DEFAULT_STATUS)
	const [license, setLicense] = useState<LicenseView>(DEFAULT_LICENSE)
	const [keys, setKeys] = useState<KeyEntryView[]>([])
	const [maxApiKeys, setMaxApiKeys] = useState(1)
	const [savings, setSavings] = useState<SavingsView>({
		todayUsd: 0,
		todayTokens: 0,
		lifetimeUsd: 0,
		lifetimeTokens: 0,
		shareText: "",
	})
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState<string | undefined>()

	const refresh = useCallback(async () => {
		try {
			const [nextStatus, nextLicense, pool, nextSavings] = await Promise.all([
				OmniRouteServiceClient.getStatus(EmptyRequest.create()),
				OmniRouteServiceClient.getLicense(EmptyRequest.create()),
				OmniRouteServiceClient.getApiKeyPool(EmptyRequest.create()),
				OmniRouteServiceClient.getSavings(EmptyRequest.create()),
			])
			setStatus({
				status: nextStatus.status,
				port: Number(nextStatus.port),
				baseUrl: nextStatus.baseUrl,
				external: Boolean(nextStatus.external),
				lastError: nextStatus.lastError,
			})
			setLicense({
				tier: nextLicense.tier,
				valid: nextLicense.valid,
				expiresAt: nextLicense.expiresAt,
				email: nextLicense.email,
				maxApiKeys: Number(nextLicense.maxApiKeys),
			})
			setKeys(
				(pool.keys ?? []).map((k) => ({
					id: k.id,
					provider: k.provider,
					label: k.label,
					maskedKey: k.maskedKey,
					order: Number(k.order),
				})),
			)
			setMaxApiKeys(Number(pool.maxApiKeys))
			setSavings({
				todayUsd: Number(nextSavings.todayUsd),
				todayTokens: Number(nextSavings.todayTokens),
				lifetimeUsd: Number(nextSavings.lifetimeUsd),
				lifetimeTokens: Number(nextSavings.lifetimeTokens),
				shareText: nextSavings.shareText,
			})
			setError(undefined)
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e))
		}
	}, [])

	useEffect(() => {
		void refresh()
		const timer = setInterval(() => void refresh(), 15000)
		return () => clearInterval(timer)
	}, [refresh])

	const run = useCallback(
		async (action: () => Promise<unknown>) => {
			setBusy(true)
			try {
				await action()
				await refresh()
			} catch (e) {
				setError(e instanceof Error ? e.message : String(e))
			} finally {
				setBusy(false)
			}
		},
		[refresh],
	)

	const restart = useCallback(
		() =>
			run(async () => {
				await OmniRouteServiceClient.restartGateway(EmptyRequest.create())
			}),
		[run],
	)

	const activateLicense = useCallback(
		(key: string) =>
			run(async () => {
				await OmniRouteServiceClient.activateLicense(StringRequest.create({ value: key }))
			}),
		[run],
	)

	const deactivateLicense = useCallback(
		() =>
			run(async () => {
				await OmniRouteServiceClient.deactivateLicense(EmptyRequest.create())
			}),
		[run],
	)

	const addKey = useCallback(
		(provider: string, key: string) =>
			run(async () => {
				await OmniRouteServiceClient.addApiKey(AddApiKeyRequest.create({ provider, key }))
			}),
		[run],
	)

	const removeKey = useCallback(
		(id: string) =>
			run(async () => {
				await OmniRouteServiceClient.removeApiKey(StringRequest.create({ value: id }))
			}),
		[run],
	)

	const reorderKeys = useCallback(
		(ids: string[]) =>
			run(async () => {
				await OmniRouteServiceClient.reorderApiKeys(ReorderApiKeysRequest.create({ ids }))
			}),
		[run],
	)

	/**
	 * Tier-1 onboarding: validate the key against its provider, and only persist
	 * it when the provider+model can do native tool calls (agent-ready).
	 */
	const saveAndTestKey = useCallback(
		async (provider: string, key: string, extras: { baseUrl?: string; model?: string } = {}) => {
			setBusy(true)
			try {
				const result = await OmniRouteServiceClient.testProviderKey(
					TestProviderKeyRequest.create({ provider, key, baseUrl: extras.baseUrl, model: extras.model }),
				)
				const message = result.message || (result.ok ? "Key saved." : "Key validation failed.")
				if (result.ok) {
					await OmniRouteServiceClient.addApiKey(
						AddApiKeyRequest.create({ provider, key, baseUrl: extras.baseUrl, model: extras.model }),
					)
					await refresh()
				}
				return { ok: Boolean(result.ok), toolSupport: Boolean(result.toolSupport), message }
			} catch (e) {
				return { ok: false, toolSupport: false, message: e instanceof Error ? e.message : String(e) }
			} finally {
				setBusy(false)
			}
		},
		[refresh],
	)

	const resetSavings = useCallback(
		() =>
			run(async () => {
				await OmniRouteServiceClient.resetSavings(EmptyRequest.create())
			}),
		[run],
	)

	return {
		status,
		license,
		keys,
		maxApiKeys,
		savings,
		busy,
		error,
		refresh,
		restart,
		activateLicense,
		deactivateLicense,
		addKey,
		removeKey,
		reorderKeys,
		saveAndTestKey,
		resetSavings,
	}
}
